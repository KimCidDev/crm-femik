// Regras do fluxo comercial Femik (documentos "Fluxo comercial Femik" e
// "CRM – Features adicionais", nov 2026). Sem dependências da interface:
// etapas, gatilhos (eventos), tarefas obrigatórias, responsáveis e prazos.
//
// Regra principal: toda etapa ativa tem uma tarefa obrigatória pendente.
// Registrar um gatilho conclui a tarefa atual e cria a próxima. O CRM sugere
// o responsável e o prazo; o usuário pode trocar o responsável, mas não pode
// pular a tarefa.

import { todayStr, addDays, addBusinessDays, localDate } from './ui.js';
import { OPEN_STAGES, LEGACY_STAGE } from './data.js';

// --- os cinco destinatários possíveis -------------------------------------------
export const ASSIGNEES = [
  { id: 'isabel', label: 'Isabel', codes: ['isabel'] },
  { id: 'kim', label: 'Kim', codes: ['kim'] },
  { id: 'felipe', label: 'Felipe', codes: ['felipe'] },
  { id: 'ikf', label: 'Isabel, Kim e Felipe', codes: ['isabel', 'kim', 'felipe'] },
  { id: 'kf', label: 'Kim e Felipe', codes: ['kim', 'felipe'] },
];
export const assigneeLabel = (id) => (ASSIGNEES.find((a) => a.id === id) || {}).label || '—';

const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
// Código da pessoa: parte do e-mail antes do @ (kim@femik.ca → kim) ou primeiro nome.
export function profileCode(p) {
  if (!p) return '';
  const fromEmail = norm((p.email || '').split('@')[0]);
  if (['isabel', 'kim', 'felipe'].includes(fromEmail)) return fromEmail;
  return norm((p.name || '').split(/\s+/)[0]);
}
export function membersOf(task, profiles) {
  if (task.assignee) {
    const a = ASSIGNEES.find((x) => x.id === task.assignee);
    if (a) return profiles.filter((p) => a.codes.includes(profileCode(p))).map((p) => p.id);
  }
  return task.owner_id ? [task.owner_id] : [];
}
export function assigneeForProfile(p) {
  const c = profileCode(p);
  return ASSIGNEES.find((a) => a.codes.length === 1 && a.codes[0] === c)?.id || '';
}

// --- prazos ----------------------------------------------------------------------
// bd = dias úteis · cd = dias corridos · urgency = conforme a urgência do lead
// pick = data escolhida no momento (reunião ou data de revisão) · won = a partir da aprovação
export function computeDue(rule, { lead, base } = {}) {
  const start = base || todayStr();
  if (!rule) return start;
  if (rule.bd !== undefined) return addBusinessDays(start, rule.bd);
  if (rule.cd !== undefined) return addDays(start, rule.cd);
  if (rule.urgency) {
    const u = lead?.urgency || 'normal';
    return u === 'alta' ? start : addBusinessDays(start, u === 'baixa' ? 3 : 1);
  }
  if (rule.pick) return addDays(start, rule.pick);
  if (rule.won) return addDays(localDate(lead?.won_at) || start, rule.won);
  return start;
}
export function dueHint(rule) {
  if (!rule) return '';
  if (rule.bd !== undefined) return `${rule.bd} dia${rule.bd === 1 ? '' : 's'} út${rule.bd === 1 ? 'il' : 'eis'}`;
  if (rule.cd !== undefined) return rule.cd === 0 ? 'no mesmo dia' : `${rule.cd} dias corridos`;
  if (rule.urgency) return 'conforme a urgência do lead';
  if (rule.won) return `${rule.won} dias corridos após a aprovação`;
  if (rule.pick) return 'data combinada';
  return '';
}

// --- tarefa obrigatória padrão de cada etapa -------------------------------------
// Usada ao cadastrar um lead, ao corrigir a etapa (admin) e para reparar dados antigos.
export const STAGE_TASK = {
  novo:         { title: 'Analisar site e preparar o E-mail de Apresentação Institucional', kind: 'tarefa', assignee: 'isabel', due: { urgency: true } },
  apresentacao: { title: 'Verificar resposta e enviar o E-mail de Follow-up Institucional, se não houver resposta', kind: 'followup', assignee: 'isabel', due: { bd: 2 } },
  followup:     { title: 'Verificar resposta ao follow-up; sem interesse, manter com data de revisão', kind: 'followup', assignee: 'isabel', due: { bd: 2 } },
  r3:           { title: 'Realizar a R3 (diagnóstico, 20–30 min) e registrar a reunião', kind: 'reuniao', assignee: 'ikf', due: { pick: 2 } },
  form_r3:      { title: 'Enviar o link e o código do formulário R3', kind: 'tarefa', assignee: 'isabel', due: { cd: 0 } },
  form_ok:      { title: 'Elaborar escopo, estimativa, solução técnica e cronograma', kind: 'tarefa', assignee: 'kf', due: { cd: 7 } },
  escopo:       { title: 'Elaborar escopo, estimativa, solução técnica e cronograma', kind: 'tarefa', assignee: 'kf', due: { cd: 7 } },
  r4:           { title: 'Apresentar a proposta na R4 e registrar a decisão', kind: 'reuniao', assignee: 'ikf', due: { pick: 2 } },
  negociacao:   { title: 'Revisar o escopo ou negociar condições e registrar a decisão', kind: 'tarefa', assignee: 'kf', due: { pick: 3 } },
  decisao:      { title: 'Retomar contato e obter posicionamento sobre a proposta', kind: 'followup', assignee: 'isabel', due: { cd: 4 } },
  ganho:        { title: 'Enviar contrato, confirmar pagamento e condições de início', kind: 'tarefa', assignee: 'isabel', due: { bd: 2 } },
  execucao:     { title: 'Kickoff e execução do projeto (passagem comercial e desenvolvimento)', kind: 'tarefa', assignee: 'kf', due: { won: 15 } },
  posvenda:     { title: 'Preparar e entregar o Dossiê Final: links, acessos, datas, renovações e suporte', kind: 'tarefa', assignee: 'felipe', due: { cd: 5 } },
  perdido:      { title: 'Registrar o motivo e encerrar a oportunidade', kind: 'tarefa', assignee: 'isabel', due: { cd: 0 } },
};

// --- gatilhos (eventos) -----------------------------------------------------------
// from: etapas onde o gatilho está disponível · to: etapa seguinte (null = continua)
// task: próxima tarefa obrigatória (null = não há próxima etapa ativa)
// fields: dados pedidos no momento · effects: efeitos extras · when: condição extra
// contact: conta como contato com o cliente (atualiza "último contato")
const lastEvent = (ctx) => ctx.openTask?.event || '';
export const EVENTS = [
  // 01 → 02
  { id: 'email1', label: 'E-mail de Apresentação Institucional enviado', from: ['novo'], to: 'apresentacao', contact: 'email',
    task: STAGE_TASK.apresentacao },
  // 02 → 03 (sem resposta)
  { id: 'followup_enviado', label: 'Sem resposta: E-mail de Follow-up Institucional enviado', from: ['apresentacao'], to: 'followup', contact: 'email',
    task: STAGE_TASK.followup, when: (c) => !c.lead.interest },
  // interesse confirmado (02 ou 03)
  { id: 'interesse', label: 'Cliente respondeu com interesse', from: ['apresentacao', 'followup'], to: null, contact: 'email', effects: ['interest'],
    task: { title: 'Propor data e agendar a reunião R3, ou enviar o briefing direto', kind: 'tarefa', assignee: 'isabel', due: { cd: 2 } },
    when: (c) => !c.lead.interest },
  // sem resposta após o follow-up: manter com data de revisão
  { id: 'revisao', label: 'Ainda sem resposta: manter no CRM com data de revisão', from: ['followup'], to: null,
    task: { title: 'Revisar o lead sem resposta e decidir: novo contato ou encerrar', kind: 'followup', assignee: 'isabel', due: { pick: 14 } },
    fields: ['dueLabel:Data de revisão'], when: (c) => !c.lead.interest },
  // 04 R3 por vídeo
  { id: 'r3_agendada', label: 'R3 agendada por vídeo', from: ['apresentacao', 'followup'], to: 'r3', effects: ['interest'],
    task: STAGE_TASK.r3, fields: ['meeting'] },
  // R3 sem reunião: briefing direto
  { id: 'briefing_direto', label: 'Cliente optou pelo briefing direto (sem reunião R3)', from: ['apresentacao', 'followup', 'r3'], to: 'form_r3', contact: 'email', effects: ['interest'],
    task: STAGE_TASK.form_r3 },
  { id: 'r3_realizada', label: 'R3 realizada', from: ['r3'], to: 'form_r3', contact: 'reuniao',
    task: { title: 'Enviar o link e o código do formulário R3 e registrar a reunião', kind: 'tarefa', assignee: 'isabel', due: { cd: 0 } } },
  // 05 aguardando formulário
  { id: 'form_enviado', label: 'Link e código do formulário R3 enviados ao cliente', from: ['form_r3'], to: null, contact: 'email',
    task: { title: 'Acompanhar o formulário R3: conferir respostas e cobrar pendências', kind: 'followup', assignee: 'isabel', due: { cd: 2 } },
    when: (c) => !['form_enviado', 'form_lembrete', 'form_recebido'].includes(lastEvent(c)) },
  { id: 'form_lembrete', label: 'Formulário pendente: lembrete enviado ao cliente', from: ['form_r3'], to: null, contact: 'email',
    task: { title: 'Cobrar o formulário R3 (lembrete)', kind: 'followup', assignee: 'isabel', due: { cd: 2 } },
    when: (c) => ['form_enviado', 'form_lembrete'].includes(lastEvent(c)) },
  { id: 'form_recebido', label: 'Formulário R3 recebido', from: ['form_r3'], to: null,
    task: { title: 'Conferir as respostas, cobrar pendências e validar o briefing', kind: 'tarefa', assignee: 'isabel', due: { cd: 0 } },
    when: (c) => ['form_enviado', 'form_lembrete'].includes(lastEvent(c)) },
  { id: 'briefing_validado', label: 'Formulário completo e briefing validado', from: ['form_r3'], to: 'form_ok',
    task: STAGE_TASK.form_ok, when: (c) => lastEvent(c) === 'form_recebido' },
  // 06 → 07 escopo
  { id: 'escopo_iniciado', label: 'Kim e Felipe iniciaram a preparação do escopo', from: ['form_ok'], to: 'escopo', keepTask: true },
  { id: 'escopo_concluido', label: 'Escopo concluído internamente', from: ['form_ok', 'escopo'], to: 'escopo',
    task: { title: 'Agendar a R4, confirmando vídeo, horário e fuso', kind: 'tarefa', assignee: 'isabel', due: { bd: 1 } },
    when: (c) => !['escopo_concluido', 'ajustes_revisados'].includes(lastEvent(c)) },
  // 08 R4
  { id: 'r4_agendada', label: 'R4 agendada (apresentação da proposta)', from: ['escopo'], to: 'r4',
    task: STAGE_TASK.r4, fields: ['meeting'], when: (c) => ['escopo_concluido', 'ajustes_revisados'].includes(lastEvent(c)) },
  // R4: três resultados
  { id: 'aprovou', label: 'Aprovou a proposta', from: ['r4', 'negociacao', 'decisao'], to: 'ganho', effects: ['won', 'proposal_accepted'], contact: 'reuniao',
    task: STAGE_TASK.ganho },
  { id: 'ajustes', label: 'Pediu ajustes na proposta', from: ['r4', 'decisao'], to: 'negociacao', contact: 'reuniao',
    task: { title: 'Revisar o escopo e revalidar a proposta', kind: 'tarefa', assignee: 'kf', due: { pick: 3 } }, fields: ['dueLabel:Prazo combinado'] },
  { id: 'avaliar', label: 'Vai avaliar (sem decisão final)', from: ['r4'], to: 'decisao', effects: ['proposal_negotiation'], contact: 'reuniao',
    task: STAGE_TASK.decisao },
  // 09 negociação
  { id: 'contraproposta', label: 'Contraproposta: negociar condições', from: ['negociacao'], to: null, contact: 'mensagem',
    task: { title: 'Negociar condições e registrar a decisão', kind: 'tarefa', assignee: 'isabel', due: { pick: 3 } }, fields: ['dueLabel:Prazo combinado'] },
  { id: 'ajustes_revisados', label: 'Escopo revisado: precisa de nova R4', from: ['negociacao'], to: 'escopo',
    task: { title: 'Agendar a nova R4, confirmando vídeo, horário e fuso', kind: 'tarefa', assignee: 'isabel', due: { bd: 1 } } },
  { id: 'revisada_enviada', label: 'Proposta revisada enviada (sem nova R4)', from: ['negociacao'], to: 'decisao', contact: 'email',
    task: STAGE_TASK.decisao },
  // 10 aguardando decisão
  { id: 'sem_decisao', label: 'Ainda sem decisão: novo follow-up', from: ['decisao'], to: null, contact: 'mensagem',
    task: { title: 'Novo follow-up: obter posicionamento sobre a proposta', kind: 'followup', assignee: 'isabel', due: { cd: 4 } } },
  // 11 → 12: execução só depois do contrato
  { id: 'contrato', label: 'Contrato assinado e condições de início confirmadas', from: ['ganho'], to: 'execucao', effects: ['contract'],
    task: STAGE_TASK.execucao, fields: ['contract'] },
  { id: 'reprogramar', label: 'Reprogramar a execução (atraso de contrato, pagamento ou materiais)', from: ['execucao'], to: null,
    task: { inherit: true, due: { pick: 7 } }, fields: ['reason_text', 'dueLabel:Nova data de entrega'] },
  { id: 'projeto_aceito', label: 'Projeto concluído e aceito pelo cliente', from: ['execucao'], to: 'posvenda', contact: 'reuniao',
    task: STAGE_TASK.posvenda },
  // 13 → encerramento
  { id: 'dossie_entregue', label: 'Dossiê Final entregue: encerrar a oportunidade', from: ['posvenda'], to: null, effects: ['close', 'project_done'], contact: 'email',
    task: null, when: (c) => !c.lead.closed_at },
  // Limbo → retomar (o "Mover para o Limbo" fica no fim, como 3.ª opção depois de Perdido)
  { id: 'retomar', label: 'Retomar: um novo contexto justifica novo contato ou proposta', from: ['limbo'], to: '$pick', effects: ['reopen'],
    task: { fromStage: true }, fields: ['reopen_stage'] },
  // 14 perdido (saída alternativa)
  { id: 'perdido', label: 'Perdido / sem retorno (recusa ou encerramento)', from: [...OPEN_STAGES, 'ganho', 'limbo'], to: 'perdido', effects: ['lost'],
    task: STAGE_TASK.perdido, fields: ['reason'] },
  { id: 'encerrar', label: 'Motivo registrado: encerrar a oportunidade', from: ['perdido'], to: null, effects: ['close'],
    task: null, when: (c) => !c.lead.closed_at },
  { id: 'reabrir', label: 'Reabrir: retomada definida', from: ['perdido'], to: '$pick', effects: ['reopen'],
    task: { fromStage: true }, fields: ['reopen_stage'] },
  // Limbo: a partir do primeiro contato. Sai do funil ativo sem ser cancelado; volta quando houver novo contexto.
  { id: 'limbo', label: 'Mover para o Limbo: tem potencial, mas sem resposta, interesse ou data', from: [...OPEN_STAGES.filter((s) => s !== 'novo'), 'perdido'], to: 'limbo', effects: ['limbo'],
    task: null, fields: ['limbo'] },
];

export function availableEvents(lead, openTask) {
  const ctx = { lead, openTask };
  return EVENTS.filter((e) => e.from.includes(lead.stage) && (!e.when || e.when(ctx)));
}
export const eventById = (id) => EVENTS.find((e) => e.id === id);
export const REOPEN_STAGES = ['novo', 'apresentacao', 'followup', 'r3', 'decisao'];
export const isLimbo = (lead) => lead?.stage === 'limbo';

// --- migração dos dados guardados no aparelho (versão 0.1 → 0.2) ------------------
export function migrateData(data) {
  if ((data.version || 1) >= 2) return false;
  const byId = Object.fromEntries(data.profiles.map((p) => [p.id, p]));
  for (const l of data.leads) {
    if (LEGACY_STAGE[l.stage]) l.stage = LEGACY_STAGE[l.stage];
    if (l.stage === 'ganho' && data.contracts.some((c) => c.lead_id === l.id)) l.stage = 'execucao';
    l.urgency = l.urgency || 'normal';
    l.interest = !!l.interest;
    l.closed_at = l.closed_at || null;
  }
  for (const t of data.tasks) {
    if (!t.assignee) t.assignee = assigneeForProfile(byId[t.owner_id]) || 'isabel';
    t.mandatory = !!t.mandatory;
    t.history = t.history || [{ at: t.created_at, by: t.created_by, action: 'created', to: t.assignee, due: t.due_date }];
  }
  // toda oportunidade ativa precisa de uma tarefa obrigatória pendente
  for (const l of data.leads) {
    if (l.closed_at) continue;
    const open = data.tasks.filter((t) => t.lead_id === l.id && !t.done);
    if (open.some((t) => t.mandatory)) continue;
    const def = STAGE_TASK[l.stage];
    if (!def) continue;
    // aproveita a primeira tarefa pendente, se existir; senão cria a da etapa
    const reuse = open.sort((a, b) => a.due_date.localeCompare(b.due_date))[0];
    if (reuse) { reuse.mandatory = true; reuse.stage = l.stage; continue; }
    const due = computeDue(def.due, { lead: l });
    const owner = data.profiles.find((p) => ASSIGNEES.find((a) => a.id === def.assignee).codes.includes(profileCode(p)));
    data.tasks.push({
      id: (crypto.randomUUID ? crypto.randomUUID() : `t-${Date.now()}-${Math.random()}`), lead_id: l.id, title: def.title, kind: def.kind,
      assignee: def.assignee, owner_id: owner?.id || null, due_date: due, due_time: '', done: false, done_at: null, notes: '',
      mandatory: true, stage: l.stage, event: 'migracao', created_at: new Date().toISOString(), created_by: null,
      history: [{ at: new Date().toISOString(), by: null, action: 'created', to: def.assignee, due, note: 'Criada na atualização do fluxo (v0.2)' }],
    });
    l.next_action = def.title; l.next_action_date = due;
  }
  data.version = 2;
  return true;
}
