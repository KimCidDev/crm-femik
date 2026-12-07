// Leads e clientes: lista e ficha completa (resumo, histórico, tarefas,
// propostas, documentos, alterações).

import { store } from '../store.js';
import {
  STAGES, COUNTRIES, stageLabel, interactionLabel, proposalStatusLabel, projectStatusLabel, FILE_KINDS, fileKindLabel,
  TABLE_LABELS, FIELD_LABELS,
} from '../data.js';
import {
  esc, icon, opts, money, fmtDate, fmtDateTime, relDays, daysSince, todayStr, avatar, toast, confirmDialog,
  emptyState, waLink, onlyDigits, $, $$,
} from '../ui.js';
import { leadForm, interactionForm, taskForm, contractForm, proposalTotalText } from '../forms.js';
import { assigneeLabel, availableEvents } from '../flow-rules.js';
import { openMandatory, openEventDialog, transferDialog, historyDialog, stageTaskDialog, assigneeAvatars } from '../flow.js';
import { taskItem, bindTaskList } from './tasks.js';
import { newProposal } from './proposals.js';
import { codeCardHtml, bindCodeCard, tabRaioX, responsesOf, hasNewResponse } from './raiox-panel.js';

// Só gera link para http(s): um endereço "javascript:" gravado fora do formulário não vira código
const safeUrl = (u) => (/^https?:\/\//i.test(String(u || '').trim()) ? String(u).trim() : '');

const filters = { q: '', stage: '', country: '', owner: '', status: '' };

export function stageChip(stage, closed) {
  const s = STAGES.find((x) => x.id === stage) || {};
  return `<span class="stage stage-${stage} ph-${s.phase || ''}">${esc(s.n || '')} · ${esc(stageLabel(stage))}${closed ? ' · encerrado' : ''}</span>`;
}

// --- lista -----------------------------------------------------------------
export function renderList(el, { navigate, refresh }) {
  const today = todayStr();
  const q = filters.q.toLowerCase();
  const rows = store.all('leads').filter((l) =>
    (!q || [l.company, l.contact_name, l.email, l.city, l.segment, l.website].join(' ').toLowerCase().includes(q)) &&
    (!filters.stage || l.stage === filters.stage) && (!filters.country || l.country === filters.country) &&
    (!filters.owner || l.owner_id === filters.owner) && (!filters.status || l.status === filters.status))
    .sort((a, b) => (b.updated_at || '').localeCompare(a.updated_at || ''));

  el.innerHTML = `
    <header class="page-head">
      <div><h1>Leads e clientes</h1><p class="muted">${rows.length} de ${store.all('leads').length} cadastros</p></div>
      ${store.can('edit') ? `<button class="btn btn-primary" id="new-lead">${icon('plus')}<span>Novo lead</span></button>` : ''}
    </header>
    <div class="filters">
      <label class="search">${icon('search')}<input id="f-q" placeholder="Buscar nome, contato, cidade…" value="${esc(filters.q)}"></label>
      <select id="f-stage">${opts(STAGES, filters.stage, { empty: 'Todas as etapas' })}</select>
      <select id="f-country">${opts(COUNTRIES, filters.country, { empty: 'Todos os países' })}</select>
      <select id="f-owner">${opts(store.all('profiles').map((p) => ({ id: p.id, label: p.name })), filters.owner, { empty: 'Todos os responsáveis' })}</select>
      <select id="f-status">${opts([{ id: 'lead', label: 'Só leads' }, { id: 'cliente', label: 'Só clientes' }], filters.status, { empty: 'Leads e clientes' })}</select>
    </div>
    <div class="card table-card">
      ${rows.length ? `<table class="list">
        <thead><tr><th>Empresa</th><th>Etapa</th><th>País</th><th>Responsável</th><th>Último contato</th><th>Próxima tarefa</th><th class="num">Valor</th></tr></thead>
        <tbody>${rows.map((l) => {
          const must = openMandatory(l.id)[0];
          const late = must && must.due_date < today;
          return `<tr data-id="${l.id}" tabindex="0">
            <td data-l="Empresa"><strong>${esc(l.company)}</strong>${l.status === 'cliente' ? ' <span class="chip chip-ok">Cliente</span>' : ''}<div class="muted small">${esc(l.contact_name || l.segment || '')}</div></td>
            <td data-l="Etapa">${stageChip(l.stage, l.closed_at)}</td>
            <td data-l="País">${esc([l.city, l.country].filter(Boolean).join(', '))}</td>
            <td data-l="Responsável">${esc(store.profileName(l.owner_id))}</td>
            <td data-l="Último contato">${l.last_contact_at ? esc(relDays(l.last_contact_at)) : '<span class="muted">nunca</span>'}</td>
            <td data-l="Próxima tarefa" class="${late ? 'late-text' : ''}">${must ? `${esc(must.title)}<div class="small">${esc(assigneeLabel(must.assignee))} · ${fmtDate(must.due_date, false)}</div>` : l.closed_at ? '<span class="muted">encerrado</span>' : '<span class="late-text">sem tarefa</span>'}</td>
            <td data-l="Valor" class="num">${money(l.value_estimate, l.currency)}</td></tr>`;
        }).join('')}</tbody></table>` : emptyState('Nenhum lead encontrado com estes filtros.')}
    </div>`;

  const q$ = $('#f-q', el);
  q$.addEventListener('input', () => { filters.q = q$.value; const p = q$.selectionStart; refresh(); const n = $('#f-q', el); n.focus(); n.setSelectionRange(p, p); });
  for (const k of ['stage', 'country', 'owner', 'status']) $(`#f-${k}`, el).addEventListener('change', (e) => { filters[k] = e.target.value; refresh(); });
  $$('tbody tr', el).forEach((tr) => {
    tr.addEventListener('click', () => navigate(`#/lead/${tr.dataset.id}`));
    tr.addEventListener('keydown', (e) => { if (e.key === 'Enter') navigate(`#/lead/${tr.dataset.id}`); });
  });
  const nl = $('#new-lead', el);
  if (nl) nl.addEventListener('click', () => leadForm(null, { onSaved: (l) => navigate(`#/lead/${l.id}`) }));
}

// --- ficha -----------------------------------------------------------------
const TABS = [
  ['resumo', 'Resumo'], ['historico', 'Histórico'], ['tarefas', 'Tarefas'], ['propostas', 'Propostas'],
  ['raiox', 'Raio-X'], ['documentos', 'Documentos'], ['alteracoes', 'Alterações'],
];

export function renderDetail(el, { params, navigate, refresh }) {
  const lead = store.get('leads', params.id);
  if (!lead) { el.innerHTML = `<div class="card">${emptyState('Lead não encontrado.', '<a class="btn btn-ghost" href="#/leads">Voltar à lista</a>')}</div>`; return; }
  const tab = params.tab || 'resumo';
  const canEdit = store.can('edit');
  const counts = {
    historico: store.byLead('interactions', lead.id).length,
    tarefas: store.byLead('tasks', lead.id).filter((t) => !t.done).length,
    propostas: store.byLead('proposals', lead.id).length,
    raiox: responsesOf(lead.id).length,
    documentos: store.byLead('files', lead.id).length,
  };
  const wa = lead.whatsapp || lead.phone;
  const evs = availableEvents(lead, openMandatory(lead.id)[0]);
  const cur = STAGES.findIndex((s) => s.id === lead.stage);

  el.innerHTML = `
    <header class="detail-head">
      <a class="back" href="#/leads">${icon('back')}<span>Leads</span></a>
      <div class="detail-title">
        <h1>${esc(lead.company)}</h1>
        <div class="detail-sub">${stageChip(lead.stage, lead.closed_at)} ${lead.status === 'cliente' ? '<span class="chip chip-ok">Cliente</span>' : ''}
          <span class="muted">${esc([lead.contact_name, lead.city, lead.country].filter(Boolean).join(' · '))}</span></div>
      </div>
      <div class="quick">
        ${wa ? `<a class="qbtn wa" href="${esc(waLink(wa, lead.contact_name ? `Olá ${lead.contact_name}, ` : 'Olá, '))}" target="_blank" rel="noopener">${icon('whatsapp')}<span>WhatsApp</span></a>` : ''}
        ${lead.phone ? `<a class="qbtn" href="tel:+${esc(onlyDigits(lead.phone))}">${icon('phone')}<span>Ligar</span></a>` : ''}
        ${lead.email ? `<a class="qbtn" href="mailto:${esc(lead.email)}">${icon('mail')}<span>E-mail</span></a>` : ''}
        ${safeUrl(lead.website) ? `<a class="qbtn" href="${esc(safeUrl(lead.website))}" target="_blank" rel="noopener">${icon('compass')}<span>Site</span></a>` : ''}
        ${canEdit && evs.length ? `<button class="qbtn primary" id="event">${icon('check')}<span>Registrar evento</span></button>` : ''}
        ${canEdit ? `<button class="qbtn" id="log">${icon('history')}<span>Anotar atendimento</span></button>` : ''}
      </div>
    </header>
    <ol class="stepper" aria-label="Etapas do fluxo">
      ${STAGES.filter((s) => s.id !== 'perdido' && s.id !== 'limbo').map((s, i) => `<li class="${['perdido', 'limbo'].includes(lead.stage) ? '' : i < cur ? 'past' : i === cur ? 'now' : ''}" title="${esc(s.n)} · ${esc(s.label)}"><span>${esc(s.n)}</span></li>`).join('')}
      ${lead.stage === 'perdido' ? '<li class="now lost" title="14 · Perdido / sem retorno"><span>14</span></li>' : ''}
      ${lead.stage === 'limbo' ? '<li class="now limbo" title="Limbo: fora do funil ativo, com potencial"><span>L</span></li>' : ''}
    </ol>
    <nav class="tabs" role="tablist">
      ${TABS.map(([id, label]) => `<a role="tab" href="#/lead/${lead.id}/${id}" class="${tab === id ? 'on' : ''}" aria-selected="${tab === id}">${label}${counts[id] ? ` <span class="count">${counts[id]}</span>` : ''}${id === 'raiox' && hasNewResponse(lead.id) ? ' <span class="rx-new">novo</span>' : ''}</a>`).join('')}
    </nav>
    <div id="tab-body"></div>`;

  const body = $('#tab-body', el);
  ({ resumo: tabResumo, historico: tabHistorico, tarefas: tabTarefas, propostas: tabPropostas, documentos: tabDocumentos, alteracoes: tabAlteracoes, raiox: tabRaioX }[tab] || tabResumo)(body, lead, { navigate, refresh });

  const log = $('#log', el); if (log) log.addEventListener('click', () => interactionForm(lead.id, { onSaved: refresh }));
  const evb = $('#event', el); if (evb) evb.addEventListener('click', () => openEventDialog(lead.id, { onDone: refresh }));
}

function info(label, value) { return `<div class="info"><dt>${esc(label)}</dt><dd>${value || '<span class="muted">—</span>'}</dd></div>`; }

function tabResumo(body, lead, { navigate, refresh }) {
  const contract = store.byLead('contracts', lead.id)[0];
  const must = openMandatory(lead.id)[0];
  const since = daysSince(lead.last_contact_at);
  body.innerHTML = `
    <div class="cols">
      <section class="card">
        <div class="card-head"><h2 class="sec-title">Dados do cadastro</h2>
          ${store.can('edit') ? `<button class="btn btn-ghost btn-sm" id="edit">${icon('edit')}<span>Editar</span></button>` : ''}</div>
        <dl class="infos">
          ${info('Responsável na empresa', esc(lead.contact_name))}
          ${info('Telefone', lead.phone ? `<a href="tel:+${esc(onlyDigits(lead.phone))}">${esc(lead.phone)}</a>` : '')}
          ${info('WhatsApp', lead.whatsapp ? `<a href="${esc(waLink(lead.whatsapp))}" target="_blank" rel="noopener">${esc(lead.whatsapp)}</a>` : '')}
          ${info('E-mail', lead.email ? `<a href="mailto:${esc(lead.email)}">${esc(lead.email)}</a>` : '')}
          ${info('Site', safeUrl(lead.website) ? `<a href="${esc(safeUrl(lead.website))}" target="_blank" rel="noopener">${esc(lead.website.replace(/^https?:\/\//, '').replace(/\/$/, ''))}</a>` : '')}
          ${info('País e cidade', esc([lead.city, lead.country].filter(Boolean).join(', ')))}
          ${info('Segmento', esc(lead.segment))}
          ${info('Serviços de interesse', esc(lead.service_interest))}
          ${info('Origem do lead', esc(lead.source))}
          ${info('Responsável pelo atendimento', esc(store.profileName(lead.owner_id)))}
          ${info('Valor estimado', lead.value_estimate ? money(lead.value_estimate, lead.currency) : '')}
          ${info('Último contato', lead.last_contact_at ? `${fmtDate(lead.last_contact_at)} <span class="muted">(${esc(relDays(lead.last_contact_at))})</span>` : '')}
          ${info('Cadastrado em', fmtDate(lead.created_at))}
          ${lead.stage === 'perdido' ? info('Motivo da perda', esc(lead.lost_reason)) : ''}
          ${lead.stage === 'limbo' ? info('No Limbo desde', `${fmtDate(lead.stage_changed_at)} · ${esc(lead.lost_reason || '—')}`) : ''}
          ${info('Origem dos dados (LGPD)', lead.consent ? 'Confirmada' : '<span class="late-text">Não confirmada</span>')}
        </dl>
        ${lead.notes ? `<h3 class="sub-title">Anotações</h3><p class="notes">${esc(lead.notes)}</p>` : ''}
      </section>
      <div class="stack">
        <section class="card must-card">
          <h2 class="sec-title">${icon('tarefas')}<span>Próxima tarefa obrigatória</span></h2>
          ${must ? `<p class="next-big">${esc(must.title)}</p>
            <div class="must-meta">${assigneeAvatars(must)}<span><b>${esc(assigneeLabel(must.assignee))}</b> · ${fmtDate(must.due_date)}${must.due_time ? ` ${esc(must.due_time)}` : ''}
              <span class="${must.due_date < todayStr() ? 'late-text' : 'muted'}">(${esc(relDays(must.due_date))})</span></span></div>
            <div class="row-btns">
              ${store.can('edit') && must.stage === 'form_r3' && responsesOf(lead.id).length && availableEvents(lead, must).some((e) => e.id === 'form_recebido') ? '<button class="btn btn-primary btn-sm" id="m-form">Registrar: Formulário R3 recebido</button>' : ''}
              ${store.can('edit') ? '<button class="btn btn-primary btn-sm" id="m-event">Concluir: registrar evento</button>' : ''}
              ${store.can('edit') ? '<button class="btn btn-ghost btn-sm" id="m-transfer">Transferir</button>' : ''}
              <button class="btn btn-ghost btn-sm" id="m-history">Histórico</button>
            </div>`
          : lead.stage === 'limbo' ? `<p class="muted">No Limbo desde ${fmtDate(lead.stage_changed_at)}${lead.lost_reason ? ` · ${esc(lead.lost_reason)}` : ''}. Sem tarefa obrigatória até ser retomado.</p>
            ${lead.next_action_date ? `<p class="small">Revisitar em <b class="${lead.next_action_date <= todayStr() ? 'late-text' : ''}">${fmtDate(lead.next_action_date)}</b> <span class="muted">(${esc(relDays(lead.next_action_date))})</span></p>` : ''}
            ${store.can('edit') ? '<button class="btn btn-primary btn-sm" id="m-event">Retomar ou encerrar</button>' : ''}`
          : lead.closed_at ? `<p class="muted">Oportunidade encerrada em ${fmtDate(lead.closed_at)}. Não há próxima etapa ativa.</p>${lead.stage === 'perdido' && store.can('edit') ? '<button class="btn btn-ghost btn-sm" id="m-event">Reabrir</button>' : ''}`
          : `<p class="late-text">Esta etapa está sem tarefa obrigatória.</p>${store.can('edit') ? '<button class="btn btn-primary btn-sm" id="m-create">Criar a tarefa da etapa</button>' : ''}`}
          ${store.can('admin') ? '<div class="row-btns"><button class="link" id="m-fix">Corrigir etapa (administrador)</button></div>' : ''}
        </section>
        ${codeCardHtml(lead)}
        ${lead.status === 'cliente' || contract ? `<section class="card">
          <div class="card-head"><h2 class="sec-title">Contrato</h2>
            ${contract && store.can('project') ? `<button class="btn btn-ghost btn-sm" id="edit-contract">${icon('edit')}<span>Editar</span></button>` : ''}</div>
          ${contract ? `<dl class="infos one">
            ${info('Serviços contratados', esc(contract.services))}
            ${info('Valor', `${money(contract.value, contract.currency)}${contract.monthly_value ? ` + ${money(contract.monthly_value, contract.currency)}/mês` : ''}`)}
            ${info('Período', `${fmtDate(contract.start_date)} → ${contract.end_date ? fmtDate(contract.end_date) : 'sem término'}`)}
            ${info('Responsável pelo projeto', esc(store.profileName(contract.project_owner_id)))}
            ${info('Status do projeto', `<span class="chip">${esc(projectStatusLabel(contract.project_status))}</span>`)}
          </dl>` : `<p class="muted">Sem contrato registrado.</p>${store.can('edit') ? '<button class="btn btn-ghost btn-sm" id="add-contract">Registrar contrato</button>' : ''}`}
        </section>` : ''}
        ${store.can('admin') ? `<section class="card danger-zone">
          <h2 class="sec-title">Administração</h2>
          <p class="muted small">A anonimização apaga os dados pessoais (nome do contato, telefones, e-mail, anotações) e mantém só os números para os relatórios — use quando o titular pedir a exclusão (LGPD).</p>
          <div class="row-btns"><button class="btn btn-ghost btn-sm" id="anon">Anonimizar dados pessoais</button>
          <button class="btn btn-danger btn-sm" id="del">${icon('trash')}<span>Excluir lead</span></button></div>
        </section>` : ''}
      </div>
    </div>`;
  const ed = $('#edit', body); if (ed) ed.addEventListener('click', () => leadForm(lead, { onSaved: refresh }));
  bindCodeCard(body, lead, { refresh });
  const me = $('#m-event', body); if (me) me.addEventListener('click', () => openEventDialog(lead.id, { onDone: refresh }));
  const mfo = $('#m-form', body); if (mfo) mfo.addEventListener('click', () => openEventDialog(lead.id, { preset: 'form_recebido', onDone: refresh }));
  const mt = $('#m-transfer', body); if (mt) mt.addEventListener('click', () => transferDialog(must, { onDone: refresh }));
  const mh = $('#m-history', body); if (mh) mh.addEventListener('click', () => historyDialog(must));
  const mc = $('#m-create', body); if (mc) mc.addEventListener('click', () => stageTaskDialog(lead, { onDone: refresh }));
  const mf = $('#m-fix', body); if (mf) mf.addEventListener('click', () => stageTaskDialog(lead, { admin: true, onDone: refresh }));
  const ec = $('#edit-contract', body); if (ec) ec.addEventListener('click', () => contractForm(lead.id, contract, { onSaved: refresh }));
  const ac = $('#add-contract', body); if (ac) ac.addEventListener('click', () => contractForm(lead.id, null, { onSaved: refresh }));
  const an = $('#anon', body);
  if (an) an.addEventListener('click', async () => {
    if (!(await confirmDialog('Anonimizar dados pessoais', `Apagar os dados pessoais de ${lead.company}? Esta ação não pode ser desfeita.`, { label: 'Anonimizar' }))) return;
    await store.update('leads', lead.id, { contact_name: '', phone: '', whatsapp: '', email: '', notes: '[dados pessoais removidos a pedido do titular]', consent: false });
    for (const i of store.byLead('interactions', lead.id)) await store.update('interactions', i.id, { summary: '[removido]' });
    // Raio-X: respostas têm dados pessoais (contato e textos livres); fica só a avaliação
    for (const r of responsesOf(lead.id)) await store.update('form_responses', r.id, { answers: {}, skipped: [], company: '', evaluation: { anonymized: true } });
    toast('Dados pessoais anonimizados.'); refresh();
  });
  const del = $('#del', body);
  if (del) del.addEventListener('click', async () => {
    if (!(await confirmDialog('Excluir lead', `Excluir ${lead.company} com todo o histórico, tarefas, propostas e documentos?`, { label: 'Excluir definitivamente' }))) return;
    await store.remove('leads', lead.id); toast('Lead excluído.'); navigate('#/leads');
  });
}

function tabHistorico(body, lead, { refresh }) {
  const items = store.byLead('interactions', lead.id).sort((a, b) => (b.at || '').localeCompare(a.at || ''));
  body.innerHTML = `<section class="card">
    <div class="card-head"><h2 class="sec-title">Histórico de atendimento</h2>
      ${store.can('edit') ? `<button class="btn btn-primary btn-sm" id="add">${icon('plus')}<span>Registrar</span></button>` : ''}</div>
    ${items.length ? `<ol class="timeline">${items.map((i) => `<li class="tl tl-${i.type}">
      <div class="tl-dot"></div>
      <div class="tl-body"><div class="tl-head"><strong>${esc(interactionLabel(i.type))}</strong><span class="muted">${fmtDateTime(i.at)} · ${esc(store.profileName(i.user_id))}</span></div>
      <p>${esc(i.summary)}</p></div></li>`).join('')}</ol>` : emptyState('Nenhum atendimento registrado ainda.')}
  </section>`;
  const add = $('#add', body); if (add) add.addEventListener('click', () => interactionForm(lead.id, { onSaved: refresh }));
}

function tabTarefas(body, lead, { refresh }) {
  const tasks = store.byLead('tasks', lead.id).sort((a, b) => (a.done - b.done) || (a.done ? (b.done_at || '').localeCompare(a.done_at || '') : a.due_date.localeCompare(b.due_date)));
  body.innerHTML = `<section class="card">
    <div class="card-head"><h2 class="sec-title">Tarefas e reuniões</h2>
      ${store.can('task') ? `<button class="btn btn-ghost btn-sm" id="add">${icon('plus')}<span>Tarefa avulsa</span></button>` : ''}</div>
    ${tasks.length ? `<ul class="tasks" id="tl">${tasks.map((t) => taskItem(t, { showLead: false })).join('')}</ul>` : emptyState('Nenhuma tarefa para este cliente.')}
  </section>`;
  const add = $('#add', body); if (add) add.addEventListener('click', () => taskForm(null, { leadId: lead.id, onSaved: refresh }));
  const tl = $('#tl', body); if (tl) bindTaskList(tl, refresh);
}

function tabPropostas(body, lead, { navigate }) {
  const items = store.byLead('proposals', lead.id).sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
  body.innerHTML = `<section class="card">
    <div class="card-head"><h2 class="sec-title">Propostas e negociações</h2>
      ${store.can('edit') ? `<button class="btn btn-primary btn-sm" id="add">${icon('plus')}<span>Nova proposta</span></button>` : ''}</div>
    ${items.length ? `<ul class="plist">${items.map((p) => `<li><a href="#/proposta/${p.id}">
      <div><strong>${esc(p.number)} · ${esc(p.title || 'Proposta')}</strong>
      <div class="muted small">${p.sent_at ? `Enviada ${fmtDate(p.sent_at)}` : 'Não enviada'}${p.valid_until ? ` · válida até ${fmtDate(p.valid_until)}` : ''}</div></div>
      <div class="pl-right"><span class="pstatus ps-${p.status}">${esc(proposalStatusLabel(p.status))}</span><strong>${esc(proposalTotalText(p))}</strong></div>
    </a></li>`).join('')}</ul>` : emptyState('Nenhuma proposta para este cliente.')}
  </section>`;
  const add = $('#add', body);
  if (add) add.addEventListener('click', async () => { const p = await newProposal(lead.id); navigate(`#/proposta/${p.id}`); });
}

function tabDocumentos(body, lead, { refresh }) {
  const files = store.byLead('files', lead.id).sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
  const kb = (n) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
  body.innerHTML = `<section class="card">
    <div class="card-head"><h2 class="sec-title">Documentos e arquivos</h2></div>
    ${store.can('edit') ? `<form class="upload" id="up">
      <select name="kind" aria-label="Tipo">${opts(FILE_KINDS, 'contrato')}</select>
      <label class="btn btn-ghost btn-sm file-btn">${icon('upload')}<span>Escolher arquivo</span><input type="file" name="file" hidden></label>
      <span class="muted small" id="fname">PDF, imagens, documentos${store.demo ? ' · até 1,5 MB no modo demonstração' : ''}</span>
      <button class="btn btn-primary btn-sm" type="submit">Anexar</button>
    </form>` : ''}
    ${files.length ? `<ul class="files">${files.map((f) => `<li data-id="${f.id}">
      <span class="ficon">${icon('file')}</span>
      <div class="fmain"><strong>${esc(f.name)}</strong><div class="muted small">${esc(fileKindLabel(f.kind))} · ${kb(f.size || 0)} · ${fmtDate(f.created_at)} · ${esc(store.profileName(f.created_by))}</div></div>
      <button class="icon-btn" data-act="open" aria-label="Abrir">${icon('download')}</button>
      ${store.can('edit') ? `<button class="icon-btn" data-act="del" aria-label="Excluir">${icon('trash')}</button>` : ''}
    </li>`).join('')}</ul>` : emptyState('Nenhum documento anexado.')}
  </section>`;
  const up = $('#up', body);
  if (up) {
    up.file.addEventListener('change', () => { $('#fname', body).textContent = up.file.files[0]?.name || ''; });
    up.addEventListener('submit', async (e) => {
      e.preventDefault();
      const file = up.file.files[0];
      if (!file) { toast('Escolha um arquivo.', 'err'); return; }
      try { await store.uploadFile(file, lead.id, up.kind.value); toast('Documento anexado.'); refresh(); } catch (err) { toast(err.message, 'err'); }
    });
  }
  body.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const f = store.get('files', b.closest('li').dataset.id);
    try {
      if (b.dataset.act === 'open') {
        const url = await store.fileUrl(f);
        const a = document.createElement('a'); a.href = url; a.target = '_blank'; a.rel = 'noopener'; a.download = f.name;
        document.body.appendChild(a); a.click(); a.remove();
      } else if (await confirmDialog('Excluir documento', `Excluir ${f.name}?`, { label: 'Excluir' })) {
        await store.remove('files', f.id); toast('Documento excluído.'); refresh();
      }
    } catch (err) { toast(err.message, 'err'); }
  });
}

export function auditRow(a) {
  const who = store.profileName(a.user_id);
  const verb = a.action === 'insert' ? 'criou' : a.action === 'delete' ? 'excluiu' : 'alterou';
  const fields = (a.fields || []).filter((f) => !['updated_at', 'updated_by'].includes(f)).map((f) => FIELD_LABELS[f] || f);
  return `<li><span class="muted small">${fmtDateTime(a.at)}</span>
    <div><strong>${esc(who)}</strong> ${verb} ${esc((TABLE_LABELS[a.table_name] || a.table_name).toLowerCase())}
    ${a.record_label ? `<em>${esc(a.record_label)}</em>` : ''}${fields.length && a.action === 'update' ? ` <span class="muted">(${esc(fields.join(', '))})</span>` : ''}</div></li>`;
}

function tabAlteracoes(body, lead) {
  const ids = new Set([lead.id]);
  for (const t of ['interactions', 'tasks', 'proposals', 'contracts', 'files']) store.byLead(t, lead.id).forEach((r) => ids.add(r.id));
  const rows = store.all('audit_log').filter((a) => ids.has(a.record_id) || a.lead_id === lead.id).slice(0, 200);
  body.innerHTML = `<section class="card"><h2 class="sec-title">Registro de alterações</h2>
    <p class="muted small">Quem fez cada atualização neste cadastro.</p>
    ${rows.length ? `<ul class="audit">${rows.map(auditRow).join('')}</ul>` : emptyState('Nenhuma alteração registrada ainda.')}
  </section>`;
}
