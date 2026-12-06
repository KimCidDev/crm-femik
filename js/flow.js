// Fluxo comercial na interface: registrar gatilhos (eventos), criar a tarefa
// obrigatória seguinte, transferir tarefas com histórico e corrigir etapas.

import { store } from './store.js';
import { stageLabel, stageNum, LOST_REASONS, LIMBO_REASONS, CURRENCIES, PROJECT_STATUS, STAGES } from './data.js';
import {
  ASSIGNEES, assigneeLabel, membersOf, computeDue, dueHint, STAGE_TASK, availableEvents, eventById, REOPEN_STAGES,
  assigneeForProfile,
} from './flow-rules.js';
import { esc, icon, opts, field, openModal, formData, toast, todayStr, fmtDate, fmtDateTime, avatar, $, $$ } from './ui.js';
import { deviceTz, tzLabel, defaultDuration } from './tz.js';

const nowISO = () => new Date().toISOString();
const num = (v) => (v === '' || v === null || v === undefined ? null : Number(String(v).replace(',', '.')));

// --- leitura -------------------------------------------------------------------
export const taskMembers = (t) => membersOf(t, store.all('profiles'));
export const isMine = (t) => taskMembers(t).includes(store.user?.id);
export function openMandatory(leadId) {
  return store.all('tasks').filter((t) => t.lead_id === leadId && t.mandatory && !t.done)
    .sort((a, b) => (a.due_date || '').localeCompare(b.due_date || ''));
}
export const myAssignee = () => assigneeForProfile(store.user);
export function assigneeAvatars(t) {
  const ids = taskMembers(t);
  const people = ids.map((id) => store.profile(id)).filter(Boolean);
  return `<span class="avatars" title="${esc(assigneeLabel(t.assignee) || store.profileName(t.owner_id))}">${people.map((p) => avatar(p, 'sm')).join('') || avatar(null, 'sm')}</span>`;
}
const ownerFor = (assignee) => membersOf({ assignee }, store.all('profiles'))[0] || store.user.id;
const assigneeOpts = (sel, suggested) => ASSIGNEES.map((a) =>
  `<option value="${a.id}"${a.id === sel ? ' selected' : ''}>${esc(a.label)}${a.id === suggested ? ' (sugerido)' : ''}</option>`).join('');

// --- aplicar um gatilho -----------------------------------------------------------
export async function applyEvent(leadId, eventId, d = {}) {
  const lead = store.get('leads', leadId);
  const ev = eventById(eventId);
  if (!lead || !ev) throw new Error('Evento inválido.');
  const open = openMandatory(leadId);
  if (!availableEvents(lead, open[0]).some((e) => e.id === ev.id)) throw new Error('Este evento não está disponível na etapa atual.');
  const now = nowISO();
  const me = store.user.id;
  const newStage = ev.to === '$pick' ? d.reopen_stage : (ev.to || lead.stage);
  const effects = ev.effects || [];

  // 1. conclui a tarefa obrigatória atual (a não ser que ela continue)
  if (!ev.keepTask) {
    for (const t of open) {
      await store.update('tasks', t.id, {
        done: true, done_at: now,
        history: [...(t.history || []), { at: now, by: me, action: 'completed', event: ev.id, note: ev.label }],
      });
    }
  }

  // 2. cria a próxima tarefa obrigatória
  let created = null;
  if (ev.task) {
    const def = ev.task.fromStage ? STAGE_TASK[newStage] : ev.task.inherit ? { title: open[0]?.title, kind: open[0]?.kind || 'tarefa' } : ev.task;
    if (!d.assignee) throw new Error('Escolha o responsável pela próxima tarefa.');
    if (!d.due) throw new Error('Defina o prazo da próxima tarefa.');
    created = await store.insert('tasks', {
      lead_id: leadId, title: (d.title || def.title).trim(), kind: def.kind || 'tarefa', assignee: d.assignee, owner_id: ownerFor(d.assignee),
      due_date: d.due, due_time: d.time || '', done: false, done_at: null, notes: '', mandatory: true, stage: newStage, event: ev.id,
      tz: deviceTz(), ...((def.kind || 'tarefa') === 'reuniao' ? { duration_min: Number(d.duration) || defaultDuration(newStage) } : {}),
      history: [{ at: now, by: me, action: 'created', to: d.assignee, due: d.due, note: `Gatilho: ${ev.label}` }],
    });
  }

  // 3. atualiza o lead
  const patch = {};
  if (newStage !== lead.stage) { patch.stage = newStage; patch.stage_changed_at = now; }
  if (effects.includes('interest')) patch.interest = true;
  if (effects.includes('won')) { patch.won_at = now; patch.status = 'cliente'; }
  if (effects.includes('lost')) { patch.lost_at = now; patch.lost_reason = d.reason || ''; }
  if (effects.includes('reopen')) { patch.closed_at = null; patch.lost_at = null; patch.lost_reason = ''; }
  if (effects.includes('limbo')) {
    if (!d.limbo_reason) throw new Error('Escolha por que o lead vai para o Limbo.');
    // o motivo do Limbo fica em lost_reason (sem lost_at: não é perda); a data de revisão, na próxima ação
    Object.assign(patch, { closed_at: null, lost_at: null, lost_reason: d.limbo_reason,
      next_action: d.revisit ? 'Revisitar o lead do Limbo' : '', next_action_date: d.revisit || null });
  }
  if (effects.includes('close')) { patch.closed_at = now; patch.next_action = ''; patch.next_action_date = null; }
  if (ev.contact) patch.last_contact_at = now;
  if (created) { patch.next_action = created.title; patch.next_action_date = created.due_date; }
  else if (ev.keepTask && open[0]) { patch.next_action = open[0].title; patch.next_action_date = open[0].due_date; }
  if (Object.keys(patch).length) await store.update('leads', leadId, patch);

  // 4. efeitos em outros registros
  const props = store.byLead('proposals', leadId).filter((p) => p.status !== 'recusada')
    .sort((a, b) => (b.updated_at || '').localeCompare(a.updated_at || ''));
  if (effects.includes('proposal_accepted') && props[0]) await store.update('proposals', props[0].id, { status: 'aceita' });
  if (effects.includes('proposal_negotiation') && props[0] && ['rascunho', 'enviada'].includes(props[0].status)) await store.update('proposals', props[0].id, { status: 'negociacao' });
  if (effects.includes('lost') && props[0] && props[0].status !== 'aceita') await store.update('proposals', props[0].id, { status: 'recusada' });
  if (effects.includes('contract') && d.contract) await store.insert('contracts', { ...d.contract, lead_id: leadId, project_status: 'andamento' });
  if (effects.includes('project_done')) {
    for (const c of store.byLead('contracts', leadId)) await store.update('contracts', c.id, { project_status: 'concluido' });
  }

  // 5. registra no histórico de atendimento
  const parts = [`${stageNum(newStage)} · ${ev.label}`];
  if (d.reason) parts.push(`Motivo: ${d.reason}${d.reason_details ? ` — ${d.reason_details}` : ''}`);
  if (d.reason_text) parts.push(`Motivo: ${d.reason_text}`);
  if (effects.includes('limbo')) parts.push(`Motivo do Limbo: ${d.limbo_reason}${d.revisit ? ` · revisitar em ${fmtDate(d.revisit)}` : ''}`);
  if (created) parts.push(`Próxima tarefa: ${created.title} → ${assigneeLabel(created.assignee)}, até ${fmtDate(created.due_date)}`);
  if (effects.includes('close')) parts.push('Oportunidade encerrada.');
  if (d.notes) parts.push(d.notes);
  await store.insert('interactions', { lead_id: leadId, type: ev.contact || 'nota', summary: parts.join('\n'), at: now, user_id: me });
  return created;
}

// --- diálogo "Registrar evento" ---------------------------------------------------
export function openEventDialog(leadId, { preset, onDone, onCancel } = {}) {
  const lead = store.get('leads', leadId);
  const open = openMandatory(leadId);
  const events = availableEvents(lead, open[0]);
  if (!events.length) { toast('Não há eventos disponíveis: a oportunidade está encerrada.', 'err'); return; }
  let saved = false;
  const sel = events.find((e) => e.id === preset)?.id || '';
  openModal({
    title: `Registrar evento · ${lead.company}`,
    wide: true,
    submitLabel: 'Confirmar evento',
    body: `
      <div class="ev-now"><span class="stage-n">${esc(stageNum(lead.stage))}</span><div><div class="muted small">Etapa atual</div><strong>${esc(stageLabel(lead.stage))}</strong>
        ${open[0] ? `<div class="small">Tarefa pendente: ${esc(open[0].title)} · ${esc(assigneeLabel(open[0].assignee))}</div>` : ''}</div></div>
      <fieldset class="ev-list"><legend class="field-label">O que aconteceu? (gatilho)</legend>
        ${events.map((e) => `<label class="ev-opt"><input type="radio" name="event" value="${e.id}" ${e.id === sel ? 'checked' : ''} required>
          <span><b>${esc(e.label)}</b><small class="muted">${e.to && e.to !== '$pick' && e.to !== lead.stage ? `→ ${esc(stageNum(e.to))} ${esc(stageLabel(e.to))}` : e.to === '$pick' ? '→ etapa escolhida' : 'continua nesta etapa'}</small></span></label>`).join('')}
      </fieldset>
      <div id="ev-detail"></div>`,
    onOpen: (form) => {
      const draw = () => {
        const ev = eventById(form.event.value);
        $('#ev-detail', form).innerHTML = ev ? detailHtml(lead, ev, open[0]) : '';
        if (ev) bindDetail(form, lead, ev);
      };
      $$('input[name=event]', form).forEach((r) => r.addEventListener('change', draw));
      draw();
    },
    onSubmit: async (form) => {
      const ev = eventById(form.event.value);
      if (!ev) { toast('Escolha o que aconteceu.', 'err'); return false; }
      const d = formData(form);
      const data = {
        title: d.title, assignee: d.assignee, due: d.due, time: d.time, duration: d.duration, notes: (d.notes || '').trim(),
        reason: d.reason, reason_details: (d.reason_details || '').trim(), reason_text: (d.reason_text || '').trim(), reopen_stage: d.reopen_stage,
        limbo_reason: d.limbo_reason, revisit: d.revisit || '',
      };
      if ((ev.fields || []).includes('contract')) {
        data.contract = {
          services: d.c_services.trim(), value: num(d.c_value), currency: d.c_currency, monthly_value: num(d.c_monthly),
          start_date: d.c_start || null, end_date: d.c_end || null, project_owner_id: d.c_owner,
        };
      }
      await applyEvent(leadId, ev.id, data);
      saved = true;
      toast(ev.task ? 'Evento registrado. Próxima tarefa criada.' : (ev.effects || []).includes('limbo') ? 'Lead movido para o Limbo.' : 'Evento registrado. Oportunidade encerrada.');
      onDone && onDone();
    },
  });
  $$('#modal-root [data-close]').forEach((b) => b.addEventListener('click', () => { if (!saved) onCancel && onCancel(); }));
}

function detailHtml(lead, ev, openTask) {
  const f = ev.fields || [];
  const out = [];
  const dueLabelField = f.find((x) => x.startsWith('dueLabel:'));
  if (f.includes('reason')) {
    out.push(`<div class="grid2">${field('Motivo do encerramento *', `<select name="reason" required>${opts(LOST_REASONS, '', { empty: 'Escolha o motivo' })}</select>`)}
      ${field('Detalhes', '<input name="reason_details" placeholder="O que pesou na decisão?">')}</div>`);
  }
  if (f.includes('limbo')) {
    out.push(`<div class="grid2">${field('Por que vai para o Limbo? *', `<select name="limbo_reason" required>${opts(LIMBO_REASONS, '', { empty: 'Escolha o motivo' })}</select>`)}
      ${field('Revisitar em', `<input name="revisit" type="date" min="${todayStr()}">`, { hint: 'Opcional: uma data para dar outra olhada.' })}</div>`);
  }
  if (f.includes('reason_text')) out.push(field('Motivo da reprogramação *', '<input name="reason_text" required placeholder="Ex.: pagamento da entrada atrasou">', { full: true }));
  if (f.includes('reopen_stage')) {
    out.push(field('Retomar em qual etapa? *', `<select name="reopen_stage" required>${opts(REOPEN_STAGES.map((s) => ({ id: s, label: `${stageNum(s)} · ${stageLabel(s)}` })), 'apresentacao')}</select>`));
  }
  if (f.includes('contract')) {
    const accepted = store.byLead('proposals', lead.id).find((p) => p.status === 'aceita');
    const items = accepted ? (accepted.items || []) : [];
    const once = items.filter((i) => i.unit !== 'mensal').reduce((s, i) => s + (Number(i.qty) || 0) * (Number(i.price) || 0), 0);
    const monthly = items.filter((i) => i.unit === 'mensal').reduce((s, i) => s + (Number(i.qty) || 0) * (Number(i.price) || 0), 0);
    out.push(`<h3 class="sub-title">Contrato (obrigatório para iniciar a execução)</h3><div class="grid2">
      ${field('Serviços contratados *', `<input name="c_services" required value="${esc(items.map((i) => i.description).join(', ') || lead.service_interest || '')}">`, { full: true })}
      <div class="field"><span class="field-label">Valor (pagamento único)</span><div class="row-input"><input name="c_value" inputmode="decimal" value="${esc(once || lead.value_estimate || '')}"><select name="c_currency" class="w-cur">${opts(CURRENCIES, accepted?.currency || lead.currency)}</select></div></div>
      ${field('Valor mensal recorrente', `<input name="c_monthly" inputmode="decimal" value="${esc(monthly || '')}">`)}
      ${field('Início', `<input name="c_start" type="date" value="${todayStr()}">`)}
      ${field('Término previsto', '<input name="c_end" type="date">')}
      ${field('Responsável pelo projeto', `<select name="c_owner">${opts(store.all('profiles').filter((p) => p.active !== false).map((p) => ({ id: p.id, label: p.name })), store.all('profiles').find((p) => p.email === 'kim@femik.ca')?.id || store.user.id)}</select>`)}
    </div>`);
  }
  if (ev.task) {
    const def = ev.task.fromStage ? null : ev.task.inherit ? { title: openTask?.title || '', assignee: openTask?.assignee || 'kf', kind: openTask?.kind } : ev.task;
    const meeting = f.includes('meeting');
    out.push(`<div class="ev-task">
      <h3 class="sub-title">${icon('tarefas')}<span>Próxima tarefa obrigatória</span></h3>
      <div class="grid2">
        ${field('Tarefa *', `<input name="title" required value="${esc(def?.title || '')}">`, { full: true })}
        ${field('Responsável *', `<select name="assignee" required>${assigneeOpts(def?.assignee || 'isabel', def?.assignee || 'isabel')}</select>`, { hint: 'O CRM sugere; você pode trocar.' })}
        ${field(meeting ? 'Data da reunião *' : dueLabelField ? `${dueLabelField.split(':')[1]} *` : 'Prazo *', `<input name="due" type="date" required value="${esc(def ? computeDue(def.due, { lead }) : todayStr())}">`, { hint: meeting ? 'Confirme vídeo, horário e fuso com o cliente.' : (def ? `Regra: ${dueHint(def.due)}` : '') })}
        ${meeting ? field('Horário', '<input name="time" type="time">', { hint: `No seu fuso (${tzLabel(deviceTz())}). Cada pessoa vê no fuso dela.` }) : ''}
        ${meeting && store.calReady ? field('Duração (min)', `<input name="duration" type="number" min="5" step="5" inputmode="numeric" value="${defaultDuration(ev.to)}">`, { hint: store.demo ? '' : 'Vai para o Femik Planning (Zoho).' }) : ''}
      </div></div>`);
  } else if (f.includes('limbo')) {
    out.push('<p class="ev-end ev-limbo">O lead sai do funil ativo, sem tarefa obrigatória, mas <b>não é cancelado</b>: fica guardado no Limbo com o histórico, para ser retomado quando um novo contexto justificar outro contato ou proposta.</p>');
  } else {
    out.push('<p class="ev-end">Depois deste registro não há próxima etapa ativa: a oportunidade fica encerrada.</p>');
  }
  if (ev.id === 'projeto_aceito') out.push('<p class="muted small">Dossiê: credenciais e senhas vão por meio seguro, nunca anexadas em e-mail ou PDF.</p>');
  out.push(field('Registro / observações', '<textarea name="notes" rows="2" placeholder="Opcional: entra no histórico de atendimento"></textarea>', { full: true }));
  return out.join('');
}

function bindDetail(form, lead, ev) {
  const rs = form.reopen_stage;
  if (rs) {
    const upd = () => {
      const def = STAGE_TASK[rs.value];
      form.title.value = def.title;
      form.assignee.innerHTML = assigneeOpts(def.assignee, def.assignee);
      form.due.value = computeDue(def.due, { lead });
    };
    rs.addEventListener('change', upd); upd();
  }
}

// --- transferir tarefa (reatribuição com histórico) -------------------------------
export function transferDialog(task, { onDone } = {}) {
  openModal({
    title: 'Transferir tarefa',
    body: `<p class="muted small">${esc(task.title)}</p><div class="grid2">
      ${field('Novo responsável *', `<select name="assignee" required>${assigneeOpts(task.assignee, '')}</select>`)}
      ${field('Prazo', `<input name="due" type="date" required value="${esc(task.due_date)}">`)}
      ${field('Motivo / observação', '<input name="note" placeholder="Opcional">', { full: true })}
    </div>`,
    submitLabel: 'Transferir',
    onSubmit: async (form) => {
      const d = formData(form);
      if (d.assignee === task.assignee && d.due === task.due_date) { toast('Nada mudou.', 'err'); return false; }
      const now = nowISO();
      const entry = { at: now, by: store.user.id, action: d.assignee !== task.assignee ? 'reassigned' : 'due_changed', from: task.assignee, to: d.assignee, due_from: task.due_date, due: d.due, note: d.note.trim() };
      await store.update('tasks', task.id, { assignee: d.assignee, owner_id: ownerFor(d.assignee), due_date: d.due, history: [...(task.history || []), entry] });
      if (task.mandatory && task.lead_id) await store.update('leads', task.lead_id, { next_action_date: d.due });
      toast('Tarefa transferida.');
      onDone && onDone();
    },
  });
}

const ACTION_LABEL = { created: 'criou', reassigned: 'transferiu', due_changed: 'mudou o prazo', completed: 'concluiu', reopened: 'reabriu', edited: 'editou' };
export function historyDialog(task) {
  const rows = (task.history || []).slice().reverse();
  openModal({
    title: 'Histórico da tarefa',
    body: `<p><strong>${esc(task.title)}</strong></p>
      <dl class="infos one small"><div class="info"><dt>Criada por</dt><dd>${esc(store.profileName(task.created_by))} · ${fmtDateTime(task.created_at)}</dd></div>
      <div class="info"><dt>Responsável atual</dt><dd>${esc(assigneeLabel(task.assignee))} · prazo ${fmtDate(task.due_date)}</dd></div>
      ${task.done ? `<div class="info"><dt>Concluída</dt><dd>${fmtDateTime(task.done_at)}</dd></div>` : ''}</dl>
      <ul class="audit">${rows.map((h) => `<li><span class="muted small">${fmtDateTime(h.at)}</span><div><strong>${esc(h.by === 'zoho' ? 'Zoho Calendar' : store.profileName(h.by))}</strong> ${esc(ACTION_LABEL[h.action] || h.action)}
        ${h.from && h.from !== h.to ? ` de <b>${esc(assigneeLabel(h.from))}</b>` : ''}${h.to ? ` para <b>${esc(assigneeLabel(h.to))}</b>` : ''}
        ${h.due ? ` · prazo ${fmtDate(h.due)}${h.due_from && h.due_from !== h.due ? ` (antes ${fmtDate(h.due_from)})` : ''}` : ''}
        ${h.note ? `<div class="muted small">${esc(h.note)}</div>` : ''}</div></li>`).join('') || '<li class="muted">Sem registros.</li>'}</ul>`,
  });
}

// --- corrigir etapa (só administrador) ou criar a tarefa que falta ----------------
export function stageTaskDialog(lead, { admin = false, onDone } = {}) {
  const startStage = lead.stage;
  openModal({
    title: admin ? `Corrigir etapa · ${lead.company}` : `Criar tarefa obrigatória · ${lead.company}`,
    wide: true,
    submitLabel: admin ? 'Corrigir etapa' : 'Criar tarefa',
    body: `${admin ? '<p class="muted small">Use só para corrigir dados (por exemplo, um lead que já estava adiantado). A mudança fica registrada com o motivo. No dia a dia, avance pelo botão Registrar evento.</p>' : ''}
      <div class="grid2">
      ${admin ? field('Etapa correta *', `<select name="stage" required>${opts(STAGES.map((s) => ({ id: s.id, label: `${s.n} · ${s.label}` })), startStage)}</select>`) : ''}
      ${admin ? field('Motivo da correção *', '<input name="reason" required>') : ''}
      ${field('Tarefa obrigatória *', `<input name="title" required value="${esc(STAGE_TASK[startStage]?.title || '')}">`, { full: true })}
      ${field('Responsável *', `<select name="assignee" required>${assigneeOpts(STAGE_TASK[startStage]?.assignee, STAGE_TASK[startStage]?.assignee)}</select>`)}
      ${field('Prazo *', `<input name="due" type="date" required value="${esc(computeDue(STAGE_TASK[startStage]?.due, { lead }))}">`)}
    </div>`,
    onOpen: (form) => {
      if (!form.stage) return;
      form.stage.addEventListener('change', () => {
        const def = STAGE_TASK[form.stage.value];
        form.title.value = def.title;
        form.assignee.innerHTML = assigneeOpts(def.assignee, def.assignee);
        form.due.value = computeDue(def.due, { lead });
      });
    },
    onSubmit: async (form) => {
      const d = formData(form);
      const now = nowISO();
      const stage = d.stage || lead.stage;
      for (const t of openMandatory(lead.id)) {
        await store.update('tasks', t.id, { done: true, done_at: now, history: [...(t.history || []), { at: now, by: store.user.id, action: 'completed', note: admin ? `Etapa corrigida: ${d.reason}` : 'Substituída' }] });
      }
      const created = await store.insert('tasks', {
        lead_id: lead.id, title: d.title.trim(), kind: STAGE_TASK[stage]?.kind || 'tarefa', assignee: d.assignee, owner_id: ownerFor(d.assignee),
        due_date: d.due, due_time: '', done: false, done_at: null, notes: '', mandatory: true, stage, event: admin ? 'correcao' : 'manual',
        history: [{ at: now, by: store.user.id, action: 'created', to: d.assignee, due: d.due, note: admin ? `Correção de etapa: ${d.reason}` : 'Tarefa da etapa criada manualmente' }],
      });
      const patch = { next_action: created.title, next_action_date: created.due_date };
      if (stage !== lead.stage) Object.assign(patch, { stage, stage_changed_at: now, closed_at: null });
      await store.update('leads', lead.id, patch);
      await store.insert('interactions', { lead_id: lead.id, type: 'nota', summary: admin ? `Etapa corrigida para ${stageNum(stage)} ${stageLabel(stage)} — ${d.reason}` : `Tarefa obrigatória criada: ${created.title}`, at: now, user_id: store.user.id });
      toast(admin ? 'Etapa corrigida.' : 'Tarefa criada.');
      onDone && onDone();
    },
  });
}
