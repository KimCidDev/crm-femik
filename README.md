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
js/views/*.js           telas (js/views/calendar.js = vista de calendário)
supabase/schema.sql     banco, permissões, auditoria, storage
supabase/zoho-calendar.sql   colunas e tabelas da integração com o Zoho Calendar
supabase/zoho-cron.sql       sincronização automática a cada 5 minutos
supabase/functions/zoho-calendar/index.ts   Edge Function (OAuth, sincronização)
docs/zoho-calendar-setup.md  passo a passo da ligação ao Zoho
```

## Backup

**Configurações → Baixar backup (.json)**. O plano gratuito do Supabase não tem backups automáticos restauráveis: baixe um por semana.
