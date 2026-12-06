// Agenda e tarefas: obrigatórias do fluxo e avulsas; atrasadas, hoje, próximas, concluídas.

import { store } from '../store.js';
import { taskKindLabel, stageNum } from '../data.js';
import { assigneeLabel } from '../flow-rules.js';
import { isMine, assigneeAvatars, openEventDialog, transferDialog, historyDialog, taskMembers } from '../flow.js';
import { esc, icon, opts, fmtDate, relDays, todayStr, addDays, toast, confirmDialog, emptyState, $, $$ } from '../ui.js';
import { taskForm } from '../forms.js';
import { taskWhen } from '../tz.js';
import { calBadge, zohoAvailable, zohoBar, bindZohoBar, autoSync, pushTask } from '../zoho.js';

const state = { scope: 'mine', person: '' };

const canTouch = (t) => store.can('edit') || isMine(t);

export function taskItem(t, { showLead = true } = {}) {
  const lead = t.lead_id ? store.get('leads', t.lead_id) : null;
  const today = todayStr();
  const w = taskWhen(t);
  const late = !t.done && w.date < today;
  const touch = canTouch(t);
  const canDelete = store.can('delete') || (!t.mandatory && t.created_by === store.user.id);
  return `<li class="task ${t.done ? 'done' : ''} ${late ? 'late' : ''} ${t.mandatory ? 'mandatory' : ''}" data-id="${t.id}">
    <button class="tcheck" data-act="toggle" aria-label="${t.done ? 'Concluída' : t.mandatory ? 'Concluir: registrar o evento' : 'Concluir'}" ${touch && !(t.done && t.mandatory) ? '' : 'disabled'}>${t.done ? icon('check') : ''}</button>
    <div class="task-main">
      <div class="task-title">${esc(t.title)}</div>
      <div class="task-meta">
        ${t.mandatory ? `<span class="chip chip-must" title="Tarefa obrigatória da etapa">${esc(stageNum(t.stage))} · obrigatória</span>` : `<span class="chip chip-${t.kind}">${esc(taskKindLabel(t.kind))}</span>`}
        <span class="${late ? 'late-text' : ''}">${fmtDate(w.date, false)}${w.time ? ' · ' + esc(w.time) : ''}${t.duration_min && w.time && t.kind === 'reuniao' ? ` <span class="muted">(${t.duration_min} min)</span>` : ''} <span class="muted">(${esc(relDays(w.date))})</span></span>
        ${w.origin ? `<span class="muted" title="Horário de quem agendou">origem: ${esc(w.origin)}</span>` : ''}
        <span class="who">${esc(assigneeLabel(t.assignee) !== '—' ? assigneeLabel(t.assignee) : store.profileName(t.owner_id))}</span>
        ${showLead && lead ? `<a href="#/lead/${lead.id}">${esc(lead.company)}</a>` : ''}
        ${calBadge(t)}
      </div>
    </div>
    <div class="task-side">
      ${assigneeAvatars(t)}
      ${!t.done && touch && zohoAvailable() && !t.cal_sync ? `<button class="icon-btn" data-act="cal-add" title="Adicionar ao calendário" aria-label="Adicionar ao calendário">${icon('calendar')}</button>` : ''}
      ${touch && zohoAvailable() && t.cal_sync && t.cal_status === 'error' ? `<button class="icon-btn" data-act="cal-retry" title="Tentar enviar de novo ao Zoho" aria-label="Tentar enviar de novo ao Zoho">${icon('history')}</button>` : ''}
      ${!t.done && touch ? `<button class="icon-btn" data-act="transfer" title="Transferir" aria-label="Transferir">${icon('leads')}</button>` : ''}
      <button class="icon-btn" data-act="history" title="Histórico" aria-label="Histórico">${icon('history')}</button>
      ${!t.done && touch ? `<button class="icon-btn" data-act="edit" aria-label="Editar">${icon('edit')}</button>` : ''}
      ${canDelete ? `<button class="icon-btn" data-act="del" aria-label="Excluir">${icon('trash')}</button>` : ''}
    </div>
  </li>`;
}

export function bindTaskList(root, refresh) {
  root.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const li = btn.closest('.task');
    const t = store.get('tasks', li.dataset.id);
    if (!t) return;
    try {
      const act = btn.dataset.act;
      if (act === 'toggle') {
        if (t.mandatory) {
          if (t.done) return;
          // concluir uma tarefa obrigatória = registrar o gatilho e criar a próxima
          openEventDialog(t.lead_id, { onDone: refresh });
          return;
        }
        const now = new Date().toISOString();
        await store.update('tasks', t.id, {
          done: !t.done, done_at: t.done ? null : now,
          history: [...(t.history || []), { at: now, by: store.user.id, action: t.done ? 'reopened' : 'completed' }],
        });
        toast(t.done ? 'Tarefa concluída.' : 'Tarefa reaberta.');
        refresh();
      } else if (act === 'cal-add') {
        await store.update('tasks', t.id, { cal_sync: true });
        toast('A adicionar ao calendário Femik Planning…');
        refresh();
      } else if (act === 'cal-retry') {
        await store.update('tasks', t.id, { cal_status: 'pending', cal_error: '', cal_local_at: new Date().toISOString() });
        pushTask(t);
        refresh();
      } else if (act === 'transfer') transferDialog(t, { onDone: refresh });
      else if (act === 'history') historyDialog(t);
      else if (act === 'edit') taskForm(t, { onSaved: refresh });
      else if (act === 'del') {
        if (await confirmDialog('Excluir tarefa', `Excluir "${t.title}"?`, { label: 'Excluir' })) {
          await store.remove('tasks', t.id); toast('Tarefa excluída.'); refresh();
        }
      }
    } catch (err) { toast(err.message, 'err'); }
  });
}

export function render(el, { refresh }) {
  const today = todayStr();
  const week = addDays(today, 7);
  let tasks = store.all('tasks');
  if (state.scope === 'mine') tasks = tasks.filter(isMine);
  else if (state.person) tasks = tasks.filter((t) => taskMembers(t).includes(state.person));
  const key = (t) => { const w = taskWhen(t); return { d: w.date, k: w.date + (w.time || '99') }; };
  const open = tasks.filter((t) => !t.done).map((t) => ({ t, ...key(t) })).sort((a, b) => a.k.localeCompare(b.k));
  const pick = (fn) => open.filter(fn).map((x) => x.t);
  const groups = [
    { title: 'Atrasadas', items: pick((x) => x.d < today), cls: 'late' },
    { title: 'Hoje', items: pick((x) => x.d === today) },
    { title: 'Próximos 7 dias', items: pick((x) => x.d > today && x.d <= week) },
    { title: 'Mais tarde', items: pick((x) => x.d > week) },
  ];
  const done = tasks.filter((t) => t.done).sort((a, b) => (b.done_at || '').localeCompare(a.done_at || '')).slice(0, 30);

  el.innerHTML = `
    <header class="page-head">
      <div><h1>Agenda e tarefas</h1><p class="muted">As tarefas obrigatórias nascem dos eventos de cada etapa. Concluir uma delas pede o próximo evento.</p></div>
      ${store.can('task') ? `<div class="head-actions">
        <button class="btn btn-ghost" id="new-meet">${icon('calendar')}<span>Reunião avulsa</span></button>
        <button class="btn btn-primary" id="new-task">${icon('plus')}<span>Tarefa avulsa</span></button>
      </div>` : ''}
    </header>
    ${agendaTabs('lista')}
    <div id="zoho-bar">${zohoBar()}</div>
    <div class="filters">
      <div class="seg" role="tablist">
        <button class="${state.scope === 'mine' ? 'on' : ''}" data-scope="mine">Minhas</button>
        <button class="${state.scope === 'all' ? 'on' : ''}" data-scope="all">Toda a equipe</button>
      </div>
      ${state.scope === 'all' ? `<select id="t-person">${opts(store.all('profiles').map((p) => ({ id: p.id, label: p.name })), state.person, { empty: 'Todas as pessoas' })}</select>` : ''}
    </div>
    <div id="task-groups">
      ${groups.map((g) => g.items.length ? `<section class="card"><h2 class="sec-title ${g.cls || ''}">${g.title} <span class="count">${g.items.length}</span></h2><ul class="tasks">${g.items.map((t) => taskItem(t)).join('')}</ul></section>` : '').join('') ||
        `<section class="card">${emptyState('Nenhuma tarefa pendente.')}</section>`}
      ${done.length ? `<details class="card"><summary class="sec-title">Concluídas <span class="count">${done.length}</span></summary><ul class="tasks">${done.map((t) => taskItem(t)).join('')}</ul></details>` : ''}
    </div>`;

  $$('[data-scope]', el).forEach((b) => b.addEventListener('click', () => { state.scope = b.dataset.scope; refresh(); }));
  const sp = $('#t-person', el);
  if (sp) sp.addEventListener('change', () => { state.person = sp.value; refresh(); });
  const nt = $('#new-task', el); if (nt) nt.addEventListener('click', () => taskForm(null, { onSaved: refresh }));
  const nm = $('#new-meet', el); if (nm) nm.addEventListener('click', () => taskForm(null, { kind: 'reuniao', onSaved: refresh }));
  bindTaskList($('#task-groups', el), refresh);
  bindZohoBar($('#zoho-bar', el));
  autoSync();
}

// Lista ↔ Calendário (as duas vistas da Agenda)
export function agendaTabs(on) {
  return `<nav class="seg agenda-tabs" aria-label="Vista da agenda">
    <a href="#/tarefas" class="${on === 'lista' ? 'on' : ''}">${icon('tarefas')}<span>Lista</span></a>
    <a href="#/agenda" class="${on === 'calendario' ? 'on' : ''}">${icon('calendar')}<span>Calendário</span></a>
  </nav>`;
}
