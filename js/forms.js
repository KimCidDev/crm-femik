// Formulários (modais) partilhados entre as telas.
import { raioxReady, assignCode } from './raio-x.js';

import { store } from './store.js';
import {
  COUNTRIES, CURRENCIES, CURRENCY_BY_COUNTRY, SOURCES, SERVICE_CATEGORIES, URGENCY,
  INTERACTION_TYPES, TASK_KINDS, PROJECT_STATUS, UNITS,
} from './data.js';
import { ASSIGNEES, STAGE_TASK, computeDue, dueHint, membersOf, assigneeForProfile } from './flow-rules.js';
import { esc, opts, field, openModal, formData, toast, todayStr, $, money } from './ui.js';
import { taskWhen, deviceTz, tzLabel, defaultDuration } from './tz.js';

const activeProfiles = () => store.all('profiles').filter((p) => p.active !== false);
const profileOpts = (sel, empty) => opts(activeProfiles().map((p) => ({ id: p.id, label: p.name })), sel, empty !== undefined ? { empty } : {});
const assigneeSelect = (sel, suggested) => ASSIGNEES.map((a) =>
  `<option value="${a.id}"${a.id === sel ? ' selected' : ''}>${esc(a.label)}${a.id === suggested ? ' (sugerido)' : ''}</option>`).join('');
const ownerFor = (assignee) => membersOf({ assignee }, store.all('profiles'))[0] || store.user.id;
export const splitServices = (v) => String(v || '').split(',').map((x) => x.trim()).filter(Boolean);
export function normalizeUrl(v) {
  const s = String(v || '').trim();
  if (!s) return '';
  return /^https?:\/\//i.test(s) ? s : `https://${s}`;
}
const num = (v) => (v === '' || v === null || v === undefined ? null : Number(String(v).replace(',', '.')));

// --- lead -------------------------------------------------------------------
export function leadForm(lead = null, { onSaved, stage } = {}) {
  const l = lead || { country: 'Brasil', currency: 'BRL', stage: 'novo', owner_id: store.user.id, source: 'Prospecção ativa', consent: true, urgency: 'normal' };
  const def = STAGE_TASK.novo;
  const segments = [...new Set(store.all('leads').map((x) => x.segment).filter(Boolean))];
  openModal({
    title: lead ? 'Editar lead' : 'Novo lead',
    wide: true,
    submitLabel: lead ? 'Salvar alterações' : 'Cadastrar lead',
    body: `<div class="grid2">
      ${field('Empresa *', `<input name="company" required value="${esc(l.company)}" autocomplete="organization">`)}
      ${field('Responsável na empresa', `<input name="contact_name" value="${esc(l.contact_name)}" autocomplete="name">`)}
      ${field('Telefone', `<input name="phone" type="tel" value="${esc(l.phone)}" placeholder="+55 51 ...">`)}
      ${field('WhatsApp', `<input name="whatsapp" type="tel" value="${esc(l.whatsapp)}" placeholder="+1 403 ...">`, { hint: 'Com código do país. Gera o link wa.me.' })}
      ${field('E-mail', `<input name="email" type="email" value="${esc(l.email)}" autocomplete="email">`)}
      ${field('Segmento', `<input name="segment" list="dl-seg" value="${esc(l.segment)}"><datalist id="dl-seg">${segments.map((s) => `<option value="${esc(s)}">`).join('')}</datalist>`)}
      ${field('País *', `<select name="country" required>${opts(COUNTRIES, l.country)}</select>`)}
      ${field('Cidade', `<input name="city" value="${esc(l.city)}">`)}
      ${field('Site atual', `<input name="website" type="url" inputmode="url" value="${esc(l.website)}" placeholder="www.exemplo.com.br">`, { hint: 'Usado na análise do E-mail de Apresentação.' })}
      <fieldset class="field full chips-field"><legend class="field-label">Serviços de interesse</legend>
        <div class="chip-checks">${SERVICE_CATEGORIES.map((c) => `<label class="chip-check"><input type="checkbox" name="svc" value="${esc(c)}" ${splitServices(l.service_interest).includes(c) ? 'checked' : ''}><span>${esc(c)}</span></label>`).join('')}</div>
        <span class="hint">Marque todos os que o cliente tem interesse.</span></fieldset>
      ${field('Origem do lead', `<select name="source">${opts(SOURCES, l.source)}</select>`)}
      ${field('Responsável pelo atendimento', `<select name="owner_id">${profileOpts(l.owner_id)}</select>`)}
      ${field('Urgência', `<select name="urgency">${opts(URGENCY, l.urgency || 'normal')}</select>`, { hint: 'Define o prazo da primeira tarefa.' })}
      <div class="field"><span class="field-label">Valor estimado da oportunidade</span>
        <div class="row-input"><input name="value_estimate" inputmode="decimal" value="${esc(l.value_estimate ?? '')}" placeholder="0">
        <select name="currency" class="w-cur">${opts(CURRENCIES, l.currency)}</select></div></div>
      ${field('Anotações', `<textarea name="notes" rows="3">${esc(l.notes)}</textarea>`, { full: true })}
      <label class="check full"><input type="checkbox" name="consent" ${l.consent ? 'checked' : ''}>
        <span><b>Origem dos dados confirmada (LGPD).</b> Marque se os contatos vieram do próprio cliente ou de fonte pública da empresa (site, Google, Instagram). É o registro de que a Femik pode guardar e usar estes dados para o contato comercial.</span></label>
    </div>
    ${lead ? '' : `<div class="ev-task">
      <h3 class="sub-title"><span>01 · Próxima tarefa obrigatória</span></h3>
      <div class="grid2">
        ${field('Tarefa *', `<input name="t_title" required value="${esc(def.title)}">`, { full: true })}
        ${field('Responsável *', `<select name="t_assignee" required>${assigneeSelect(def.assignee, def.assignee)}</select>`, { hint: 'O CRM sugere; você pode trocar.' })}
        ${field('Prazo *', `<input name="t_due" type="date" required value="${computeDue(def.due, { lead: l })}">`, { hint: `Regra: ${dueHint(def.due)}` })}
      </div></div>`}`,
    onOpen: (form) => {
      form.country.addEventListener('change', () => { form.currency.value = CURRENCY_BY_COUNTRY[form.country.value] || form.currency.value; });
      if (form.t_due) form.urgency.addEventListener('change', () => { form.t_due.value = computeDue(def.due, { lead: { urgency: form.urgency.value } }); });
    },
    onSubmit: async (form) => {
      const d = formData(form);
      const row = {
        company: d.company.trim(), contact_name: d.contact_name.trim(), phone: d.phone.trim(), whatsapp: d.whatsapp.trim(),
        email: d.email.trim(), segment: d.segment.trim(), country: d.country, city: d.city.trim(),
        service_interest: [...form.querySelectorAll('input[name=svc]:checked')].map((x) => x.value).join(', '),
        website: normalizeUrl(d.website),
        source: d.source, owner_id: d.owner_id, value_estimate: num(d.value_estimate), currency: d.currency,
        urgency: d.urgency, notes: d.notes, consent: !!form.consent.checked,
      };
      let saved;
      if (lead) saved = await store.update('leads', lead.id, row);
      else {
        // 01 Novo lead: o cadastro já cria a primeira tarefa obrigatória
        const now = new Date().toISOString();
        saved = await store.insert('leads', {
          ...row, stage: 'novo', status: 'lead', stage_changed_at: now, lost_reason: '', won_at: null, lost_at: null, last_contact_at: null,
          interest: false, closed_at: null, next_action: d.t_title.trim(), next_action_date: d.t_due,
        });
        await store.insert('tasks', {
          lead_id: saved.id, title: d.t_title.trim(), kind: def.kind, assignee: d.t_assignee, owner_id: ownerFor(d.t_assignee),
          due_date: d.t_due, due_time: '', done: false, done_at: null, notes: '', mandatory: true, stage: 'novo', event: 'cadastro',
          history: [{ at: now, by: store.user.id, action: 'created', to: d.t_assignee, due: d.t_due, note: 'Gatilho: lead cadastrado' }],
        });
        await store.insert('interactions', { lead_id: saved.id, type: 'nota', summary: `01 · Lead cadastrado\nPróxima tarefa: ${d.t_title.trim()}`, at: now, user_id: store.user.id });
        // Raio-X: o código de acesso nasce com o lead (se o banco já tiver as tabelas do Raio-X)
        if (raioxReady()) {
          try { await assignCode(saved, { log: false }); saved = store.get('leads', saved.id) || saved; }
          catch (err) { toast(`Lead cadastrado, mas o código do Raio-X não foi gerado: ${err.message}`, 'err'); }
        }
      }
      toast(lead ? 'Lead atualizado.' : 'Lead cadastrado.');
      onSaved && onSaved(saved);
    },
  });
}

// --- interação (histórico) --------------------------------------------------
export function interactionForm(leadId, { onSaved, type = 'whatsapp' } = {}) {
  const lead = store.get('leads', leadId);
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  openModal({
    title: `Registrar atendimento · ${lead.company}`,
    body: `<div class="grid2">
      ${field('Tipo', `<select name="type">${opts(INTERACTION_TYPES, type)}</select>`)}
      ${field('Quando', `<input name="at" type="datetime-local" value="${local}">`)}
      ${field('O que aconteceu *', `<textarea name="summary" rows="4" required placeholder="Resumo da conversa, combinados, objeções…"></textarea>`, { full: true })}
    </div>`,
    onSubmit: async (form) => {
      const d = formData(form);
      await store.logInteraction(leadId, d.type, d.summary.trim(), d.at ? new Date(d.at).toISOString() : null);
      toast('Atendimento registrado.');
      onSaved && onSaved();
    },
  });
}

// --- tarefa / reunião --------------------------------------------------------
// Data e hora aparecem no fuso deste aparelho. Ao mudar a data ou a hora, o fuso
// de quem editou passa a ser o de origem da reunião.
export function taskForm(task = null, { leadId, kind, onSaved } = {}) {
  const t = task || { kind: kind || 'tarefa', due_date: todayStr(), assignee: assigneeForProfile(store.user) || 'isabel', lead_id: leadId || '' };
  const w = task ? taskWhen(task) : { date: t.due_date, time: '', origin: '' };
  const leads = store.all('leads').slice().sort((a, b) => a.company.localeCompare(b.company));
  const calOn = store.calReady;
  const isMeet = t.kind === 'reuniao';
  openModal({
    title: task ? 'Editar tarefa' : (isMeet ? 'Agendar reunião' : 'Nova tarefa avulsa'),
    body: `${task?.mandatory ? '<p class="muted small">Tarefa obrigatória da etapa. Para trocar o responsável use Transferir; para concluir, registre o evento.</p>' : !task ? '<p class="muted small">Tarefa extra, fora do fluxo. As tarefas obrigatórias de cada etapa são criadas pelos eventos.</p>' : ''}
    <div class="grid2">
      ${field('Título *', `<input name="title" required value="${esc(t.title)}">`, { full: true })}
      ${field('Tipo', `<select name="kind">${opts(TASK_KINDS, t.kind)}</select>`)}
      ${field('Cliente / lead', `<select name="lead_id">${opts(leads.map((l) => ({ id: l.id, label: l.company })), t.lead_id, { empty: '— sem cliente —' })}</select>`)}
      ${field('Data *', `<input name="due_date" type="date" required value="${esc(w.date)}">`)}
      ${field('Hora', `<input name="due_time" type="time" value="${esc(w.time)}">`, { hint: `${w.origin ? `Origem: ${w.origin}. ` : ''}No seu fuso (${tzLabel(deviceTz())}). Sem hora = dia inteiro.` })}
      ${calOn ? field('Duração (min)', `<input name="duration_min" type="number" min="5" step="5" inputmode="numeric" value="${esc(t.duration_min || defaultDuration(t.stage))}">`, { hint: 'R3 = 30 · R4 = 60 · reuniões avulsas = 60' }) : ''}
      ${task?.mandatory ? '' : field('Responsável', `<select name="assignee">${assigneeSelect(t.assignee || assigneeForProfile(store.profile(t.owner_id)), '')}</select>`)}
      ${calOn && !store.demo ? `<label class="check full"><input type="checkbox" name="cal_sync" ${t.cal_sync || isMeet ? 'checked' : ''} ${isMeet ? 'disabled' : ''}><span>No calendário Femik Planning (Zoho)${isMeet ? ' — reuniões vão sempre' : ''}</span></label>` : ''}
      ${field('Notas', `<textarea name="notes" rows="2">${esc(t.notes)}</textarea>`, { full: true, hint: calOn && !store.demo ? 'As notas viram a descrição do evento no Zoho (e voltam se forem editadas lá).' : '' })}
    </div>`,
    onOpen: (form) => {
      const kindSel = form.kind;
      const cb = form.cal_sync;
      if (!cb) return;
      kindSel.addEventListener('change', () => {
        const meet = kindSel.value === 'reuniao';
        cb.disabled = meet;
        if (meet) cb.checked = true;
      });
    },
    onSubmit: async (form) => {
      const d = formData(form);
      const now = new Date().toISOString();
      const row = { title: d.title.trim(), kind: d.kind, lead_id: d.lead_id || null, notes: d.notes };
      // data/hora: só regrava (com o fuso deste aparelho) se mudou
      const time = d.due_time || '';
      if (!task || d.due_date !== w.date || time !== (w.time || '')) Object.assign(row, { due_date: d.due_date, due_time: time, tz: deviceTz() });
      if (calOn && d.duration_min) row.duration_min = Math.max(5, Number(d.duration_min) || 60);
      if (calOn && !store.demo && form.cal_sync) row.cal_sync = d.kind === 'reuniao' || !!form.cal_sync.checked;
      if (d.assignee) Object.assign(row, { assignee: d.assignee, owner_id: ownerFor(d.assignee) });
      let saved;
      if (task) {
        const changes = [];
        if (row.due_date && (task.due_date !== row.due_date || (task.due_time || '') !== row.due_time)) changes.push(`data/hora ${w.date}${w.time ? ' ' + w.time : ''} → ${row.due_date}${row.due_time ? ' ' + row.due_time : ''}`);
        if (d.assignee && task.assignee !== d.assignee) changes.push('responsável');
        if (task.title !== row.title) changes.push('título');
        if (changes.length) row.history = [...(task.history || []), { at: now, by: store.user.id, action: row.due_date && row.due_date !== task.due_date ? 'due_changed' : 'edited', from: task.assignee, to: row.assignee || task.assignee, due_from: task.due_date, due: row.due_date || task.due_date, note: `Editou: ${changes.join(', ')}` }];
        saved = await store.update('tasks', task.id, row);
        if (task.mandatory && task.lead_id) await store.update('leads', task.lead_id, { next_action: row.title, next_action_date: saved.due_date });
      } else {
        saved = await store.insert('tasks', { ...row, done: false, done_at: null, mandatory: false, stage: null, event: 'avulsa',
          history: [{ at: now, by: store.user.id, action: 'created', to: row.assignee, due: row.due_date }] });
      }
      toast(task ? 'Tarefa atualizada.' : (d.kind === 'reuniao' ? 'Reunião agendada.' : 'Tarefa criada.'));
      onSaved && onSaved(saved);
    },
  });
}

// --- ganho → cliente ativo (contrato) ---------------------------------------
export function contractForm(leadId, contract = null, { onSaved, onCancel, fromWin } = {}) {
  const lead = store.get('leads', leadId);
  const accepted = store.byLead('proposals', leadId).filter((p) => p.status === 'aceita').sort((a, b) => (b.updated_at || '').localeCompare(a.updated_at || ''))[0];
  const c = contract || {
    services: accepted ? (accepted.items || []).map((i) => i.description).join(', ') : (lead.service_interest || ''),
    value: accepted ? proposalTotal(accepted) : lead.value_estimate,
    currency: accepted ? accepted.currency : lead.currency, monthly_value: accepted ? (proposalMonthly(accepted) || null) : null,
    start_date: todayStr(), end_date: '', project_owner_id: store.user.id, project_status: 'planejamento',
  };
  let saved = false;
  openModal({
    title: `Contrato · ${lead.company}`,
    wide: true,
    submitLabel: 'Salvar contrato',
    body: `${fromWin ? '<p class="muted small">Negócio fechado. Registre os dados do contrato para o cliente entrar na gestão de clientes ativos.</p>' : ''}
    <div class="grid2">
      ${field('Serviços contratados *', `<input name="services" required value="${esc(c.services)}">`, { full: true })}
      <div class="field"><span class="field-label">Valor do projeto (pagamento único)</span>
        <div class="row-input"><input name="value" inputmode="decimal" value="${esc(c.value ?? '')}"><select name="currency" class="w-cur">${opts(CURRENCIES, c.currency)}</select></div></div>
      ${field('Valor mensal recorrente', `<input name="monthly_value" inputmode="decimal" value="${esc(c.monthly_value ?? '')}" placeholder="Ex.: manutenção, tráfego">`, { hint: 'Na mesma moeda. Deixe vazio se não houver.' })}
      ${field('Data de início', `<input name="start_date" type="date" value="${esc(c.start_date)}">`)}
      ${field('Data de término', `<input name="end_date" type="date" value="${esc(c.end_date)}">`)}
      ${field('Responsável pelo projeto', `<select name="project_owner_id">${profileOpts(c.project_owner_id)}</select>`)}
      ${field('Status do projeto', `<select name="project_status">${opts(PROJECT_STATUS, c.project_status)}</select>`)}
    </div>`,
    onSubmit: async (form) => {
      const d = formData(form);
      const row = {
        services: d.services.trim(), value: num(d.value), currency: d.currency, monthly_value: num(d.monthly_value),
        start_date: d.start_date || null, end_date: d.end_date || null, project_owner_id: d.project_owner_id, project_status: d.project_status,
      };
      if (contract) await store.update('contracts', contract.id, row);
      else {
        await store.insert('contracts', { ...row, lead_id: leadId });
        await store.logInteraction(leadId, 'nota', `Contrato registrado: ${row.services} — ${money(row.value, row.currency)}${row.monthly_value ? ` + ${money(row.monthly_value, row.currency)}/mês` : ''}.`);
      }
      saved = true;
      toast(contract ? 'Contrato atualizado.' : 'Cliente ativo cadastrado.');
      onSaved && onSaved();
    },
  });
  const root = $('#modal-root');
  root.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => { if (!saved) onCancel && onCancel(); }));
}

// Total de pagamento único (itens "único" e "hora") e total mensal recorrente.
export function proposalTotal(p) {
  return (p.items || []).filter((i) => i.unit !== 'mensal').reduce((s, i) => s + (Number(i.qty) || 0) * (Number(i.price) || 0), 0);
}
export function proposalMonthly(p) {
  return (p.items || []).filter((i) => i.unit === 'mensal').reduce((s, i) => s + (Number(i.qty) || 0) * (Number(i.price) || 0), 0);
}
export function proposalTotalText(p) {
  const m = proposalMonthly(p);
  return money(proposalTotal(p), p.currency) + (m ? ` + ${money(m, p.currency)}/mês` : '');
}

// --- serviço do catálogo ------------------------------------------------------
export function serviceForm(svc = null, { onSaved } = {}) {
  const s = svc || { category: 'Websites', unit: 'unico', active: true };
  openModal({
    title: svc ? 'Editar serviço' : 'Novo serviço',
    body: `<div class="grid2">
      ${field('Nome *', `<input name="name" required value="${esc(s.name)}">`, { full: true })}
      ${field('Categoria', `<select name="category">${opts(SERVICE_CATEGORIES, s.category)}</select>`)}
      ${field('Cobrança', `<select name="unit">${opts(UNITS, s.unit)}</select>`)}
      ${field('Preço BRL', `<input name="price_brl" inputmode="decimal" value="${esc(s.price_brl ?? '')}">`)}
      ${field('Preço CAD', `<input name="price_cad" inputmode="decimal" value="${esc(s.price_cad ?? '')}">`)}
      ${field('Preço EUR', `<input name="price_eur" inputmode="decimal" value="${esc(s.price_eur ?? '')}">`)}
      <label class="check"><input type="checkbox" name="active" ${s.active !== false ? 'checked' : ''}><span>Ativo no catálogo</span></label>
    </div>`,
    onSubmit: async (form) => {
      const d = formData(form);
      const row = { name: d.name.trim(), category: d.category, unit: d.unit, price_brl: num(d.price_brl), price_cad: num(d.price_cad), price_eur: num(d.price_eur), active: !!form.active.checked };
      if (svc) await store.update('services', svc.id, row); else await store.insert('services', row);
      toast('Serviço salvo.');
      onSaved && onSaved();
    },
  });
}
