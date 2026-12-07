// Idioma da interface (Configurações → Idioma). Padrão: português.
// O inglês é uma camada por cima da interface: quando ligado, os textos que aparecem na tela
// são trocados pela tradução (dicionário abaixo). Os dados digitados pela equipe (empresas,
// anotações, nomes) não são traduzidos. A escolha fica guardada só neste aparelho.

const KEY = 'femik-crm-lang';
const read = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
export const LANG = read() === 'en' ? 'en' : 'pt';
export const LOCALE = LANG === 'en' ? 'en-CA' : 'pt-BR';
export function setLang(lang) {
  try { localStorage.setItem(KEY, lang === 'en' ? 'en' : 'pt'); } catch { /* sem armazenamento */ }
  location.reload();
}
// Para textos montados no código (ex.: relDays em ui.js)
export const t = (pt, en) => (LANG === 'en' ? en : pt);

// --- dicionário: texto exato (sem espaços nas pontas) → inglês -------------------------------
const EN = {
  // casca do app
  'CRM Femik': 'Femik CRM', 'Carregando o CRM…': 'Loading the CRM…', 'A minha conta': 'My account', 'Agenda': 'Schedule',
  'Clientes ativos': 'Active clients', 'Configurações': 'Settings', 'Correrias': 'Team board', 'Definir nova senha': 'Set a new password',
  'Entrar': 'Sign in', 'Enviamos um link para redefinir a senha.': 'We sent you a link to reset your password.',
  'Equipe e serviços': 'Team & services', 'Erro ao abrir esta tela:': 'Could not open this screen:', 'Escreva o seu e-mail primeiro.': 'Type your email first.',
  'Esqueci a senha': 'Forgot password', 'Funil': 'Pipeline', 'Ir para o conteúdo': 'Skip to content', 'Leads': 'Leads', 'Limbo': 'Limbo', 'Mais': 'More',
  'Menu do usuário': 'User menu', 'Modo demonstração: escolha quem vai usar. Os dados ficam guardados só neste aparelho.': 'Demo mode: choose who is using it. Data is saved on this device only.',
  'Nova senha *': 'New password *', 'Não foi possível iniciar o CRM.': 'Could not start the CRM.', 'Painel': 'Dashboard', 'Programação': 'Team board',
  'Propostas': 'Proposals', 'Relatórios': 'Reports', 'Sair': 'Sign out', 'Senha definida.': 'Password set.', 'Trocar de usuário': 'Switch user',
  'E-mail': 'Email', 'Senha': 'Password', 'Modo demonstração': 'Demo mode', 'Modo demonstração · os dados ficam só neste aparelho': 'Demo mode · data stays on this device only',
  'Modo': 'Mode', 'Mudar para o modo': 'Switch to', 'claro': 'light', 'escuro': 'dark', 'Cancelar': 'Cancel', 'Fechar': 'Close', 'Salvar': 'Save', 'Confirmar': 'Confirm',
  'Excluir': 'Delete', 'Editar': 'Edit', 'Abrir': 'Open', 'Voltar': 'Back', 'Buscar': 'Search', 'Filtrar': 'Filter', 'Todos': 'All', 'Todas': 'All', 'Nenhum': 'None', 'Nenhuma': 'None',
  'Sim': 'Yes', 'Não': 'No', 'Hoje': 'Today', 'Ontem': 'Yesterday', 'Amanhã': 'Tomorrow', 'hoje': 'today', 'ontem': 'yesterday', 'amanhã': 'tomorrow',
  'Administrador': 'Administrator', 'Equipe': 'Team', 'Somente leitura': 'Read-only', 'Técnico': 'Technical', 'Analista': 'Analyst', 'Comercial': 'Sales',

  // etapas e listas (data.js)
  'Novo lead': 'New lead', 'Apresentação Institucional enviada': 'Intro email sent', 'Follow-up Institucional enviado': 'Follow-up email sent',
  'R3 agendada / diagnóstico': 'R3 booked / discovery', 'Aguardando formulário R3': 'Waiting for R3 form', 'Formulário completo': 'Form completed',
  'Escopo em preparação': 'Scope in preparation', 'R4 agendada': 'R4 booked', 'Proposta em negociação': 'Proposal in negotiation', 'Aguardando decisão': 'Awaiting decision',
  'Ganho / contrato pendente': 'Won / contract pending', 'Em execução': 'In progress', 'Fechamento e pós-venda': 'Closing & after-sales', 'Perdido / sem retorno': 'Lost / no reply',
  'Aceita': 'Accepted', 'Adiou / timing': 'Postponed / timing', 'Alta (hoje)': 'High (today)', 'Normal (1 dia útil)': 'Normal (1 business day)', 'Baixa (3 dias úteis)': 'Low (3 business days)',
  'Anotação': 'Note', 'Ligação': 'Call', 'Reunião': 'Meeting', 'Tarefa': 'Task', 'Outra mensagem': 'Other message', 'Outro': 'Other', 'Outro documento': 'Other document',
  'Brasil': 'Brazil', 'Canadá': 'Canada', 'Espanha': 'Spain', 'Estados Unidos': 'United States', 'Concluído': 'Completed', 'Contrato': 'Contract', 'Em andamento': 'In progress',
  'Em negociação': 'In negotiation', 'Enviada': 'Sent', 'Escolheu concorrente': 'Chose a competitor', 'Evento / presencial': 'Event / in person', 'Expirada': 'Expired',
  'Fora do perfil': 'Not a fit', 'Indicação': 'Referral', 'Lead': 'Lead', 'Cliente': 'Client', 'Mensal': 'Monthly', 'Pagamento único': 'One-time payment', 'Por hora': 'Hourly',
  'Pausado': 'Paused', 'Planejamento': 'Planning', 'Preço': 'Price', 'Proposta': 'Proposal', 'Prospecção ativa': 'Outbound prospecting', 'Raio-X': 'X-Ray', 'Rascunho': 'Draft',
  'Recusada': 'Declined', 'Serviço': 'Service', 'Site Femik': 'Femik website', 'Site': 'Website', 'Mudança de contexto do cliente': 'Change in the client’s situation',
  'Não quis marcar uma data': 'Did not want to set a date', 'Sem interesse no momento': 'Not interested right now', 'Sem orçamento agora': 'No budget right now', 'Sem resposta': 'No reply',
  'Analisar site e preparar o E-mail de Apresentação Institucional': 'Review the website and prepare the intro email',
  'Verificar resposta e enviar o E-mail de Follow-up Institucional, se não houver resposta': 'Check for a reply and send the follow-up email if there is none',
  'Retomar contato e obter posicionamento sobre a proposta': 'Reconnect and get an answer on the proposal',
  'Cadastra leads, registra eventos e conclui etapas, edita tarefas, propostas, contratos e documentos. Não exclui registros nem gere usuários.': 'Adds leads, logs events and completes stages, edits tasks, proposals, contracts and documents. Cannot delete records or manage users.',
  'Só o Kim. Acesso total: gere usuários, catálogo de serviços, exclui registros e corrige etapas.': 'Kim only. Full access: manages users and the service catalog, deletes records and corrects stages.',
  'Vê tudo, relatórios e exportações; edita só as próprias tarefas.': 'Sees everything, reports and exports; edits only their own tasks.',
  'Vê tudo; atualiza o status dos projetos e as próprias tarefas.': 'Sees everything; updates project status and their own tasks.',
  'Websites': 'Websites', 'Tráfego': 'Paid traffic', 'Automação': 'Automation', 'Análise de Dados': 'Data analysis',

  // fluxo (flow-rules.js)
  'Acompanhar o formulário R3: conferir respostas e cobrar pendências': 'Follow up on the R3 form: check answers and chase what is missing',
  'Agendar a R4, confirmando vídeo, horário e fuso': 'Book the R4, confirming video link, time and time zone', 'Agendar a nova R4, confirmando vídeo, horário e fuso': 'Book the new R4, confirming video link, time and time zone',
  'Ainda sem decisão: novo follow-up': 'Still no decision: new follow-up', 'Ainda sem resposta: manter no CRM com data de revisão': 'Still no reply: keep in the CRM with a review date',
  'Apresentar a proposta na R4 e registrar a decisão': 'Present the proposal at the R4 and log the decision', 'Aprovou a proposta': 'Approved the proposal',
  'Cliente optou pelo briefing direto (sem reunião R3)': 'Client chose the online brief (no R3 meeting)', 'Cliente respondeu com interesse': 'Client replied with interest',
  'Cobrar o formulário R3 (lembrete)': 'Chase the R3 form (reminder)', 'Conferir as respostas, cobrar pendências e validar o briefing': 'Check the answers, chase what is missing and validate the brief',
  'Contraproposta: negociar condições': 'Counteroffer: negotiate terms', 'Contrato assinado e condições de início confirmadas': 'Contract signed and start conditions confirmed',
  'Criada na atualização do fluxo (v0.2)': 'Created in the workflow update (v0.2)', 'Dossiê Final entregue: encerrar a oportunidade': 'Final handover delivered: close the opportunity',
  'E-mail de Apresentação Institucional enviado': 'Intro email sent', 'Elaborar escopo, estimativa, solução técnica e cronograma': 'Prepare scope, estimate, technical solution and timeline',
  'Enviar contrato, confirmar pagamento e condições de início': 'Send the contract, confirm payment and start conditions', 'Enviar o link e o código do formulário R3': 'Send the R3 form link and code',
  'Enviar o link e o código do formulário R3 e registrar a reunião': 'Send the R3 form link and code and log the meeting', 'Escopo concluído internamente': 'Scope completed internally',
  'Escopo revisado: precisa de nova R4': 'Scope revised: needs a new R4', 'Formulário R3 recebido': 'R3 form received', 'Formulário completo e briefing validado': 'Form complete and brief validated',
  'Formulário pendente: lembrete enviado ao cliente': 'Form pending: reminder sent to the client', 'Isabel, Kim e Felipe': 'Isabel, Kim and Felipe', 'Kim e Felipe': 'Kim and Felipe',
  'Kickoff e execução do projeto (passagem comercial e desenvolvimento)': 'Kickoff and project delivery (sales handover and development)',
  'Kim e Felipe iniciaram a preparação do escopo': 'Kim and Felipe started preparing the scope', 'Link e código do formulário R3 enviados ao cliente': 'R3 form link and code sent to the client',
  'Motivo registrado: encerrar a oportunidade': 'Reason logged: close the opportunity', 'Mover para o Limbo: tem potencial, mas sem resposta, interesse ou data': 'Move to Limbo: has potential, but no reply, interest or date',
  'Negociar condições e registrar a decisão': 'Negotiate terms and log the decision', 'Novo follow-up: obter posicionamento sobre a proposta': 'New follow-up: get an answer on the proposal',
  'Pediu ajustes na proposta': 'Asked for changes to the proposal', 'Perdido / sem retorno (recusa ou encerramento)': 'Lost / no reply (declined or closed)',
  'Preparar e entregar o Dossiê Final: links, acessos, datas, renovações e suporte': 'Prepare and deliver the final handover: links, access, dates, renewals and support',
  'Projeto concluído e aceito pelo cliente': 'Project completed and accepted by the client', 'Propor data e agendar a reunião R3, ou enviar o briefing direto': 'Propose a date and book the R3 meeting, or send the online brief',
  'Proposta revisada enviada (sem nova R4)': 'Revised proposal sent (no new R4)', 'R3 agendada por vídeo': 'R3 booked by video', 'R3 realizada': 'R3 done',
  'R4 agendada (apresentação da proposta)': 'R4 booked (proposal presentation)', 'Reabrir: retomada definida': 'Reopen: comeback agreed', 'Reabrir': 'Reopen',
  'Realizar a R3 (diagnóstico, 20–30 min) e registrar a reunião': 'Hold the R3 (discovery, 20–30 min) and log the meeting', 'Registrar o motivo e encerrar a oportunidade': 'Log the reason and close the opportunity',
  'Reprogramar a execução (atraso de contrato, pagamento ou materiais)': 'Reschedule delivery (delayed contract, payment or materials)',
  'Retomar: um novo contexto justifica novo contato ou proposta': 'Resume: a new situation justifies a new contact or proposal', 'Revisar o escopo e revalidar a proposta': 'Revise the scope and revalidate the proposal',
  'Revisar o escopo ou negociar condições e registrar a decisão': 'Revise the scope or negotiate terms and log the decision', 'Revisar o lead sem resposta e decidir: novo contato ou encerrar': 'Review the unresponsive lead and decide: new contact or close',
  'Sem resposta: E-mail de Follow-up Institucional enviado': 'No reply: follow-up email sent', 'Vai avaliar (sem decisão final)': 'Will think about it (no final decision)',
  'Verificar resposta ao follow-up; sem interesse, manter com data de revisão': 'Check for a reply to the follow-up; if not interested, keep with a review date',
  'conforme a urgência do lead': 'based on the lead’s urgency', 'data combinada': 'agreed date', 'dias corridos': 'calendar days', 'dias úteis': 'business days',
  'dias corridos após a aprovação': 'calendar days after approval', 'no mesmo dia': 'same day', 'Data de revisão': 'Review date', 'Nova data de entrega': 'New delivery date', 'Prazo combinado': 'Agreed deadline',
  'Limbo de leads': 'Lead limbo',

  // diálogos do fluxo (flow.js)
  'Concluída': 'Done', 'Confirmar evento': 'Confirm event', 'Contrato (obrigatório para iniciar a execução)': 'Contract (required to start delivery)', 'Corrigir etapa': 'Correct stage',
  'Corrigir etapa (administrador)': 'Correct stage (admin)', 'Criada por': 'Created by', 'Criar tarefa': 'Create task', 'Defina o prazo da próxima tarefa.': 'Set the due date for the next task.',
  'Depois deste registro não há próxima etapa ativa: a oportunidade fica encerrada.': 'After this there is no next active stage: the opportunity will be closed.',
  'Dossiê: credenciais e senhas vão por meio seguro, nunca anexadas em e-mail ou PDF.': 'Handover: credentials and passwords go through a secure channel, never attached to an email or PDF.',
  'Escolha o que aconteceu.': 'Choose what happened.', 'Escolha o responsável pela próxima tarefa.': 'Choose who owns the next task.', 'Escolha por que o lead vai para o Limbo.': 'Choose why the lead is going to Limbo.',
  'Este evento não está disponível na etapa atual.': 'This event is not available at the current stage.', 'Etapa atual': 'Current stage', 'Etapa corrigida.': 'Stage corrected.',
  'Evento inválido.': 'Invalid event.', 'Evento registrado. Oportunidade encerrada.': 'Event logged. Opportunity closed.', 'Evento registrado. Próxima tarefa criada.': 'Event logged. Next task created.',
  'Ex.: pagamento da entrada atrasou': 'E.g. the deposit payment was late', 'Lead movido para o Limbo.': 'Lead moved to Limbo.', 'Motivo da reprogramação *': 'Reason for rescheduling *',
  'Nada mudou.': 'Nothing changed.', 'Não há eventos disponíveis: a oportunidade está encerrada.': 'No events available: the opportunity is closed.', 'O que aconteceu? (gatilho)': 'What happened? (trigger)',
  'Opcional: entra no histórico de atendimento': 'Optional: goes into the contact history', 'Oportunidade encerrada.': 'Opportunity closed.', 'Próxima tarefa obrigatória': 'Next required task',
  'Registro / observações': 'Notes', 'Responsável atual': 'Current owner', 'Retomar em qual etapa? *': 'Resume at which stage? *', 'Revisitar o lead do Limbo': 'Revisit the Limbo lead',
  'Substituída': 'Replaced', 'Tarefa criada.': 'Task created.', 'Tarefa da etapa criada manualmente': 'Stage task created manually', 'Tarefa pendente:': 'Pending task:', 'Tarefa transferida.': 'Task transferred.',
  'Transferir': 'Transfer', 'Transferir tarefa': 'Transfer task', 'Valor (pagamento único)': 'Amount (one-time)', 'não é cancelado': 'is not cancelled', 'Responsável': 'Owner', 'Prazo': 'Due date',
  'Responsável *': 'Owner *', 'Prazo *': 'Due date *', 'Motivo *': 'Reason *', 'Motivo da perda *': 'Reason for losing *', 'Por que vai para o Limbo? *': 'Why is it going to Limbo? *',
  'Revisitar em': 'Revisit on', 'Opcional: uma data para dar outra olhada.': 'Optional: a date to take another look.', 'Escolha o motivo': 'Choose a reason', 'Detalhes': 'Details',
  'Serviços contratados *': 'Services hired *', 'Valor mensal recorrente': 'Monthly recurring amount', 'Data de início *': 'Start date *', 'Duração (min)': 'Duration (min)', 'Hora': 'Time',
  'Data': 'Date', 'Data *': 'Date *',

  // formulários (forms.js)
  '01 · Próxima tarefa obrigatória': '01 · Next required task', 'As notas viram a descrição do evento no Zoho (e voltam se forem editadas lá).': 'Notes become the Zoho event description (and come back if edited there).',
  'Cadastrar lead': 'Add lead', 'Novo lead ': 'New lead', 'Categoria': 'Category', 'Cliente / lead': 'Client / lead', 'Cobrança': 'Billing', 'Data de início': 'Start date', 'Data de término': 'End date',
  'Editar lead': 'Edit lead', 'Ex.: manutenção, tráfego': 'E.g. maintenance, paid traffic',
  'Marque se os contatos vieram do próprio cliente ou de fonte pública da empresa (site, Google, Instagram). É o registro de que a Femik pode guardar e usar estes dados para o contato comercial.': 'Tick if the contact details came from the client or a public company source (website, Google, Instagram). It records that Femik may store and use this data for sales contact.',
  'Marque todos os que o cliente tem interesse.': 'Tick every service the client is interested in.', 'Na mesma moeda. Deixe vazio se não houver.': 'Same currency. Leave empty if none.',
  'Negócio fechado. Registre os dados do contrato para o cliente entrar na gestão de clientes ativos.': 'Deal closed. Enter the contract details so the client moves into active clients.',
  'No calendário Femik Planning (Zoho)': 'In the Femik Planning calendar (Zoho)', 'Nome *': 'Name *', 'Notas': 'Notes', 'O que aconteceu *': 'What happened *',
  'Origem dos dados confirmada (LGPD).': 'Data source confirmed (privacy law).', 'Preço BRL': 'Price BRL', 'Preço CAD': 'Price CAD', 'Preço EUR': 'Price EUR', 'Quando': 'When',
  'R3 = 30 · R4 = 60 · reuniões avulsas = 60': 'R3 = 30 · R4 = 60 · other meetings = 60', 'Responsável pelo projeto': 'Project owner', 'Resumo da conversa, combinados, objeções…': 'Summary of the conversation, agreements, objections…',
  'Salvar alterações': 'Save changes', 'Serviços de interesse': 'Services of interest', 'Status do projeto': 'Project status',
  'Tarefa extra, fora do fluxo. As tarefas obrigatórias de cada etapa são criadas pelos eventos.': 'Extra task, outside the workflow. Required tasks for each stage are created by events.',
  'Tarefa obrigatória da etapa. Para trocar o responsável use Transferir; para concluir, registre o evento.': 'Required stage task. To change the owner use Transfer; to complete it, log the event.',
  'Tipo': 'Type', 'Título *': 'Title *', 'Valor estimado da oportunidade': 'Estimated opportunity value', 'Empresa *': 'Company *', 'Empresa': 'Company', 'Responsável na empresa': 'Contact person',
  'Telefone': 'Phone', 'WhatsApp': 'WhatsApp', 'País': 'Country', 'Cidade': 'City', 'Segmento': 'Industry', 'Origem do lead': 'Lead source', 'Responsável pelo atendimento': 'Account owner',
  'Valor estimado': 'Estimated value', 'Moeda': 'Currency', 'Urgência': 'Urgency', 'Anotações': 'Notes', 'O CRM sugere; você pode trocar.': 'The CRM suggests one; you can change it.',
  'Salvar contrato': 'Save contract', 'Anotar atendimento': 'Log contact', 'Nova tarefa avulsa': 'New ad-hoc task', 'Tarefa avulsa': 'Ad-hoc task', 'Editar tarefa': 'Edit task',
  'Sem hora = dia inteiro.': 'No time = all day.',

  // (varredura das telas em inglês)
  'Mudar para o modo claro': 'Switch to light mode', 'Mudar para o modo escuro': 'Switch to dark mode', 'no período': 'in this period', 'aprovadas no período': 'approved in this period',
  'contratos fechados no período': 'contracts closed in this period', 'Atrasada (obrigatória):': 'Overdue (required):', 'Realizar a R3 (diagnóstico) e registrar a reunião': 'Hold the R3 (discovery) and log the meeting',
  'As 14 etapas do fluxo Femik. Arraste um card para a etapa seguinte (no celular, toque e segure): o CRM pede o evento e a próxima tarefa. Só são aceitas etapas que o fluxo permite.': 'The 14 stages of the Femik workflow. Drag a card to the next stage (on a phone, tap and hold): the CRM asks for the event and the next task. Only moves the workflow allows are accepted.',
  'Só leads': 'Leads only', 'Só clientes': 'Clients only', 'Todos os status': 'All statuses', 'Todos os status de projeto': 'All project statuses', 'Em aberto': 'Open',
  'O Limbo está vazio. Para mandar um lead para cá, use Registrar evento → "Mover para o Limbo" (disponível a partir do primeiro contato).': 'Limbo is empty. To send a lead here, use Log event → “Move to Limbo” (available from the first contact).',
  'Ganhos, perdidos, conversão e atendimentos contam só o período escolhido.': 'Won, lost, conversion and contacts count only the chosen period.', 'você': 'you',
  'Manutenção de site': 'Website maintenance', 'Site institucional (5–8 páginas)': 'Business website (5–8 pages)', 'Tráfego — 1 plataforma (sem verba)': 'Paid traffic — 1 platform (ad spend not included)',
  'Tráfego — configuração inicial': 'Paid traffic — initial setup', 'Tráfego — Google + Meta (sem verba)': 'Paid traffic — Google + Meta (ad spend not included)', 'Automação simples (1 fluxo)': 'Simple automation (1 flow)',
  'Pacote de automação (3–5 fluxos / bot WhatsApp)': 'Automation package (3–5 flows / WhatsApp bot)', 'Suporte de automação': 'Automation support', 'Dashboard completo (várias fontes)': 'Full dashboard (multiple sources)',
  'Relatório / manutenção de dados': 'Data reporting / maintenance', 'Landing page / one-page': 'Landing page / one-page', 'Loja online': 'Online store', 'Dashboard simples (1 fonte)': 'Simple dashboard (1 source)', 'Hora avulsa': 'Hourly rate',
  'No computador, use o ícone de instalar': 'On a computer, use the install icon', 'na barra de endereço do Chrome ou do Edge. Também dá para usar normalmente pelo navegador.': 'in the Chrome or Edge address bar. You can also just use it in the browser.',
  'Nenhuma alteração registrada.': 'No changes logged.', 'Nenhuma alteração registrada ainda.': 'No changes logged yet.', 'Nenhuma proposta para este cliente.': 'No proposals for this client.',
  'Ainda não há resposta do Raio-X para este lead. Código atual:': 'No X-Ray answer for this lead yet. Current code:',
  'As respostas chegam aqui sozinhas. Só se o CRM estiver fora do ar no momento do envio, o e-mail chega': 'Answers arrive here automatically. Only if the CRM was down when the form was sent does the email arrive',
  'completo': 'in full', ': aí copie o campo': ': then copy the field', 'Dados brutos (JSON — para importar no CRM)': 'Raw data (JSON — to import into the CRM)',
  'inteiro e cole aqui. O CRM confere o código, recalcula a avaliação e só preenche campos vazios do lead.': 'in full and paste it here. The CRM checks the code, recalculates the scoring and only fills empty lead fields.',
  'Com código do país. Gera o link wa.me.': 'With country code. Creates the wa.me link.', 'País *': 'Country *', 'Usado na análise do E-mail de Apresentação.': 'Used when reviewing for the intro email.',
  'Define o prazo da primeira tarefa.': 'Sets the due date of the first task.', 'www.exemplo.com.br': 'www.example.com', 'Novo responsável *': 'New owner *', 'Motivo / observação': 'Reason / note', '— sem cliente —': '— no client —',
  'Ativo no catálogo': 'Active in the catalog', 'Cidade *': 'City *', 'Segmento *': 'Industry *', 'Origem *': 'Source *', 'Urgência *': 'Urgency *', 'Nome': 'Name', 'Novo serviço': 'New service',
  'Salvar serviço': 'Save service', 'Salvar membro': 'Save member', 'Convidar': 'Invite', 'Fechado (ganho)': 'Closed (won)', 'Loja de produtos ecológicos': 'Eco products store', 'Academia de artes marciais': 'Martial arts gym',
  'Serviços de limpeza': 'Cleaning services', 'Imobiliária': 'Real estate agency', 'Pub / restaurante': 'Pub / restaurant', 'Restaurante': 'Restaurant', 'Bar': 'Bar', 'Hotel': 'Hotel',

  'Sem contato:': 'No contact:', 'Nunca contatado:': 'Never contacted:', 'Regra:': 'Rule:', 'Gatilho:': 'Trigger:', 'Motivo:': 'Reason:', 'Próxima tarefa:': 'Next task:',
  'Copie a mensagem "Correrias da Semana" do grupo e cole aqui. Cada linha "Nome - tarefa" vira um card de quem foi citado; o que está ~tachado~ entra em "Feito". O que já existe não é duplicado.': 'Copy the “Correrias da Semana” message from the group and paste it here. Each “Name - task” line becomes a card for that person; ~struck-through~ lines go to “Done”. Existing tasks are not duplicated.',

  'Data da reunião *': 'Meeting date *', 'Confirme vídeo, horário e fuso com o cliente.': 'Confirm video link, time and time zone with the client.', 'Horário': 'Time',
  'Motivo do encerramento *': 'Reason for closing *', 'O que pesou na decisão?': 'What drove the decision?', 'Marcar enviada': 'Mark as sent', 'Português': 'Portuguese', 'Español': 'Spanish',
  'Data de envio': 'Date sent', 'Condições / observações (aparecem no PDF)': 'Terms / notes (shown on the PDF)', 'Agendar reunião': 'Schedule meeting', 'Administrador: só o Kim.': 'Administrator: Kim only.',
  'Este lead não tem WhatsApp nem telefone. O link abre o WhatsApp para você escolher o contato.': 'This lead has no WhatsApp or phone number. The link opens WhatsApp so you can pick the contact.',
  'Limbo: fora do funil ativo, com potencial': 'Limbo: out of the active pipeline, with potential',
  'Interesse internacional — considerar site multilíngue': 'International interest — consider a multilingual website', 'Prazo urgente com escopo grande': 'Urgent deadline with a large scope',
  'Quer loja/pagamento online, mas o investimento declarado é baixo — apresentar opção enxuta ou em fases': 'Wants an online store/payments but declared a low budget — offer a lean or phased option',
  'Diz estar satisfeito com o site, mas pede redesign — investigar o motivo real': 'Says they’re happy with the website but asks for a redesign — find out the real reason',
  'Quer ajuda com missão/slogan — oportunidade de branding': 'Wants help with mission/slogan — branding opportunity', 'Quer que a Femik proponha a paleta de cores': 'Wants Femik to propose the color palette',
  'Tráfego — configuração (único)': 'Paid traffic — setup (one-time)', 'Tráfego — 1 plataforma (mensal, sem verba)': 'Paid traffic — 1 platform (monthly, ad spend not included)',
  'Tráfego — Google + Meta (mensal, sem verba)': 'Paid traffic — Google + Meta (monthly, ad spend not included)', 'Manutenção de site (mensal)': 'Website maintenance (monthly)',
  'Pacote de automação (3–5 fluxos / bot WhatsApp com regras)': 'Automation package (3–5 flows / rule-based WhatsApp bot)', 'Suporte de automação (mensal)': 'Automation support (monthly)',
  'Relatório / manutenção de dados (mensal)': 'Data reporting / maintenance (monthly)', 'Mostrar': 'Show', 'Proposta —': 'Proposal —',

  'agora': 'now', 'Perdidas': 'Lost', 'ganhas ÷ (ganhas + perdidas)': 'won ÷ (won + lost)', 'leads em aberto, por moeda': 'open leads, by currency', 'Concluir: registrar o evento': 'Complete: log the event',
  'Modo claro': 'Light mode', 'Modo escuro': 'Dark mode', 'Bar e restaurante': 'Bar & restaurant', 'nunca': 'never', 'Toda a equipe': 'Whole team', 'Clientes': 'Clients', 'Carteira': 'Accounts',
  'Atendimentos': 'Contacts', 'Contratos': 'Contracts', 'Perdidos': 'Lost', 'Ganhos': 'Won', 'Conversão': 'Conversion',

  // instalação (install.js)
  'Abrir no Chrome': 'Open in Chrome', 'Abriu pelo WhatsApp?': 'Opened from WhatsApp?', 'Adicionar': 'Add', 'Adicionar à tela inicial': 'Add to Home Screen', 'CRM instalado.': 'CRM installed.',
  'Coloque o CRM na tela inicial do iPhone para abrir como um app:': 'Put the CRM on your iPhone home screen to open it like an app:', 'Coloque o CRM na tela inicial para abrir como um app:': 'Put the CRM on your home screen to open it like an app:',
  'Copiar o link': 'Copy link', 'Copie o link:': 'Copy the link:', 'Dentro do WhatsApp não dá para instalar.': 'You can’t install it from inside WhatsApp.',
  'Dentro do WhatsApp ou de outro navegador o iPhone não deixa instalar.': 'Inside WhatsApp or another browser, the iPhone won’t let you install it.', 'Instalar app': 'Install app', 'Instalar o app': 'Install the app',
  'Instale o CRM como app: abre em tela cheia, com ícone próprio, sem a barra do navegador.': 'Install the CRM as an app: full screen, its own icon, no browser bar.', 'Instale o CRM no celular': 'Install the CRM on your phone',
  'Link copiado. Cole no Safari ou no Chrome.': 'Link copied. Paste it into Safari or Chrome.', 'O CRM já está instalado neste aparelho. 🎉': 'The CRM is already installed on this device. 🎉', 'Partilhar': 'Share',
  'Primeiro, abra este link no Chrome.': 'First, open this link in Chrome.', 'Primeiro, abra este link no Safari.': 'First, open this link in Safari.',

  // armazenamento / erros (store.js)
  'A sua conta ainda não tem perfil no CRM. Peça ao administrador para ativá-la.': 'Your account has no CRM profile yet. Ask the administrator to activate it.',
  'A sua conta está desativada. Fale com o administrador.': 'Your account is disabled. Talk to the administrator.', 'Algo deu errado.': 'Something went wrong.', 'Arquivo de backup inválido.': 'Invalid backup file.',
  'E-mail ou senha incorretos.': 'Wrong email or password.', 'Registro não encontrado.': 'Record not found.',
  'Sem ligação com o servidor. Verifique a internet e tente de novo — nada foi perdido do que está na tela.': 'No connection to the server. Check your internet and try again — nothing on screen was lost.',
  'Você não tem permissão para esta alteração.': 'You don’t have permission for this change.',

  // calendário
  'Abrir lead': 'Open lead', '(sem título)': '(untitled)', 'Carregando o calendário…': 'Loading the calendar…', 'Descrição': 'Description', 'Dia todo': 'All day', 'Evento do Zoho Calendar': 'Zoho Calendar event',
  'Evento externo: criado direto no Femik Planning, sem ligação a um lead do CRM.': 'External event: created directly in Femik Planning, not linked to a CRM lead.', 'Eventos externos do Zoho': 'External Zoho events',
  'Externo (Zoho)': 'External (Zoho)', 'Falha ao carregar': 'Failed to load', 'Horário de origem:': 'Original time:', 'Lista': 'List', 'Mostrar também as tarefas fora do calendário': 'Also show tasks not on the calendar',
  'Nada marcado neste período.': 'Nothing scheduled in this period.', 'Organizador': 'Organizer', 'Reagendada.': 'Rescheduled.', 'Removida do calendário': 'Removed from the calendar', 'Reunião avulsa': 'One-off meeting',
  'Semana': 'Week', 'Mês': 'Month', 'Dia': 'Day', 'Só as minhas': 'Only mine', 'Zoho Calendar': 'Zoho Calendar', 'Calendário': 'Calendar',

  // clientes
  'Período': 'Period', 'Serviços contratados': 'Services hired', 'Status do projeto atualizado.': 'Project status updated.', 'Valor': 'Amount',
  'Ainda não há clientes ativos. Quando um lead chega a "Fechado (ganho)", ele vira cliente aqui.': 'No active clients yet. When a lead reaches “Closed (won)”, it becomes a client here.',
  'Contratos, serviços e status dos projetos.': 'Contracts, services and project status.',

  // painel
  'As minhas próximas tarefas': 'My next tasks', 'Atrasada': 'Overdue', 'Este ano': 'This year', 'Este mês': 'This month', 'Este trimestre': 'This quarter', 'Funil agora': 'Pipeline now',
  'Leads ativos por país': 'Active leads by country', 'Olá,': 'Hi,', 'Painel comercial da Femik': 'Femik sales dashboard', 'Precisa de atenção': 'Needs attention', 'Proposta sem retorno:': 'Proposal with no reply:',
  'Sem tarefa obrigatória:': 'No required task:', 'Todo o período': 'All time', 'Ver agenda': 'View schedule', 'por mês': 'per month', 'Últimos 30 dias': 'Last 30 days', 'Sem contato': 'No contact', 'Nunca contatado': 'Never contacted',
  'Leads cadastrados': 'Leads added', 'Negociações em andamento': 'Deals in progress', 'Propostas enviadas': 'Proposals sent', 'Vendas fechadas': 'Deals won', 'Vendas perdidas': 'Deals lost',
  'Valor das oportunidades': 'Pipeline value', 'Faturamento de contratos': 'Contract revenue', 'Taxa de conversão': 'Conversion rate', 'Tudo em dia.': 'All up to date.', 'Nada atrasado.': 'Nothing overdue.',
  'Responsáveis': 'Owners', 'Todos os responsáveis': 'All owners', 'Todos os países': 'All countries',

  // lead
  'A anonimização apaga os dados pessoais (nome do contato, telefones, e-mail, anotações) e mantém só os números para os relatórios — use quando o titular pedir a exclusão (LGPD).': 'Anonymizing erases personal data (contact name, phones, email, notes) and keeps only the numbers for reports — use it when the person asks to be deleted (privacy law).',
  'Administração': 'Administration', 'Alterações': 'Changes', 'Anexar': 'Attach', 'Anonimizar': 'Anonymize', 'Anonimizar dados pessoais': 'Anonymize personal data', 'Buscar nome, contato, cidade…': 'Search name, contact, city…',
  'Dados do cadastro': 'Lead details', 'Dados pessoais anonimizados.': 'Personal data anonymized.', 'Documento anexado.': 'Document attached.', 'Documento excluído.': 'Document deleted.', 'Documentos': 'Documents',
  'Documentos e arquivos': 'Documents and files', 'Escolha um arquivo.': 'Choose a file.', 'Escolher arquivo': 'Choose file', 'Esta etapa está sem tarefa obrigatória.': 'This stage has no required task.', 'Etapa': 'Stage',
  'Etapas do fluxo': 'Workflow stages', 'Excluir definitivamente': 'Delete permanently', 'Excluir documento': 'Delete document', 'Excluir lead': 'Delete lead', 'Lead excluído.': 'Lead deleted.', 'Leads e clientes': 'Leads and clients',
  'Ligar': 'Call', 'No Limbo desde': 'In Limbo since', 'Nova proposta': 'New proposal', 'PDF, imagens, documentos': 'PDF, images, documents', 'Propostas e negociações': 'Proposals and negotiations', 'Próxima tarefa': 'Next task',
  'Quem fez cada atualização neste cadastro.': 'Who made each change to this record.', 'Registrar': 'Log', 'Registrar evento': 'Log event', 'Registro de alterações': 'Change log', 'Resumo': 'Summary',
  'Sem contrato registrado.': 'No contract on file.', 'Tarefas': 'Tasks', 'Tarefas e reuniões': 'Tasks and meetings', 'sem tarefa': 'no task', 'Último contato': 'Last contact', 'Histórico': 'History',
  'Histórico de atendimento': 'Contact history', 'Concluir: registrar evento': 'Complete: log event', 'Cadastrado em': 'Added on', 'Origem dos dados (LGPD)': 'Data source (privacy)', 'Não confirmada': 'Not confirmed',
  'Confirmada': 'Confirmed', 'Responsável pelo atendimento ': 'Account owner', 'Serviços de interesse ': 'Services of interest', 'País e cidade': 'Country and city', 'Valor do contrato': 'Contract value',
  'Contrato e projeto': 'Contract and project', 'Motivo da perda': 'Reason lost', 'Novo lead +': 'New lead +', '+ Novo lead': '+ New lead', 'Exportar CSV': 'Export CSV', 'Todas as etapas': 'All stages',
  'Todas as origens': 'All sources', 'Nenhum lead encontrado.': 'No leads found.', 'Nenhum lead com esses filtros.': 'No leads match these filters.', 'leads': 'leads',

  // limbo
  'Leads que ainda têm potencial, mas não responderam, não mostraram interesse agora ou não quiseram marcar uma data. Não estão cancelados: ficam aqui com o histórico, prontos para quando um novo contexto justificar outro contato ou proposta.': 'Leads that still have potential but didn’t reply, aren’t interested right now or didn’t want to set a date. They are not cancelled: they stay here with their history, ready for when a new situation justifies another contact or proposal.',
  'Motivo': 'Reason', 'No Limbo': 'In Limbo', 'Para revisitar': 'To revisit', 'Retomar': 'Resume', 'Revisitar': 'Revisit', 'Valor estimado parado': 'Estimated value on hold', 'Todos os motivos': 'All reasons',
  'Abrir lead ': 'Open lead', 'Retomar ou encerrar': 'Resume or close',

  // funil
  'Buscar empresa': 'Search company', 'Funil comercial': 'Sales pipeline', 'Encerrado': 'Closed',

  // programação
  'A seguir na minha fila': 'Next in my queue', 'Alguém pode assumir?': 'Can someone take it?', 'Arraste os cards entre as colunas (no celular, toque e segure). Toque num card para editar.': 'Drag cards between columns (on a phone, tap and hold). Tap a card to edit.',
  'As correrias da semana, num só lugar e em tempo real.': 'The week’s to-dos, in one place and in real time.', 'Atrasada, mas no radar': 'Late, but on the radar', 'Colar lista': 'Paste list', 'Colar lista do WhatsApp': 'Paste WhatsApp list',
  'Coluna': 'Column', 'Copiar': 'Copy', 'Copiar a lista no formato do grupo do WhatsApp': 'Copy the list in the WhatsApp group format', 'Copiar para o WhatsApp': 'Copy for WhatsApp',
  'De olho': 'Watching', 'Eu pego': 'I’ll take it', 'Excluir tarefa': 'Delete task', 'Excluída.': 'Deleted.', 'Fazendo': 'Doing', 'Feito': 'Done', 'Feito! ✓': 'Done! ✓', 'Filtrar por pessoa': 'Filter by person',
  'Importar': 'Import', 'Importar a lista do WhatsApp': 'Import the WhatsApp list', 'Lista copiada. É só colar no grupo.': 'List copied. Just paste it into the group.', 'Mover para': 'Move to',
  'Nada novo: essas tarefas já estavam no quadro.': 'Nothing new: these tasks were already on the board.', 'Nada por aqui. Escreva a primeira tarefa acima.': 'Nothing here yet. Write the first task above.',
  'Nova tarefa': 'New task', 'Não encontrei tarefas nesse texto.': 'No tasks found in that text.', 'O que precisa ser feito?': 'What needs to be done?', 'Programação da Equipe': 'Team board', 'Próxima': 'Next',
  'Quem': 'Who', 'Quem pega?': 'Who takes it?', 'Salvo.': 'Saved.', 'Selecione o texto e copie.': 'Select the text and copy it.', 'Sem dono': 'Unassigned', 'Sem dono (alguém pega)': 'Unassigned (someone takes it)',
  'Só quem está com a tarefa (ou a Equipe) pode movê-la.': 'Only the task owner (or the Team) can move it.', 'Tem anotações': 'Has notes', 'Trabalhando nisso agora': 'Working on it now', 'Vista': 'View',
  'Você tem': 'You have', 'em aberto': 'open', 'em aberto.': 'open.', 'Quadro': 'Board', 'Por pessoa': 'By person', 'Concluída': 'Completed', 'É sua: foi para "Próxima".': 'It’s yours: moved to “Next”.',
  'Marcar como feita': 'Mark as done', 'Reabrir ': 'Reopen', 'Adicionar em': 'Add to', 'Ver anteriores': 'Show older', 'Esconder as anteriores': 'Hide older', 'Copiar ': 'Copy',

  // propostas
  'A moeda e o idioma do PDF seguem o país do cliente; dá para mudar depois.': 'The PDF currency and language follow the client’s country; you can change them later.',
  'Adicione pelo menos um serviço antes de enviar.': 'Add at least one service before sending.', 'Adicione serviços do catálogo ou um item livre.': 'Add services from the catalog or a custom item.', 'Atualizada': 'Updated',
  'Baixar o PDF': 'Download PDF', 'Condições': 'Terms', 'Contato': 'Contact', 'Criar a primeira proposta': 'Create the first proposal', 'Criar proposta': 'Create proposal', 'Envio': 'Sent', 'Excluir a proposta': 'Delete the proposal',
  'Excluir proposta': 'Delete proposal', 'Gerar PDF': 'Generate PDF', 'Guardar nos documentos do cliente': 'Save to the client’s documents', 'Item livre': 'Custom item', 'Marcar enviada': 'Mark as sent',
  'Monte a proposta com os serviços do catálogo e gere o PDF com a identidade Femik.': 'Build the proposal from the service catalog and generate a Femik-branded PDF.', 'Não foi possível carregar o gerador de PDF.': 'Could not load the PDF generator.',
  'Não foi possível gerar o PDF.': 'Could not generate the PDF.', 'Para qual cliente? *': 'Which client? *', 'Partilhar ou salvar': 'Share or save', 'Proposta comercial': 'Sales proposal', 'Proposta excluída.': 'Proposal deleted.',
  'Proposta marcada como aceita.': 'Proposal marked as accepted.', 'Proposta marcada como enviada. O próximo passo do fluxo é registrado pelo evento da R4.': 'Proposal marked as sent. The next workflow step is logged with the R4 event.',
  'Proposta salva.': 'Proposal saved.', 'Qtd.': 'Qty', 'Remover': 'Remove', 'Salvar proposta': 'Save proposal', 'Serviços': 'Services', 'Status': 'Status', 'Subtotal': 'Subtotal', 'Total': 'Total', 'Validade': 'Valid until',
  'Valor unit.': 'Unit price', 'Válida até': 'Valid until', 'Adicionar do catálogo…': 'Add from catalog…', 'Idioma do PDF': 'PDF language', 'Número': 'Number', 'Título': 'Title', 'Itens': 'Items',
  'Marcar aceita': 'Mark accepted', 'Marcar recusada': 'Mark declined', 'validade vencida': 'expired', 'Não enviada': 'Not sent', 'Nenhuma proposta ainda.': 'No proposals yet.', 'Unidade': 'Unit', 'Preço unit.': 'Unit price',

  // raio-x
  'Abrir no WhatsApp': 'Open in WhatsApp', 'Abrir no e-mail': 'Open in email', 'Ainda não há resposta do Raio-X para este lead.': 'No X-Ray answer for this lead yet.', 'Capacidade de investimento': 'Budget capacity',
  'Clareza de marca': 'Brand clarity', 'Completude': 'Completeness', 'Confiança alta': 'High confidence', 'Confiança baixa': 'Low confidence', 'Confiança média': 'Medium confidence', 'Confirmar e importar': 'Confirm and import',
  'Convite copiado. É só colar no e-mail.': 'Invite copied. Just paste it into the email.', 'Convite para o Raio-X': 'X-Ray invite', 'Copiar convite': 'Copy invite', 'Copiar e-mail': 'Copy email', 'Copiar o código': 'Copy the code',
  'Copiar texto': 'Copy text', 'Código copiado.': 'Code copied.', 'Códigos de acesso deste lead': 'This lead’s access codes', 'Enviar por WhatsApp': 'Send by WhatsApp', 'Este lead ainda não tem código de acesso.': 'This lead has no access code yet.',
  'Ferramentas, canais, presença online e satisfação com o que já tem': 'Tools, channels, online presence and satisfaction with what they have', 'Frio': 'Cold', 'Gerar novo': 'Generate new', 'Gerar novo código': 'Generate new code',
  'Gerar código': 'Generate code', 'Idioma': 'Language', 'Maturidade digital': 'Digital maturity', 'Missão, slogan, valores e público definidos': 'Mission, slogan, values and audience defined', 'Morno': 'Warm', 'Quente': 'Hot', 'Nada': 'Nothing',
  'Nome do cliente': 'Client name', 'Notas (0 a 100)': 'Scores (0 to 100)', 'Nível de insatisfação': 'Dissatisfaction level', 'O Raio-X ainda não está ligado.': 'The X-Ray isn’t connected yet.',
  'Pelo gasto com ferramentas digitais no último ano': 'Based on digital spend in the last year', 'Plano B: importar resposta do e-mail': 'Plan B: import an answer from email', 'Pontos de atenção': 'Watch-outs',
  'Preferiu não dizer': 'Preferred not to say', 'Quando quer começar': 'When they want to start', 'Quanto está insatisfeito com o que tem hoje (dor = oportunidade)': 'How unhappy they are with what they have today (pain = opportunity)',
  'Quem envia': 'Sender', 'Raio-X digital': 'Digital X-Ray', 'Raio-X importado.': 'X-Ray imported.', 'Registrar no fluxo': 'Log in the workflow', 'Registrar o evento "Formulário R3 recebido" para este lead?': 'Log the “R3 form received” event for this lead?',
  'Respostas': 'Answers', 'Serviços sugeridos': 'Suggested services', 'Temperatura do lead': 'Lead temperature', 'Texto copiado.': 'Text copied.', 'Nova resposta': 'New answer', 'novo': 'new', 'Última': 'Latest',
  'Registrar: Formulário R3 recebido': 'Log: R3 form received', 'Nenhum.': 'None.', 'Nenhum serviço se destacou pelas respostas.': 'No service stood out from the answers.', 'sem dado': 'no data', 'pulou': 'skipped', 'sem resposta': 'no answer',
  '"Sem dado" = a pessoa não respondeu as perguntas dessa nota. Nada é preenchido com valor médio.': '“No data” = the person didn’t answer the questions behind this score. Nothing is filled in with an average.',
  'Sem resposta ainda. Quando o cliente responder, ela aparece aqui sozinha.': 'No answer yet. When the client replies, it shows up here automatically.', 'atual': 'current', 'Inconclusivo': 'Inconclusive',
  '⚪ Inconclusivo': '⚪ Inconclusive', '🔥 Quente': '🔥 Hot', '🌤️ Morno': '🌤️ Warm', '❄️ Frio': '❄️ Cold', 'Importar resposta do e-mail': 'Import answer from email',

  // relatórios
  'Arquivos CSV separados por ponto e vírgula, prontos para abrir no Excel ou no Google Sheets. Exportam tudo, sem os filtros acima.': 'Semicolon-separated CSV files, ready to open in Excel or Google Sheets. They export everything, without the filters above.',
  'Nenhum negócio perdido no período.': 'No deals lost in this period.', 'Nenhuma venda fechada no período.': 'No deals won in this period.', 'O seu perfil não tem permissão para exportar dados.': 'Your profile isn’t allowed to export data.',
  'Valor fechado': 'Amount won', 'Vendas': 'Sales', 'Vendas por período': 'Sales by period', 'Vendas, clientes e desempenho comercial.': 'Sales, clients and sales performance.', 'Clientes por país': 'Clients by country',
  'Oportunidades por serviço': 'Opportunities by service', 'Desempenho comercial': 'Sales performance', 'Motivos de perda': 'Reasons for losing', 'Exportar dados': 'Export data', 'Exportação': 'Export',
  'Negócios': 'Deals', 'Ganhos': 'Won', 'Perdidos': 'Lost', 'Conversão': 'Conversion', 'Quantidade': 'Count',

  // configurações
  'A pedido do titular, o administrador pode anonimizar os dados pessoais na ficha do lead.': 'At the person’s request, the administrator can anonymize the personal data on the lead record.',
  'A senha precisa de pelo menos 8 caracteres.': 'The password needs at least 8 characters.', 'Alterar senha': 'Change password', 'Backup dos dados': 'Data backup', 'Backup gerado.': 'Backup created.', 'Backup restaurado.': 'Backup restored.',
  'Baixa um arquivo com todos os registros (sem o conteúdo dos anexos). Guarde uma cópia por semana num lugar seguro.': 'Downloads a file with every record (without attachment contents). Keep a copy every week somewhere safe.',
  'Baixar backup (.json)': 'Download backup (.json)', 'Cada lead guarda a base legal para o tratamento dos dados.': 'Each lead stores the legal basis for processing its data.',
  'Cada pessoa entra com login individual; o acesso segue a permissão de cada um.': 'Everyone signs in individually; access follows each person’s permission.', 'Dados iniciais': 'Initial data', 'Dados iniciais importados.': 'Initial data imported.',
  'Gerar códigos que faltam': 'Generate missing codes', 'Importar dados iniciais': 'Import initial data', 'Pessoa': 'Person', 'Proteção de dados (LGPD)': 'Data protection (privacy law)', 'Raio-X: códigos de acesso': 'X-Ray: access codes',
  'Raio-X: falta ligar': 'X-Ray: not connected yet', 'Recolha só o necessário para o atendimento comercial.': 'Collect only what is needed for sales contact.', 'Recomeçar': 'Start over', 'Recomeçar com os dados iniciais': 'Start over with the initial data',
  'Restaurar': 'Restore', 'Restaurar backup': 'Restore backup', 'Senha alterada.': 'Password changed.', 'Substituir todos os dados deste aparelho pelos do arquivo?': 'Replace all data on this device with the file’s data?',
  'Todas as alterações ficam registradas com autor e data.': 'Every change is logged with author and date.', 'Apagar tudo o que foi feito neste aparelho e voltar aos dados iniciais?': 'Erase everything done on this device and go back to the initial data?',
  'Os dados ficam guardados só neste aparelho e neste navegador. Cada pessoa que abrir o link vê a sua própria cópia. Para a equipe partilhar os mesmos dados, ligue o Supabase (ver README do repositório).': 'Data is stored only on this device and browser. Everyone who opens the link sees their own copy. To share the same data across the team, connect Supabase (see the repository README).',
  'Segurança e acesso': 'Security and access', 'Aparência': 'Appearance', 'Tema': 'Theme', 'Claro': 'Light', 'Escuro': 'Dark', 'Sobre': 'About', 'Versão': 'Version', 'Conta': 'Account', 'Banco de dados': 'Database',
  'Idioma da interface': 'Interface language', 'Só neste aparelho. Os dados digitados (empresas, anotações) continuam como foram escritos.': 'This device only. Data typed in (companies, notes) stays as it was written.',
  'Sem tarefa': 'No task', 'Instalar como app': 'Install as an app', 'Português (Brasil)': 'Portuguese (Brazil)', 'English': 'English',

  // agenda
  'A adicionar ao calendário Femik Planning…': 'Adding to the Femik Planning calendar…', 'Adicionar ao calendário': 'Add to calendar', 'Agenda e tarefas': 'Schedule and tasks',
  'As tarefas obrigatórias nascem dos eventos de cada etapa. Concluir uma delas pede o próximo evento.': 'Required tasks come from each stage’s events. Completing one asks for the next event.',
  'Atrasadas': 'Overdue', 'Concluídas': 'Completed', 'Horário de quem agendou': 'Time zone of whoever booked it', 'Mais tarde': 'Later', 'Próximos 7 dias': 'Next 7 days', 'Tarefa concluída.': 'Task completed.',
  'Tarefa excluída.': 'Task deleted.', 'Tarefa obrigatória da etapa': 'Required stage task', 'Tarefa reaberta.': 'Task reopened.', 'Tentar enviar de novo ao Zoho': 'Retry sending to Zoho', 'Vista da agenda': 'Schedule view',
  'Todas as pessoas': 'Everyone', 'Minhas': 'Mine', 'Pendentes': 'Pending', 'Concluir': 'Complete', 'obrigatória': 'required', '· obrigatória': '· required', 'Obrigatória': 'Required', 'Nenhuma tarefa.': 'No tasks.',

  // equipe
  'A pessoa recebe o convite, define a senha e entra no CRM.': 'The person gets the invite, sets a password and signs in.', 'Acesso ativo (desmarque para bloquear a entrada no CRM)': 'Access active (untick to block sign-in)',
  'Catálogo de serviços': 'Service catalog', 'Cidade, país': 'City, country', 'Editar membro': 'Edit member', 'Editar serviço': 'Edit service', 'Escolha duas pessoas diferentes.': 'Choose two different people.',
  'Incluir as tarefas pendentes': 'Include pending tasks', 'Membro salvo.': 'Member saved.', 'Membros da equipe': 'Team members', 'Membros, permissões, distribuição de clientes e catálogo de serviços.': 'Members, permissions, client distribution and service catalog.',
  'Novo membro': 'New member', 'O que cada permissão pode fazer': 'What each permission can do', 'Passa os leads em aberto e as tarefas pendentes de uma pessoa para outra (por exemplo, férias ou saída da equipe).': 'Moves open leads and pending tasks from one person to another (e.g. vacation or leaving the team).',
  'Permissão': 'Permission', 'Permissão atualizada.': 'Permission updated.', 'Preços-base sugeridos a partir da pesquisa de mercado (19 Nov 2026), sem impostos. Usados ao montar propostas.': 'Suggested base prices from market research (Nov 19, 2026), before tax. Used when building proposals.',
  'Transferir carteira': 'Transfer accounts', 'Transferência de carteira': 'Account transfer', 'Você não pode mudar a sua própria permissão': 'You can’t change your own permission', 'De': 'From', 'Para': 'To', 'Ativo': 'Active', 'Inativo': 'Inactive',

  // zoho
  'A enviar para o Zoho Calendar': 'Sending to Zoho Calendar', 'A função zoho-calendar ainda não está publicada no Supabase.': 'The zoho-calendar function isn’t published on Supabase yet.', 'A verificar a ligação…': 'Checking the connection…',
  'Ainda não sincronizado': 'Not synced yet', 'Calendário "Femik Planning" ainda não definido.': '“Femik Planning” calendar not set yet.', 'Calendário definido. A sincronizar…': 'Calendar set. Syncing…', 'Calendário global da Femik': 'Femik shared calendar',
  'Calendário sincronizado.': 'Calendar synced.', 'Conta Zoho ligada, mas o calendário "Femik Planning" não apareceu nesta conta. Confirme a partilha no Zoho.': 'Zoho account connected, but the “Femik Planning” calendar doesn’t appear in it. Check the sharing in Zoho.',
  'Conta Zoho ligada.': 'Zoho account connected.', 'Desligar': 'Disconnect', 'Desligar a minha conta': 'Disconnect my account', 'Desligar o Zoho Calendar': 'Disconnect Zoho Calendar',
  'Escolha o calendário partilhado com a equipe (normalmente "Femik Planning"). O CRM guarda o identificador, não o nome: pode renomeá-lo depois no Zoho.': 'Choose the calendar shared with the team (usually “Femik Planning”). The CRM stores its ID, not its name: you can rename it later in Zoho.',
  'Escolher calendário': 'Choose calendar', 'Evento ligado ao lead.': 'Event linked to the lead.', 'Já há uma sincronização a correr.': 'A sync is already running.', 'Ligada a partir de um evento do Zoho Calendar': 'Linked from a Zoho Calendar event',
  'Ligar a minha conta Zoho': 'Connect my Zoho account', 'Ligar evento a um lead': 'Link event to a lead', 'No Zoho Calendar (Femik Planning)': 'In Zoho Calendar (Femik Planning)', 'Não foi possível ligar o Zoho Calendar.': 'Could not connect Zoho Calendar.',
  'O CRM deixa de usar a sua conta Zoho. Os eventos que já estão no calendário ficam lá.': 'The CRM stops using your Zoho account. Events already on the calendar stay there.', 'Sincronizar agora': 'Sync now', 'Sincronização com avisos:': 'Sync finished with warnings:',
  'Usar este calendário': 'Use this calendar', 'Zoho Calendar desligado da sua conta.': 'Zoho Calendar disconnected from your account.', 'Zoho Calendar: disponível com o Supabase ligado (fora do modo demonstração).': 'Zoho Calendar: available with Supabase connected (not in demo mode).',
  'a sincronizar': 'syncing', 'erro no Zoho': 'Zoho error', 'reunião removida do calendário — reagendar': 'meeting removed from the calendar — reschedule', 'Última sincronização:': 'Last sync:', 'Escolha o lead': 'Choose the lead',
  'Cada pessoa liga a sua própria conta Zoho (@femik.ca). Reuniões entram sempre no calendário': 'Each person connects their own Zoho account (@femik.ca). Meetings always go on the calendar',
  '; as outras tarefas, com o botão "Adicionar ao calendário".': '; other tasks, with the “Add to calendar” button.',
};

// Pedaços de frases montadas com valores (ex.: "Etapa corrigida para 04 · …"): trocados onde aparecerem.
const FRAGMENTS = [
  ['As correrias da semana, num só lugar e em tempo real.', 'The week’s to-dos, in one place and in real time.'], ['Você tem', 'You have'],
  ['até 1,5 MB no modo demonstração', 'up to 1.5 MB in demo mode'], ['Sem hora = dia inteiro.', 'No time = all day.'], ['Adicionar em', 'Add to'],
  ['conforme a urgência do lead', 'based on the lead’s urgency'], ['dias corridos após a aprovação', 'calendar days after approval'],
  ['Etapa corrigida para', 'Stage corrected to'], ['Tarefa obrigatória criada:', 'Required task created:'], ['Correção de etapa:', 'Stage correction:'], ['Criar tarefa obrigatória ·', 'Create required task ·'],
  ['Registrar evento ·', 'Log event ·'], ['Corrigir etapa ·', 'Correct stage ·'], ['Oportunidade encerrada em', 'Opportunity closed on'], ['Não há próxima etapa ativa.', 'There is no next active stage.'],
  ['Sem tarefa obrigatória até ser retomado.', 'No required task until it is resumed.'], ['No Limbo desde', 'In Limbo since'], ['Revisitar em', 'Revisit on'], ['Próxima tarefa:', 'Next task:'],
  ['Gatilho:', 'Trigger:'], ['Regra:', 'Rule:'], ['Motivo do Limbo:', 'Limbo reason:'], ['Motivo:', 'Reason:'], ['mudou o prazo', 'changed the due date'], ['· prazo', '· due'], ['· revisitar em', '· revisit on'],
  ['Cada pessoa vê no fuso dela.', 'Everyone sees it in their own time zone.'], ['No seu fuso (', 'In your time zone ('], ['— seu fuso (', '— your time zone ('], ['seu fuso', 'your time zone'],
  ['O lead sai do funil ativo, sem tarefa obrigatória, mas', 'The lead leaves the active pipeline, with no required task, but'],
  [': fica guardado no Limbo com o histórico, para ser retomado quando um novo contexto justificar outro contato ou proposta.', ': it is kept in Limbo with its history, to be resumed when a new situation justifies another contact or proposal.'],
  ['(enviada há', '(sent'], ['(último contato há', '(last contact'], ['(cadastrado', '(added'], ['sem retorno há', 'no reply for'], ['dias ·', 'days ·'], ['dias)', 'days ago)'],
  ['Não dá para ir direto para "', 'You can’t jump straight to "'], ['". Registre o evento da etapa atual.', '". Log the current stage’s event.'],
  ['Excluir "', 'Delete "'], ['" da programação?', '" from the board?'], ['Ver anteriores (', 'Show older ('], ['ajuda em "Quem pega?".', 'help in “Who takes it?”.'],
  ['tarefa(s) importada(s).', 'task(s) imported.'], ['tarefa(s):', 'task(s):'], ['código(s) gerado(s).', 'code(s) generated.'], ['lead(s) cadastrados antes do Raio-X ainda não têm código. Os novos já nascem com o código.', 'lead(s) added before the X-Ray still have no code. New leads get one automatically.'],
  ['Resposta de', 'Answer from'], ['completude', 'completeness'], ['respondidas', 'answered'], ['Recebida em', 'Received'], ['visitante do site', 'website visitor'], ['formulário em', 'form in'],
  ['· código', '· code'], ['chegou direto no CRM', 'arrived directly in the CRM'], ['importada do e-mail', 'imported from email'], ['Formulário:', 'Form:'], ['· o código identifica este lead na resposta.', '· the code links the answer to this lead.'],
  ['Gasto no último ano:', 'Spend in the last year:'], ['Faltam respostas sobre', 'Missing answers about'], ['A temperatura precisa de pelo menos 2 desses 3 sinais.', 'The temperature needs at least 2 of these 3 signals.'], ['gerado por', 'generated by'], ['trocado em', 'replaced on'], ['Novo código:', 'New code:'],
  ['Novo Raio-X:', 'New X-Ray:'], ['respondeu o formulário.', 'answered the form.'], ['Novo lead pelo site:', 'New lead from the website:'], ['respondeu o Raio-X.', 'answered the X-Ray.'],
  ['Raio-X recebido e importado —', 'X-Ray received and imported —'], ['Raio-X: código de acesso gerado —', 'X-Ray: access code generated —'], ['Raio-X: código de acesso trocado —', 'X-Ray: access code replaced —'],
  ['Raio-X recebido direto do site', 'X-Ray received directly from the website'], ['Serviços sugeridos:', 'Suggested services:'], ['Campos vazios preenchidos com o formulário:', 'Empty fields filled from the form:'],
  ['Lead cadastrado', 'Lead added'], ['Evento registrado', 'Event logged'], ['Preenchido:', 'Filled in:'], ['Criada por', 'Created by'], ['feita em', 'done on'],
  ['Olá,', 'Hi,'], ['Você tem', 'You have'], ['em aberto', 'open'], ['Ver agenda', 'View schedule'], ['/mês', '/month'], ['· recorrente:', '· recurring:'], ['· contratos:', '· contracts:'],
  ['Zoho Calendar:', 'Zoho Calendar:'], ['Última sincronização:', 'Last sync:'], ['Reuniões e tarefas no calendário, no seu fuso (', 'Meetings and tasks on the calendar, in your time zone ('],
  ['· dia inteiro', '· all day'], ['Horário de origem:', 'Original time:'], ['Reagendada no calendário do CRM:', 'Rescheduled in the CRM calendar:'], ['· versão', '· version'],
  ['Apagar os dados pessoais de', 'Erase the personal data of'], ['? Esta ação não pode ser desfeita.', '? This can’t be undone.'], ['com todo o histórico, tarefas, propostas e documentos?', 'with all its history, tasks, proposals and documents?'],
];
// Frases com números
const RULES = [
  [/^Adicionar em (.+)$/, (m, c) => `Add to ${EN[c] || c}`],
  [/^Temperatura (\d+) de 100$/, (m, n) => `Temperature ${n} of 100`],
  [/^(\d) de 3$/, (m, n) => `${n} of 3`],
  [/^O código (FMK-\S+) deixa de ser o atual .+$/, (m, c) => `Code ${c} will no longer be the current one (it stays in the history and still identifies this lead if they answer with it). Use this when the client has trouble with the code. Generate a new one?`],
  [/^Avaliação inconclusiva: faltam respostas sobre (.+)$/, (m, l) => `Inconclusive scoring: missing answers about ${l.replace('prazo', 'timeline').replace('investimento', 'budget').replace('satisfação', 'satisfaction')}`],
  [/^Respondeu pouco \(completude (\d+)%\) — .+$/, (m, n) => `Answered little (completeness ${n}%) — low-confidence scoring; worth a conversation before the proposal`],
  [/^Muitas respostas "ainda não sei" \((\d+)\) — .+$/, (m, n) => `Many “not sure yet” answers (${n}) — worth a short alignment call before the proposal`],
  [/^Pediu muitas funcionalidades \((\d+)\) — .+$/, (m, n) => `Asked for many features (${n}) — propose the project in phases`],
  [/^Pulou (\d+) perguntas$/, (m, n) => `Skipped ${n} questions`],
  [/^Até (\S+) ([\d.,]+)$/, (m, c, v) => `Up to ${c} ${v}`],
  [/^Olá, (.+)$/, (m, n) => `Hi, ${n}`],
  [/^(\d+) de (\d+) cadastros$/, (m, a, b) => `${a} of ${b} records`],
  [/^(\d+) (dias úteis|dias corridos)$/, (m, n, k) => `${n} ${k === 'dias úteis' ? 'business' : 'calendar'} day${n === '1' ? '' : 's'}`],
  [/^em (\d+) dias?$/, (m, n) => `in ${n} day${n === '1' ? '' : 's'}`],
  [/^há (\d+) dias?$/, (m, n) => `${n} day${n === '1' ? '' : 's'} ago`],
  [/^(\d+) pedem?$/, (m, n) => `${n} ask${n === '1' ? 's' : ''} for`],
  [/^(\d+) em aberto$/, (m, n) => `${n} open`],
  [/^(\d+) de (\d+) respondidas$/, (m, a, b) => `${a} of ${b} answered`],
  [/^(\d+) (?:ponto|pontos) pelas respostas$/, (m, n) => `${n} point${n === '1' ? '' : 's'} from the answers`],
  [/^(\d+)% das perguntas que pesam na avaliação \(confiança (alta|média|baixa)\)$/, (m, n, c) => `${n}% of the scoring questions (${{ alta: 'high', 'média': 'medium', baixa: 'low' }[c]} confidence)`],
];

// --- motor ----------------------------------------------------------------------------------
const FRAG_SORTED = FRAGMENTS.filter(([a]) => a.length >= 3).sort((a, b) => b[0].length - a[0].length);
const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'CODE', 'PRE', 'INPUT']);
const ATTRS = ['placeholder', 'title', 'aria-label'];
const norm = (s) => s.replace(/\s+/g, ' ').trim();

export function translate(text) {
  if (LANG !== 'en' || !text) return text;
  const core = norm(text);
  if (!core || !/[A-Za-zÀ-ú]/.test(core)) return text;
  const lead = text.match(/^\s*/)[0], tail = text.match(/\s*$/)[0];
  if (Object.prototype.hasOwnProperty.call(EN, core)) return lead + EN[core] + tail;
  for (const [re, fn] of RULES) { const m = core.match(re); if (m) return lead + fn(...m) + tail; }
  // partes conhecidas primeiro; depois pedaços de frase (só pedaços de 6+ letras, para não mexer em dados digitados)
  let out = composite(core), hit = out !== core;
  for (const [pt, en] of FRAG_SORTED) {
    if (pt.length < 6 && !hit) continue;
    if (out.includes(pt)) { out = out.split(pt).join(en); hit = true; }
  }
  if (hit) { const again = composite(out); if (again !== out) out = again; }
  const dated = out.replace(/ em (?=(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b)/g, ' on ');
  if (dated !== out) { out = dated; hit = true; }
  if (!hit) return text;
  return lead + out + tail;
}

function piece(p) {
  if (EN[p] !== undefined) return EN[p];
  for (const [re, fn] of RULES) { const m = p.match(re); if (m) return fn(...m); }
  const m = p.match(/^(→ )?(\d{2}|L) (.+)$/);            // "04 R3 agendada / diagnóstico"
  if (m && EN[m[3]] !== undefined) return `${m[1] || ''}${m[2]} ${EN[m[3]]}`;
  const c = p.match(/^([^:]{2,40}:) (.+)$/);              // "Tarefa pendente: …"
  if (c && EN[c[1]] !== undefined) return `${EN[c[1]]} ${piece(c[2])}`;
  const w = p.match(/^(.+), (Brasil|Canadá|Espanha|Portugal)$/); // "Calgary, Canadá"
  if (w) return `${w[1]}, ${EN[w[2]] || w[2]}`;
  const k = p.match(/^(.+?): (\d+)$/);                    // "Canadá: 4"
  if (k) { const x = piece(k[1]); if (x !== k[1]) return `${x}: ${k[2]}`; }
  return p;
}
function composite(text) {
  return text.split(' · ').map((seg) => {
    const whole = piece(seg);
    if (whole !== seg) return whole;
    const dot = seg.endsWith('.') ? piece(seg.slice(0, -1)) : seg;
    if (dot !== seg && dot !== seg.slice(0, -1)) return dot + '.';
    if (/\. \S/.test(seg)) {   // várias frases: "Sem resposta. No required task…"
      const sent = seg.split(/(?<=\.) /).map((x) => { const y = x.endsWith('.') ? piece(x.slice(0, -1)) : x; return y !== x.slice(0, -1) && x.endsWith('.') ? y + '.' : piece(x); });
      if (sent.join(' ') !== seg) return sent.join(' ');
    }
    return seg.split(' — ').map(piece).join(' — ');
  }).join(' · ');
}

function inUserContent(el) {
  return !!(el && el.closest && el.closest('[data-no-i18n], [contenteditable], .notes-text, .pcard-title, .rx-pre, .rx-sec dd, .kcard-title, .lead-notes'));
}
function walk(root) {
  if (root.nodeType === 3) { fixText(root); return; }
  if (root.nodeType !== 1) return;
  if (SKIP.has(root.tagName)) { fixAttrs(root); return; }
  fixAttrs(root);
  const it = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
    acceptNode: (n) => (n.nodeType === 3 && n.parentElement && SKIP.has(n.parentElement.tagName) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  let n;
  while ((n = it.nextNode())) { if (n.nodeType === 3) fixText(n); else fixAttrs(n); }
}
function fixText(node) {
  const p = node.parentElement;
  if (!p || inUserContent(p)) return;
  const v = node.nodeValue;
  const tr = translate(v);
  if (tr !== v) node.nodeValue = tr;
}
function fixAttrs(el) {
  for (const a of ATTRS) {
    const v = el.getAttribute && el.getAttribute(a);
    if (v) { const tr = translate(v); if (tr !== v) el.setAttribute(a, tr); }
  }
  if (el.tagName === 'INPUT' && (el.type === 'submit' || el.type === 'button') && el.value) el.value = translate(el.value);
}

export function startTranslator() {
  if (LANG !== 'en') return;
  document.documentElement.lang = 'en';
  document.title = translate(document.title);
  walk(document.body);
  new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === 'characterData') fixText(m.target);
      else if (m.type === 'attributes') fixAttrs(m.target);
      else m.addedNodes.forEach(walk);
    }
  }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
}
