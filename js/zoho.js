// Integração com o Zoho Calendar (calendário global "Femik Planning").
// O navegador nunca vê tokens: tudo passa pela Edge Function "zoho-calendar"
// (supabase/functions/zoho-calendar/index.ts), que guarda os tokens no banco.
//
// • reuniões vão sempre para o calendário; outras tarefas, com o botão "Adicionar ao calendário"
// • a sincronização corre a cada 5 min (cron) e ao abrir a Agenda ("Sincronizar agora")
// • o CRM é a central: grava aqui e reflete no Zoho; mudanças feitas no Zoho voltam para cá

import { store } from './store.js';
import { esc, icon, toast, fmtDateTime, openModal, opts, field, formData, confirmDialog } from './ui.js';
import { partsInTz, deviceTz } from './tz.js';

const FN = 'zoho-calendar';
const state = { status: null, loadedAt: 0, syncing: false, lastAuto: 0, listeners: new Set(), notice: '' };

export const zohoAvailable = () => !store.demo && store.calReady;

async function invoke(action, payload = {}) {
  const { data, error } = await store.adapter.sb.functions.invoke(FN, { body: { action, ...payload } });
  if (error) {
    let msg = error.message;
    try { const b = await error.context.json(); if (b && b.error) msg = b.error; } catch { /* sem corpo */ }
    if (/Failed to send|not found|404/i.test(msg)) msg = 'A função zoho-calendar ainda não está publicada no Supabase.';
    throw new Error(msg);
  }
  if (data && data.ok === false && data.error) throw new Error(data.error);
  return data;
}

function changed() { state.listeners.forEach((fn) => fn()); }
export function onZohoChange(fn) { state.listeners.add(fn); return () => state.listeners.delete(fn); }

export async function loadStatus(force = false) {
  if (!zohoAvailable()) return null;
  if (!force && state.status && Date.now() - state.loadedAt < 60000) return state.status;
  try {
    state.status = await invoke('status');
  } catch (err) {
    state.status = { ok: false, error: err.message, connections: [], me: false, settings: settings() };
  }
  state.loadedAt = Date.now();
  changed();
  return state.status;
}
export const zohoStatus = () => state.status;
const settings = () => store.all('calendar_settings')[0] || {};

export async function syncNow({ quiet = false } = {}) {
  if (!zohoAvailable() || state.syncing) return;
  state.syncing = true; changed();
  try {
    const r = await invoke('sync');
    if (!quiet) {
      if (r.skipped) toast('Já há uma sincronização a correr.');
      else toast(r.ok ? 'Calendário sincronizado.' : `Sincronização com avisos: ${r.message}`, r.ok ? 'ok' : 'err');
    }
  } catch (err) {
    if (!quiet) toast(err.message, 'err');
  } finally {
    state.syncing = false;
    await loadStatus(true);
  }
}
// Ao abrir a Agenda: sincroniza se a última foi há mais de 2 minutos.
export function autoSync() {
  if (!zohoAvailable() || Date.now() - state.lastAuto < 120000) return;
  state.lastAuto = Date.now();
  const last = settings().last_sync_at;
  if (last && Date.now() - Date.parse(last) < 120000) { loadStatus(); return; }
  syncNow({ quiet: true });
}

export async function connect() {
  const r = await invoke('connect');
  location.href = r.url;
}
export async function disconnect() {
  if (!(await confirmDialog('Desligar o Zoho Calendar', 'O CRM deixa de usar a sua conta Zoho. Os eventos que já estão no calendário ficam lá.', { label: 'Desligar' }))) return;
  await invoke('disconnect');
  toast('Zoho Calendar desligado da sua conta.');
  await loadStatus(true);
}

export function chooseCalendar() {
  invoke('calendars').then(({ calendars }) => {
    const cur = settings().calendar_uid;
    openModal({
      title: 'Calendário global da Femik',
      body: `<p class="muted small">Escolha o calendário partilhado com a equipe (normalmente "Femik Planning"). O CRM guarda o identificador, não o nome: pode renomeá-lo depois no Zoho.</p>
        ${field('Calendário *', `<select name="uid" required>${opts(calendars.map((c) => ({ id: c.uid, label: `${c.name}${c.category ? ` (${c.category})` : ''}` })), cur || calendars.find((c) => /femik planning/i.test(c.name))?.uid, { empty: 'Escolha' })}</select>`)}`,
      submitLabel: 'Usar este calendário',
      onSubmit: async (form) => {
        await invoke('set_calendar', { uid: formData(form).uid });
        toast('Calendário definido. A sincronizar…');
        await loadStatus(true);
        syncNow({ quiet: true });
      },
    });
  }).catch((err) => toast(err.message, 'err'));
}

// --- envio de uma tarefa e exclusão do evento -------------------------------------
const pushing = new Map();
export function pushTask(task) {
  if (!zohoAvailable()) return;
  clearTimeout(pushing.get(task.id));
  // espera um instante: várias gravações seguidas (evento + lead) viram um envio só
  pushing.set(task.id, setTimeout(async () => {
    pushing.delete(task.id);
    try {
      let r = await invoke('push', { task_id: task.id });
      // a sincronização automática estava a enviar esta tarefa: tenta mais uma vez daqui a pouco
      if (r.result === 'busy') { await new Promise((ok) => setTimeout(ok, 6000)); r = await invoke('push', { task_id: task.id }); }
      if (r.result === 'error' && r.errors?.length) toast(`Zoho Calendar: ${r.errors[0]}`, 'err');
    } catch (err) {
      // sem ligação agora: o cron tenta de novo em até 5 minutos
      console.warn('Zoho push:', err.message);
    }
  }, 800));
}
export async function deleteEvent(task) {
  try { await invoke('delete_event', { task_id: task.id }); } catch (err) { toast(`O evento não foi apagado do Zoho: ${err.message}`, 'err'); }
}
store.hooks.taskPending = pushTask;
store.hooks.beforeTaskRemove = deleteEvent;

// --- ligar um evento externo a um lead --------------------------------------------
export function linkEventDialog(ev, { onDone } = {}) {
  const leads = store.all('leads').filter((l) => !l.closed_at).sort((a, b) => a.company.localeCompare(b.company));
  openModal({
    title: 'Ligar evento a um lead',
    body: `<p><strong>${esc(ev.title)}</strong></p>
      <p class="muted small">O evento continua no Femik Planning e passa a ser uma reunião do lead no CRM (com o marcador do CRM na descrição).</p>
      ${field('Lead / cliente *', `<select name="lead_id" required>${opts(leads.map((l) => ({ id: l.id, label: l.company })), '', { empty: 'Escolha o lead' })}</select>`)}`,
    submitLabel: 'Ligar',
    onSubmit: async (form) => {
      const leadId = formData(form).lead_id;
      const me = store.user;
      const now = new Date().toISOString();
      const code = (me.email || '').split('@')[0].toLowerCase();
      const row = {
        lead_id: leadId, title: ev.title || 'Reunião', kind: 'reuniao', notes: ev.description || '',
        assignee: ['isabel', 'kim', 'felipe'].includes(code) ? code : '', owner_id: me.id,
        done: false, done_at: null, mandatory: false, stage: null, event: 'zoho_externo',
        tz: ev.tz || undefined, cal_sync: true, zoho_event_uid: ev.id, zoho_etag: ev.etag, zoho_modified_at: ev.modified_at,
        history: [{ at: now, by: me.id, action: 'created', due: ev.start_date || null, note: 'Ligada a partir de um evento do Zoho Calendar' }],
      };
      if (ev.all_day) Object.assign(row, { due_date: ev.start_date, due_time: '' });
      else {
        const tz = ev.tz || deviceTz();
        const p = partsInTz(ev.start_at, tz);
        const dur = ev.end_at ? Math.max(5, Math.round((Date.parse(ev.end_at) - Date.parse(ev.start_at)) / 60000)) : 60;
        Object.assign(row, { due_date: p.date, due_time: p.time, tz, duration_min: dur });
      }
      await store.insert('tasks', row);
      toast('Evento ligado ao lead.');
      onDone && onDone();
    },
  });
}

// --- estado da tarefa no calendário -------------------------------------------------
export function calBadge(t) {
  if (!zohoAvailable()) return '';
  if (!t.cal_sync) return '';
  switch (t.cal_status) {
    case 'ok': return `<span class="cal-badge cal-ok" title="No Zoho Calendar (Femik Planning)">${icon('calendar')}<span>Zoho</span></span>`;
    case 'pending': return `<span class="cal-badge cal-pending" title="A enviar para o Zoho Calendar">${icon('calendar')}<span>a sincronizar</span></span>`;
    case 'error': return `<span class="cal-badge cal-err" title="${esc(t.cal_error || 'Erro ao sincronizar')}">${icon('alert')}<span>erro no Zoho</span></span>`;
    case 'removed': return t.done ? '' : `<span class="cal-badge cal-removed" title="O evento foi apagado no Zoho Calendar. Mude a data ou a hora para voltar a pôr no calendário.">${icon('alert')}<span>reunião removida do calendário — reagendar</span></span>`;
    default: return '';
  }
}

// --- barra de estado (topo da Agenda) -------------------------------------------------
export function zohoBar() {
  if (store.demo) return '<p class="muted small zoho-bar">Zoho Calendar: disponível com o Supabase ligado (fora do modo demonstração).</p>';
  if (!store.calReady) return '<p class="muted small zoho-bar">Zoho Calendar: falta rodar <code>supabase/zoho-calendar.sql</code> no Supabase.</p>';
  const st = state.status;
  const s = settings();
  const me = st?.me;
  if (!st) return `<div class="zoho-bar card"><div class="zb-info">${icon('calendar')}<div><strong>Zoho Calendar · ${esc(s.calendar_name || 'Femik Planning')}</strong><div class="muted small">A verificar a ligação…</div></div></div></div>`;
  const last = s.last_sync_at ? `Última sincronização: ${fmtDateTime(s.last_sync_at)}${s.last_sync_ok === false ? ' · com avisos' : ''}` : 'Ainda não sincronizado';
  const warn = state.notice ? `<span class="late-text">${esc(state.notice)}</span>`
    : st?.error ? `<span class="late-text">${esc(st.error)}</span>`
    : !s.calendar_uid ? `<span class="late-text">Calendário "Femik Planning" ainda não definido.</span>` : '';
  return `<div class="zoho-bar card">
    <div class="zb-info">${icon('calendar')}<div><strong>Zoho Calendar · ${esc(s.calendar_name || 'Femik Planning')}</strong>
      <div class="muted small" title="${esc(s.last_sync_message || '')}">${last}${warn ? ' · ' : ''}${warn}</div></div></div>
    <div class="zb-actions">
      ${me ? `<button class="btn btn-ghost btn-sm" data-zoho="sync" ${state.syncing ? 'disabled' : ''}>${icon('history')}<span>${state.syncing ? 'A sincronizar…' : 'Sincronizar agora'}</span></button>`
        : `<button class="btn btn-primary btn-sm" data-zoho="connect">${icon('calendar')}<span>Ligar a minha conta Zoho</span></button>`}
      ${me && !s.calendar_uid && store.can('admin') ? `<button class="btn btn-ghost btn-sm" data-zoho="choose">Escolher calendário</button>` : ''}
    </div>
  </div>`;
}
export function bindZohoBar(root) {
  root.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-zoho]');
    if (!b) return;
    const act = b.dataset.zoho;
    try {
      if (act === 'sync') await syncNow();
      else if (act === 'connect') { b.disabled = true; await connect(); }
      else if (act === 'disconnect') await disconnect();
      else if (act === 'choose') chooseCalendar();
    } catch (err) { toast(err.message, 'err'); b.disabled = false; }
  });
}

// --- cartão nas Configurações -------------------------------------------------------
export function zohoSettingsCard() {
  if (store.demo) return '';
  if (!store.calReady) {
    return `<section class="card"><h2 class="sec-title">Zoho Calendar</h2>
      <p class="muted small">Para ligar o calendário, rode <code>supabase/zoho-calendar.sql</code> no Supabase e publique a função <code>zoho-calendar</code> (ver <code>docs/zoho-calendar-setup.md</code>).</p></section>`;
  }
  const st = state.status;
  const s = settings();
  const people = store.all('profiles').filter((p) => p.active !== false);
  const conns = st?.connections || [];
  return `<section class="card" id="zoho-card">
    <h2 class="sec-title">Zoho Calendar</h2>
    <p class="muted small">Cada pessoa liga a sua própria conta Zoho (@femik.ca). Reuniões entram sempre no calendário <b>${esc(s.calendar_name || 'Femik Planning')}</b>; as outras tarefas, com o botão "Adicionar ao calendário".</p>
    ${st?.error ? `<p class="late-text small">${esc(st.error)}</p>` : ''}
    <ul class="zoho-people">${people.map((p) => {
      const c = conns.find((x) => x.user_id === p.id);
      return `<li><strong>${esc(p.name)}</strong> <span class="${c ? (c.last_error ? 'late-text' : 'ok-text') : 'muted'} small">${c ? (c.last_error ? esc(c.last_error) : c.has_calendar ? 'ligado' : 'ligado, sem acesso ao calendário') : 'não ligado'}</span></li>`;
    }).join('')}</ul>
    <div class="row-btns">
      ${st?.me ? `<button class="btn btn-ghost btn-sm" data-zoho="disconnect">Desligar a minha conta</button>` : `<button class="btn btn-primary btn-sm" data-zoho="connect">${icon('calendar')}<span>Ligar a minha conta Zoho</span></button>`}
      ${st?.me && store.can('admin') ? `<button class="btn btn-ghost btn-sm" data-zoho="choose">${s.calendar_uid ? 'Trocar calendário' : 'Escolher calendário'}</button>` : ''}
      ${st?.me ? `<button class="btn btn-ghost btn-sm" data-zoho="sync">Sincronizar agora</button>` : ''}
    </div>
    ${s.last_sync_at ? `<p class="muted small">Última sincronização: ${fmtDateTime(s.last_sync_at)} — ${esc(s.last_sync_message || '')}</p>` : ''}
  </section>`;
}

// --- volta do Zoho depois da autorização (#/agenda?zoho=ok) ---------------------------
export function handleOAuthReturn(query) {
  if (!query) return;
  const q = new URLSearchParams(query);
  const z = q.get('zoho');
  if (!z) return;
  history.replaceState(null, '', location.pathname + location.search + '#/agenda');
  if (z === 'ok') {
    toast('Conta Zoho ligada.');
    // confere no servidor: se a ligação não ficou gravada, avisa na barra (não só no aviso que some)
    loadStatus(true).then((st) => {
      if (st && !st.error && !st.me) { state.notice = 'O Zoho autorizou, mas a ligação não ficou gravada no banco. Veja os logs da função zoho-calendar.'; changed(); }
      else syncNow({ quiet: true });
    });
    return;
  }
  state.notice = z === 'sem_calendario'
    ? 'Conta Zoho ligada, mas o calendário "Femik Planning" não apareceu nesta conta. Confirme a partilha no Zoho.'
    : (q.get('msg') || 'Não foi possível ligar o Zoho Calendar.');
  toast(state.notice, 'err');
  loadStatus(true);
}

