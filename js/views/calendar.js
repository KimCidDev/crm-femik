// Agenda em calendário (mês / semana / dia / lista), no fuso deste aparelho.
// Mostra as reuniões e as tarefas que estão no calendário, e os eventos
// "externos" do Femik Planning (criados direto no Zoho, sem ligação ao CRM).
// Biblioteca: FullCalendar (carregada do CDN só quando esta tela abre).

import { LANG } from '../i18n.js';
import { store } from '../store.js';
import { taskKindLabel } from '../data.js';
import { assigneeLabel } from '../flow-rules.js';
import { isMine, openEventDialog } from '../flow.js';
import { esc, icon, toast, fmtDate, openModal, closeModal, $ } from '../ui.js';
import { taskForm } from '../forms.js';
import { taskWhen, partsInTz, deviceTz, tzLabel } from '../tz.js';
import { zohoBar, bindZohoBar, autoSync, calBadge, linkEventDialog, zohoAvailable } from '../zoho.js';
import { agendaTabs } from './tasks.js';

const FC_URL = 'https://cdn.jsdelivr.net/npm/fullcalendar@6.1.15/index.global.min.js';
const FC_LOCALE_URL = 'https://cdn.jsdelivr.net/npm/@fullcalendar/core@6.1.15/locales/pt-br.global.min.js';

const narrow = () => window.matchMedia('(max-width: 700px)').matches;
const state = { view: null, date: null, mine: false, allTasks: false, external: true };
let calendar = null;
let fcPromise = null;

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src; s.async = true;
    s.onload = resolve; s.onerror = () => reject(new Error(`Falha ao carregar ${src}`));
    document.head.appendChild(s);
  });
}
function loadFullCalendar() {
  if (window.FullCalendar) return Promise.resolve(window.FullCalendar);
  fcPromise = fcPromise || loadScript(FC_URL)
    .then(() => (LANG === 'en' ? null : loadScript(FC_LOCALE_URL).catch(() => {})))
    .then(() => window.FullCalendar)
    .catch((err) => { fcPromise = null; throw err; });
  return fcPromise;
}

// --- eventos ------------------------------------------------------------------
const addDayStr = (date) => {
  const [y, m, d] = date.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + 1));
  return dt.toISOString().slice(0, 10);
};

function taskEvents() {
  const out = [];
  for (const t of store.all('tasks')) {
    const onCal = t.kind === 'reuniao' || t.cal_sync;
    if (!onCal && !state.allTasks) continue;
    if (!onCal && t.done) continue;
    if (state.mine && !isMine(t)) continue;
    const w = taskWhen(t);
    if (!w.date) continue;
    const lead = t.lead_id ? store.get('leads', t.lead_id) : null;
    const cls = ['ev-task', `ev-${t.kind}`];
    if (t.done) cls.push('ev-done');
    if (t.cal_status === 'removed' && !t.done) cls.push('ev-removed');
    if (t.cal_status === 'pending' || t.cal_status === 'error') cls.push('ev-pending');
    if (t.mandatory) cls.push('ev-must');
    const title = `${lead ? lead.company + ' · ' : ''}${t.title}`;
    const ev = { id: `t:${t.id}`, title, classNames: cls, extendedProps: { type: 'task', taskId: t.id } };
    if (w.start) Object.assign(ev, { start: w.start, end: w.end, allDay: false });
    else Object.assign(ev, { start: w.date, end: addDayStr(w.date), allDay: true });
    ev.editable = canMove(t);
    out.push(ev);
  }
  return out;
}
function externalEvents() {
  if (!state.external) return [];
  return store.all('zoho_events').filter((e) => !e.task_id).map((e) => {
    const ev = { id: `z:${e.id}`, title: e.title || '(sem título)', classNames: ['ev-external'], editable: false, extendedProps: { type: 'external', uid: e.id } };
    if (e.all_day && e.start_date) {
      const end = e.end_date && e.end_date > e.start_date ? addDayStr(e.end_date) : addDayStr(e.start_date);
      Object.assign(ev, { start: e.start_date, end, allDay: true });
    } else if (e.start_at) Object.assign(ev, { start: e.start_at, end: e.end_at || undefined, allDay: false });
    else return null;
    return ev;
  }).filter(Boolean);
}
const canMove = (t) => !t.done && (store.can('edit') || store.can('task', t) || isMine(t));

// arrastar no calendário = reagendar (fica no histórico; vai para o Zoho)
async function moveTask(info) {
  const t = store.get('tasks', info.event.extendedProps.taskId);
  if (!t) { info.revert(); return; }
  const here = deviceTz();
  const start = info.event.start;
  const patch = {};
  if (info.event.allDay) {
    // dia inteiro: o FullCalendar dá a data à meia-noite local
    const local = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-${String(start.getDate()).padStart(2, '0')}`;
    Object.assign(patch, { due_date: local, due_time: '', tz: here });
  } else {
    const p = partsInTz(start, here);
    Object.assign(patch, { due_date: p.date, due_time: p.time, tz: here });
    if (info.event.end) patch.duration_min = Math.max(5, Math.round((info.event.end - start) / 60000));
  }
  const now = new Date().toISOString();
  const before = taskWhen(t);
  patch.history = [...(t.history || []), {
    at: now, by: store.user.id, action: 'due_changed', due_from: t.due_date, due: patch.due_date,
    note: `Reagendada no calendário do CRM: ${before.date}${before.time ? ' ' + before.time : ''} → ${patch.due_date}${patch.due_time ? ' ' + patch.due_time : ''}`,
  }];
  try {
    await store.update('tasks', t.id, patch);
    if (t.mandatory && t.lead_id) await store.update('leads', t.lead_id, { next_action_date: patch.due_date });
    toast('Reagendada.');
  } catch (err) {
    info.revert();
    toast(err.message, 'err');
  }
}

// --- detalhes -----------------------------------------------------------------
function taskDetail(t, refresh) {
  const lead = t.lead_id ? store.get('leads', t.lead_id) : null;
  const w = taskWhen(t);
  const touch = canMove(t);
  openModal({
    title: t.title,
    body: `
      <dl class="infos one small">
        <div class="info"><dt>Quando</dt><dd>${fmtDate(w.date)}${w.time ? ` · ${esc(w.time)}${t.duration_min ? ` (${t.duration_min} min)` : ''}` : ' · dia inteiro'} <span class="muted">— seu fuso (${esc(tzLabel(deviceTz()))})</span>
          ${w.origin ? `<div class="muted">Horário de origem: ${esc(w.origin)}</div>` : ''}</dd></div>
        <div class="info"><dt>Tipo</dt><dd>${esc(t.mandatory ? 'Tarefa obrigatória da etapa' : taskKindLabel(t.kind))}${t.done ? ' · concluída' : ''}</dd></div>
        <div class="info"><dt>Responsável</dt><dd>${esc(assigneeLabel(t.assignee) !== '—' ? assigneeLabel(t.assignee) : store.profileName(t.owner_id))}</dd></div>
        ${lead ? `<div class="info"><dt>Lead</dt><dd><a href="#/lead/${lead.id}">${esc(lead.company)}</a></dd></div>` : ''}
        ${t.notes ? `<div class="info"><dt>Notas</dt><dd class="pre">${esc(t.notes)}</dd></div>` : ''}
        ${zohoAvailable() && t.cal_sync ? `<div class="info"><dt>Zoho Calendar</dt><dd>${calBadge(t) || '—'}${t.cal_status === 'error' && t.cal_error ? `<div class="muted">${esc(t.cal_error)}</div>` : ''}</dd></div>` : ''}
      </dl>
      <div class="row-btns">
        ${lead ? `<a class="btn btn-ghost btn-sm" href="#/lead/${lead.id}">Abrir lead</a>` : ''}
        ${touch ? '<button type="button" class="btn btn-ghost btn-sm" data-d="edit">Editar / reagendar</button>' : ''}
        ${touch && t.mandatory ? '<button type="button" class="btn btn-primary btn-sm" data-d="event">Registrar evento</button>' : ''}
      </div>`,
    onOpen: (form) => {
      form.addEventListener('click', (e) => {
        const b = e.target.closest('[data-d]');
        if (!b) return;
        e.preventDefault();
        closeModal();
        if (b.dataset.d === 'edit') taskForm(t, { onSaved: refresh });
        else openEventDialog(t.lead_id, { onDone: refresh });
      });
      $$a(form, 'a[href^="#/lead/"]').forEach((a) => a.addEventListener('click', () => closeModal()));
    },
  });
}
const $$a = (root, sel) => Array.from(root.querySelectorAll(sel));

function externalDetail(e, refresh) {
  const here = deviceTz();
  let when;
  if (e.all_day) when = `${fmtDate(e.start_date)}${e.end_date && e.end_date > e.start_date ? ` – ${fmtDate(e.end_date)}` : ''} · dia inteiro`;
  else {
    const s = partsInTz(e.start_at, here);
    const en = e.end_at ? partsInTz(e.end_at, here) : null;
    when = `${fmtDate(s.date)} · ${s.time}${en ? `–${en.time}` : ''}`;
  }
  const canLink = store.can('edit') && !e.recurring;
  openModal({
    title: e.title || 'Evento do Zoho Calendar',
    body: `<p class="muted small">Evento externo: criado direto no Femik Planning, sem ligação a um lead do CRM.</p>
      <dl class="infos one small">
        <div class="info"><dt>Quando</dt><dd>${esc(when)} <span class="muted">— seu fuso (${esc(tzLabel(here))})</span></dd></div>
        ${e.organizer ? `<div class="info"><dt>Organizador</dt><dd>${esc(e.organizer)}</dd></div>` : ''}
        ${e.description ? `<div class="info"><dt>Descrição</dt><dd class="pre">${esc(e.description)}</dd></div>` : ''}
        ${e.recurring ? '<div class="info"><dt>Repetição</dt><dd>Evento recorrente — não pode ser ligado a um lead.</dd></div>' : ''}
      </dl>
      ${canLink ? '<div class="row-btns"><button type="button" class="btn btn-primary btn-sm" data-d="link">Ligar a um lead</button></div>' : ''}`,
    onOpen: (form) => {
      const b = form.querySelector('[data-d=link]');
      if (b) b.addEventListener('click', (ev) => { ev.preventDefault(); linkEventDialog(e, { onDone: refresh }); });
    },
  });
}

// --- tela -----------------------------------------------------------------------
export function render(el, { refresh }) {
  if (calendar) { try { calendar.destroy(); } catch { /* já destruído */ } calendar = null; }
  el.innerHTML = `
    <header class="page-head">
      <div><h1>Agenda</h1><p class="muted">Reuniões e tarefas no calendário, no seu fuso (${esc(tzLabel(deviceTz()))}).</p></div>
      ${store.can('task') ? `<div class="head-actions"><button class="btn btn-primary" id="new-meet">${icon('plus')}<span>Reunião avulsa</span></button></div>` : ''}
    </header>
    ${agendaTabs('calendario')}
    <div id="zoho-bar">${zohoBar()}</div>
    <div class="filters cal-filters">
      <label class="check"><input type="checkbox" id="f-mine" ${state.mine ? 'checked' : ''}><span>Só as minhas</span></label>
      <label class="check"><input type="checkbox" id="f-all" ${state.allTasks ? 'checked' : ''}><span>Mostrar também as tarefas fora do calendário</span></label>
      ${zohoAvailable() ? `<label class="check"><input type="checkbox" id="f-ext" ${state.external ? 'checked' : ''}><span>Eventos externos do Zoho</span></label>` : ''}
    </div>
    <section class="card cal-card"><div id="cal" class="cal"><p class="muted">Carregando o calendário…</p></div></section>
    <p class="muted small cal-legend"><span class="lg lg-reuniao"></span>Reunião <span class="lg lg-tarefa"></span>Tarefa <span class="lg lg-external"></span>Externo (Zoho) <span class="lg lg-removed"></span>Removida do calendário</p>`;

  const nm = $('#new-meet', el); if (nm) nm.addEventListener('click', () => taskForm(null, { kind: 'reuniao', onSaved: refresh }));
  const bind = (id, key) => { const c = $(id, el); if (c) c.addEventListener('change', () => { state[key] = c.checked; if (calendar) calendar.refetchEvents(); }); };
  bind('#f-mine', 'mine'); bind('#f-all', 'allTasks'); bind('#f-ext', 'external');
  bindZohoBar($('#zoho-bar', el));
  autoSync();

  const box = $('#cal', el);
  loadFullCalendar().then((FC) => {
    if (!box.isConnected) return;
    box.innerHTML = '';
    calendar = new FC.Calendar(box, {
      locale: LANG === 'en' ? 'en' : 'pt-br',
      timeZone: 'local',
      firstDay: 1,
      initialView: state.view || (narrow() ? 'timeGridDay' : 'timeGridWeek'),
      initialDate: state.date || undefined,
      headerToolbar: narrow()
        ? { left: 'prev,next today', center: '', right: 'dayGridMonth,timeGridWeek,timeGridDay,listWeek' }
        : { left: 'prev,next today', center: 'title', right: 'dayGridMonth,timeGridWeek,timeGridDay,listWeek' },
      buttonText: { today: 'Hoje', month: 'Mês', week: 'Semana', day: 'Dia', list: 'Lista' },
      allDayText: 'Dia todo',
      noEventsText: 'Nada marcado neste período.',
      nowIndicator: true,
      slotMinTime: '06:00:00',
      slotMaxTime: '23:00:00',
      scrollTime: '08:00:00',
      height: 'auto',
      dayMaxEventRows: 3,
      eventTimeFormat: { hour: '2-digit', minute: '2-digit', hour12: false },
      slotLabelFormat: { hour: '2-digit', minute: '2-digit', hour12: false },
      editable: true,
      eventDurationEditable: true,
      events: (_info, success) => success([...taskEvents(), ...externalEvents()]),
      datesSet: (info) => { state.view = info.view.type; state.date = calendar ? calendar.getDate() : info.start; },
      eventClick: (info) => {
        info.jsEvent.preventDefault();
        const p = info.event.extendedProps;
        if (p.type === 'task') { const t = store.get('tasks', p.taskId); if (t) taskDetail(t, refresh); }
        else { const e = store.get('zoho_events', p.uid); if (e) externalDetail(e, refresh); }
      },
      eventDrop: moveTask,
      eventResize: moveTask,
    });
    calendar.render();
    if (narrow()) {
      const title = document.createElement('p');
      title.className = 'cal-mobile-title';
      const upd = () => { title.textContent = calendar.view.title; };
      box.prepend(title); upd();
      calendar.on('datesSet', upd);
    }
  }).catch((err) => {
    box.innerHTML = `<p class="late-text">Não foi possível carregar o calendário (${esc(err.message)}). Confira a ligação à internet e use a vista em lista.</p>`;
  });
}
