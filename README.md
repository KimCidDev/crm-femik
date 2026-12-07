# CRM Femik — MVP (prova de conceito)

CRM próprio da Femik: leads e clientes, funil de vendas (Kanban), histórico de atendimento, agenda e tarefas, propostas com PDF, painel comercial, clientes ativos, equipe e permissões, relatórios com exportação CSV, documentos e registro de alterações.

- **Web app instalável (PWA)**: funciona no iPhone, no Android e no computador com o mesmo código.
- **Sem etapa de build**: HTML, CSS e JavaScript puro (módulos ES). Publica direto no GitHub Pages.
- **Dois modos**:
  - **Demonstração** (padrão): os dados ficam no próprio aparelho (localStorage). Serve para testar já, sem conta nenhuma.
  - **Supabase**: login individual, dados partilhados pela equipe em tempo real, anexos no Storage.

## Fluxo comercial (v0.2)

O CRM segue o "Fluxo comercial Femik" e o procedimento "Tarefas obrigatórias, responsáveis configuráveis":

- **14 etapas**: 01 Novo lead · 02 Apresentação Institucional enviada · 03 Follow-up Institucional enviado · 04 R3 agendada / diagnóstico · 05 Aguardando formulário R3 · 06 Formulário completo · 07 Escopo em preparação · 08 R4 agendada · 09 Proposta em negociação · 10 Aguardando decisão · 11 Ganho / contrato pendente · 12 Em execução · 13 Fechamento e pós-venda · 14 Perdido / sem retorno.
- **Gatilhos**: o lead avança pelo botão **Registrar evento** (e-mail enviado, resposta, R3, formulário, R4, aprovação, contrato, entrega). Cada gatilho conclui a tarefa atual e cria a **próxima tarefa obrigatória**, com responsável sugerido e prazo calculado (dias úteis, corridos ou conforme a urgência).
- **Responsáveis**: Isabel · Kim · Felipe · Isabel, Kim e Felipe · Kim e Felipe. O CRM sugere; quem registra pode trocar, mas a escolha é obrigatória.
- **Sem pular etapas**: o funil só aceita o arraste para uma etapa alcançável por um gatilho; concluir uma tarefa obrigatória abre o registro do evento; no banco, um índice único impede duas tarefas obrigatórias pendentes no mesmo lead.
- **Exceções**: sem resposta (data de revisão), formulário pendente (lembrete), ajustes na proposta (volta ao escopo, pode exigir nova R4), reprogramação da execução (com motivo), perdido (motivo obrigatório, encerramento e reabertura).
- **Histórico**: cada tarefa guarda quem criou, para quem foi, transferências, mudanças de prazo e conclusão. Cada evento entra no histórico de atendimento do lead.
- As regras ficam em `js/flow-rules.js` (etapas, gatilhos, prazos) e a interface em `js/flow.js`.

## Publicar no GitHub Pages

1. Crie o repositório (sugestão: `KimCidDev/crm-femik`) e envie estes arquivos para a branch `main`.
2. No GitHub: **Settings → Pages → Build and deployment → Deploy from a branch → `main` / `(root)`**.
3. O CRM fica em `https://kimciddev.github.io/crm-femik/`.
4. No iPhone: abrir o link no **Safari → Partilhar → Adicionar à Tela de Início**.

## Ligar o Supabase (dados partilhados)

1. Crie a conta em supabase.com com o e-mail da Femik e um projeto novo (região sugerida: `us-east` ou `ca-central`).
2. **SQL Editor → New query**: cole o conteúdo de `supabase/schema.sql` e rode. Ele cria as tabelas, as permissões (RLS), o registro de alterações, o tempo real e o bucket privado `documentos`.
3. **Authentication → URL Configuration**: em *Site URL* coloque o endereço do GitHub Pages; em *Redirect URLs* adicione o mesmo endereço.
4. **Authentication → Users → Invite user**: convide kim@femik.ca, isabel@femik.ca e felipe@femik.ca. O e-mail **kim@femik.ca vira administrador automaticamente** e é o único que pode ser administrador (regra no banco); os outros entram como **Equipe**.
5. **Project Settings → API**: copie a *Project URL* e a chave *anon public* para `js/config.js` (`SUPABASE_URL` e `SUPABASE_ANON_KEY`). A chave anon é pública por desenho; a segurança vem das políticas RLS.
6. Entre como Kim e use **Configurações → Importar dados iniciais** para carregar os leads, as tarefas obrigatórias e o catálogo de serviços. A partir daí, todos trabalham no mesmo banco: cada alteração é gravada na hora e aparece em tempo real para quem estiver com o CRM aberto.

## Permissões

| Permissão | Pode |
|---|---|
| Administrador (só o Kim) | Tudo: usuários, catálogo de serviços, excluir registros, anonimizar, corrigir etapas |
| Equipe (Isabel, Felipe) | Cadastrar leads, registrar eventos, concluir e transferir tarefas, propostas, contratos e documentos. Não exclui nem gere usuários |
| Somente leitura | Ver tudo, relatórios e exportações; editar as próprias tarefas |

As mesmas regras valem no navegador e no banco (RLS), por isso não dá para contorná-las pelo console.

## Agenda e Zoho Calendar (v0.4)

- A **Agenda** tem duas vistas: **Lista** (atrasadas, hoje, próximos dias) e **Calendário** (mês, semana, dia e lista, com a biblioteca FullCalendar). No calendário dá para arrastar uma reunião para reagendar.
- **Fusos**: cada reunião guarda o instante absoluto (UTC) + o fuso de quem agendou. Cada pessoa vê no fuso do aparelho; quando é diferente, aparece o horário de origem.
- **Zoho Calendar** (calendário partilhado *Femik Planning*): reuniões vão sempre; outras tarefas com o botão **Adicionar ao calendário**. Sincroniza nos dois sentidos (a cada 5 min e ao abrir a Agenda). Cada pessoa liga a própria conta Zoho em **Configurações → Zoho Calendar**.
- Peças no Supabase: `supabase/zoho-calendar.sql`, `supabase/zoho-cron.sql` e a Edge Function `supabase/functions/zoho-calendar/index.ts`. Passo a passo em **`docs/zoho-calendar-setup.md`**.

## Raio-X digital (v0.7)

Liga o CRM ao formulário **femik.ca/form** (repo `femik-site`, pasta `form/`).

- **Código de acesso:** cada lead nasce com um código único `FMK-XXXX-YY` (mesmo algoritmo do site: `js/access-code.js`
  é cópia fiel de `femik-site/form/code.js`; teste: `node docs/testes/access-code.test.mjs <caminho>/femik-site/form/code.js`).
  Todos os códigos emitidos ficam em `lead_codes` e nunca se repetem; "Gerar novo código" guarda o antigo (que ainda
  identifica o lead) e registra no histórico quem trocou e quando. Leads antigos: Configurações → "Gerar códigos que faltam".
- **Convite:** no Resumo do lead, "Copiar convite" (e-mail PT/EN/ES) e "Enviar por WhatsApp" (texto curto, link wa.me).
- **Resposta:** aba **Raio-X** do lead → colar o campo "Dados brutos (JSON — para importar no CRM)" do e-mail.
  O CRM confere o código, bloqueia duplicados e códigos de outro lead, recalcula a avaliação e só preenche campos vazios.
  Painel com temperatura, completude, notas (com "sem dado"), serviços sugeridos, pontos de atenção e respostas por seção.
- **Avaliação igual à do site:** `js/vendor/raiox-evaluate-site.js` e `js/vendor/raiox-questions-site.js` são cópias sem
  alteração de `femik-site/form/evaluate.js` e `questions.js`. Quando o site mudar, copie de novo e suba a versão.

**Ligar no Supabase:** SQL Editor → rodar `supabase/raio-x.sql` → Settings → Data API → expor `lead_codes` e
`form_responses` → recarregar o CRM → Configurações → "Gerar códigos que faltam".

### Raio-X: envio direto para o CRM

O formulário manda as respostas **primeiro para o CRM** (Edge Function `raio-x`). Se o CRM confirmar que gravou, sai só um **e-mail curto de aviso** para contato@ (com o link do lead); se o CRM falhar ou demorar mais de 12 s, sai o **e-mail completo** como cópia de segurança, e a aba Raio-X tem a importação manual (plano B). Quem está com o CRM aberto vê um aviso na hora, e a aba Raio-X ganha a marca "novo" até ser aberta. Na etapa 05, o cartão da tarefa oferece "Registrar: Formulário R3 recebido" (o fluxo não avança sozinho).

Para publicar a função:

1. Supabase → Edge Functions → **Deploy a new function** → nome `raio-x` → colar `supabase/functions/raio-x/index.ts`.
   Em *Settings* da função, **desligar "Verify JWT"** (o formulário é público; a função faz as próprias checagens).
2. (Opcional) Secrets: `ALLOWED_ORIGINS` (padrão `https://femik.ca,https://www.femik.ca`) e `SITE_LEAD_OWNER`
   (padrão `isabel@femik.ca`). A chave de serviço já existe dentro do Supabase e **nunca** vai para o site.
3. No `femik-site/form/form.js`, `CONFIG.crmIntake` = `https://vtsadzpnrueugqrvdpux.supabase.co/functions/v1/raio-x` (já preenchido).
4. Testar com um código real de um lead e uma resposta "pelo site" (sem código).

O que a função faz: código de convite válido e emitido pelo CRM → liga a resposta ao lead (códigos antigos também);
código inválido ou desconhecido → não grava nada; origem `site` → cria um lead novo na **etapa 01**, origem
"Site Femik", responsável Isabel, com a tarefa obrigatória da etapa e código próprio. Proteções: só aceita pedidos de
femik.ca, até 64 KB, campo-isca contra robôs, limite de envios por IP, duplicados ignorados.

## Idioma (v0.8)

Configurações → **Idioma da interface**: Português (padrão) ou English. Vale só para o aparelho (fica guardado no
navegador) e recarrega a página. O inglês é uma camada em `js/i18n.js`: um dicionário que troca os textos da
interface na tela (datas e valores passam para o formato canadense). Os dados digitados pela equipe (empresas,
anotações, tarefas) continuam como foram escritos; as perguntas e respostas do Raio-X usam as traduções do próprio
formulário. Texto novo na interface: acrescente a tradução no dicionário de `js/i18n.js`.

## Estrutura

```
index.html              casca da aplicação
manifest.webmanifest    instalação como app
sw.js                   cache offline da casca
css/app.css             identidade visual Femik
js/config.js            URL e chave do Supabase (vazio = demonstração)
js/data.js              etapas, permissões, listas e dados iniciais
js/store.js             camada de dados (localStorage ou Supabase)
js/ui.js, js/forms.js   utilitários e formulários
js/tz.js                datas com fuso (instante UTC + fuso de origem)
js/zoho.js              integração com o Zoho Calendar (chama a Edge Function)
js/access-code.js       código de acesso do Raio-X (cópia fiel do site)
js/raio-x.js            códigos, convites e importação do Raio-X
js/i18n.js              interface em inglês (dicionário + tradução na tela)
js/vendor/raiox-*.js    avaliação e perguntas do formulário (cópias do site)
js/views/*.js           telas (js/views/calendar.js = vista de calendário)
supabase/schema.sql     banco, permissões, auditoria, storage
supabase/zoho-calendar.sql   colunas e tabelas da integração com o Zoho Calendar
supabase/zoho-cron.sql       sincronização automática a cada 5 minutos
supabase/functions/zoho-calendar/index.ts   Edge Function (OAuth, sincronização)
supabase/programacao.sql     Programação da Equipe (team_items)
supabase/limbo.sql           etapa Limbo
supabase/raio-x.sql          Raio-X: lead_codes, form_responses, código no lead
supabase/functions/raio-x/index.ts          Edge Function do Raio-X (preparada, desligada)
docs/zoho-calendar-setup.md  passo a passo da ligação ao Zoho
```

## Backup

**Configurações → Baixar backup (.json)**. O plano gratuito do Supabase não tem backups automáticos restauráveis: baixe um por semana.
