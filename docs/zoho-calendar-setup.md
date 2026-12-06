# Zoho Calendar no CRM Femik — passo a passo (Kim)

Ligação do CRM ao calendário partilhado **Femik Planning** (Zoho, data center do Canadá).
O código já está no repositório; o que falta é criar as peças no Supabase e na Zoho API Console.
Tempo estimado: 30–40 minutos.

> **Segredos nunca no chat nem no GitHub.** O Client Secret do Zoho e as senhas aleatórias vão
> direto para os *Secrets* da Edge Function no Supabase (e a do cron, para o Vault pelo SQL do passo 6).

## Como funciona (resumo)

- O **CRM é a central**: reuniões (R3, R4 e avulsas) vão sempre para o Femik Planning; outras tarefas, com o botão **Adicionar ao calendário** (ícone de calendário na tarefa).
- Cada pessoa liga **a própria conta Zoho** (OAuth individual). Os tokens ficam só no banco (tabela `zoho_connections`, sem acesso pelo navegador).
- A **Edge Function `zoho-calendar`** faz tudo: autorização, envio CRM → Zoho, leitura Zoho → CRM.
- **Sincronização**: a cada 5 minutos (cron no banco) e ao abrir a Agenda ("Sincronizar agora"). Janela: 30 dias para trás, 90 para a frente.
- **Conflitos**: vence a última alteração (horário de modificação do Zoho × horário da alteração no CRM). Antes de alterar ou apagar, a função relê o evento e usa o `etag` atual.
- **Zoho → CRM**: mudança de data/hora atualiza a tarefa (com registo no histórico e no lead); título e descrição sincronizam nos dois sentidos. Reunião apagada no Zoho: a tarefa continua aberta com o aviso **"reunião removida do calendário — reagendar"** (mudar a data ou a hora põe de volta no calendário).
- Reunião concluída no CRM: o evento **fica** no Zoho como histórico.
- Eventos criados direto no Femik Planning aparecem no calendário do CRM como **externos**; quem tem permissão pode **ligá-los a um lead**.
- Cada evento do CRM leva no fim da descrição o marcador `[CRM:FEMIK lead_id=… task_id=…]`.
- **Fusos**: cada reunião guarda o instante absoluto (UTC) + o fuso de quem agendou. Cada pessoa vê no fuso do aparelho; quando é diferente, aparece "origem: 14:00 em Calgary".
- Sem convites a clientes (fase posterior).

## Passo 1 — Banco: rodar `supabase/zoho-calendar.sql`

Supabase → projeto **crm-femik** → **SQL Editor → New query** → cole o conteúdo de
`supabase/zoho-calendar.sql` → **Run**.

Cria as colunas novas das tarefas, as tabelas `zoho_connections`, `calendar_settings` e `zoho_events`,
o gatilho que marca as tarefas "a sincronizar", e converte as tarefas que já existem
(hora local → instante absoluto, usando o fuso base de quem criou). As reuniões abertas de hoje
em diante entram no calendário na primeira sincronização.

## Passo 2 — Zoho API Console: criar o cliente OAuth

1. Abra **https://api-console.zohocloud.ca** com a conta **kim@femik.ca**.
2. **Add Client → Server-based Applications**.
3. Preencha:
   - **Client Name**: `CRM Femik`
   - **Homepage URL**: `https://kimciddev.github.io/crm-femik/`
   - **Authorized Redirect URIs**: `https://vtsadzpnrueugqrvdpux.supabase.co/functions/v1/zoho-calendar`
     (exatamente assim, sem barra no fim)
4. **Create**. Na aba **Client Secret** ficam o **Client ID** e o **Client Secret** — deixe a aba aberta para o passo 4.

O mesmo cliente serve para a Isabel e o Felipe: cada um autoriza com a própria conta.

## Passo 3 — Supabase: criar a Edge Function

1. Supabase → **Edge Functions → Deploy a new function → Via Editor**.
2. Nome: **`zoho-calendar`** (exatamente este nome — o endereço de retorno do passo 2 depende dele).
3. Apague o exemplo e cole o conteúdo de `supabase/functions/zoho-calendar/index.ts`.
4. **Deploy function**.
5. Na página da função → **Details** (ou *Settings*) → desligue **Enforce JWT verification** (*Verify JWT*) → **Save**.
   É preciso porque o Zoho volta à função sem sessão do CRM; a própria função confere a sessão de quem chama e a senha do cron.

## Passo 4 — Supabase: secrets da função

**Edge Functions → Secrets → Add new secret** (um de cada vez):

| Nome | Valor |
|---|---|
| `ZOHO_CLIENT_ID` | Client ID do passo 2 |
| `ZOHO_CLIENT_SECRET` | Client Secret do passo 2 |
| `ZOHO_ACCOUNTS_URL` | `https://accounts.zohocloud.ca` |
| `CRM_URL` | `https://kimciddev.github.io/crm-femik/` |
| `CRON_SECRET` | uma senha longa aleatória (40+ caracteres, só letras e números) |
| `ZOHO_STATE_SECRET` | outra senha longa aleatória, diferente da anterior |

Para gerar as senhas aleatórias: o gerador de senhas do navegador ou do gestor de senhas (guarde a do
`CRON_SECRET` — vai usá-la no passo 6).

`SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` já existem em todas as funções; não precisa criar.

## Passo 5 — Publicar o CRM (GitHub Pages)

Juntar a branch `zoho-calendar` na `main` (ou pedir ao Claude). O GitHub Pages publica sozinho em 1–2 minutos.
Antes do passo 1, o CRM novo funciona normalmente e só mostra "falta rodar zoho-calendar.sql" na Agenda.

## Passo 6 — Ligar as contas e o cron

1. No CRM, entre como **Kim** → **Agenda** (ou **Configurações → Zoho Calendar**) → **Ligar a minha conta Zoho** → entre no Zoho → **Aceitar**.
   - Volta ao CRM com "Conta Zoho ligada". O CRM procura o calendário **Femik Planning** pelo nome e guarda o identificador dele.
   - Se não o encontrar: **Configurações → Zoho Calendar → Escolher calendário**.
   - No iPhone com o CRM instalado, o retorno pode abrir no Safari: feche e volte à app — a ligação já ficou guardada.
2. **Isabel** e **Felipe** fazem o mesmo, cada um no seu aparelho (o Femik Planning já está partilhado com edição com eles).
3. Cron (sincronização a cada 5 min): abra `supabase/zoho-cron.sql`, troque `COLE_AQUI_O_CRON_SECRET` pelo
   **mesmo valor** do secret `CRON_SECRET`, e rode no **SQL Editor**. **Não grave o arquivo com a senha** (nem faça commit dele).

## Passo 7 — Testes de aceitação

| # | Teste | Esperado |
|---|---|---|
| 1 | Agendar uma reunião avulsa no CRM | Aparece no Femik Planning em segundos, com o marcador no fim da descrição |
| 2 | Registrar "R3 agendada" num lead | Evento de 30 min no Femik Planning; R4 = 60 min |
| 3 | Mudar a hora no CRM (editar ou arrastar no calendário) | O evento muda no Zoho |
| 4 | Mudar a hora no Zoho → "Sincronizar agora" | A tarefa muda no CRM; histórico da tarefa e do lead registram |
| 5 | Mudar título/descrição no Zoho | Título e notas mudam no CRM |
| 6 | Apagar o evento no Zoho → sincronizar | Tarefa aberta com "reunião removida do calendário — reagendar"; mudar a data põe de volta |
| 7 | Botão "Adicionar ao calendário" numa tarefa comum | Vira evento (de dia inteiro, se não tiver hora) |
| 8 | Criar evento direto no Femik Planning | Aparece como externo (cinza) no calendário do CRM; "Ligar a um lead" funciona |
| 9 | Fusos: Kim agenda 14:00 em Calgary (ex.: 10 dez 2026) | Isabel vê 17:00 (Vitória da Conquista), Felipe vê 21:00 (Caudete), ambos com "origem: 14:00 em Calgary". As contas usam a base de fusos do aparelho (a de 2026 já traz Alberta em UTC−6 o ano todo) |
| 10 | Concluir a reunião no CRM | O evento continua no Zoho |
| 11 | Esperar 5 min sem abrir o CRM e mudar algo no Zoho | `select * from cron.job_run_details order by start_time desc limit 5;` mostra execuções com sucesso; a mudança aparece no CRM |

## Pontos a confirmar no primeiro teste (não verificados na documentação da Zoho)

- **Domínio da API do Calendar no data center do Canadá.** A função tenta, por esta ordem:
  `ZOHO_CALENDAR_API` (se existir) → base pelo `location` devolvido pelo Zoho (`ca` → `https://calendar.zohocloud.ca/api/v1`)
  → `calendar.` + domínio do accounts. Guarda a que respondeu. Se nenhuma responder, o erro aparece no CRM com as tentativas;
  aí basta criar o secret `ZOHO_CALENDAR_API` com o endereço certo.
- **Cabeçalho de autorização**: a documentação da Zoho não mostra o formato; a função tenta `Zoho-oauthtoken` e depois `Bearer`, e guarda o que funcionou.
- **Fim de um evento de dia inteiro** (inclusivo ou exclusivo): a função envia início = fim = o mesmo dia, como nos exemplos da Zoho. Confirmar no teste 7 que o evento ocupa só um dia.
- Paginação da listagem, limites de uso (o conector oficial da Microsoft indica 100 chamadas por minuto por ligação) e o erro exato de etag desatualizado: a função relê o evento e tenta de novo uma vez.

## Onde ver erros

- No CRM: a barra da Agenda mostra a última sincronização e os avisos; cada tarefa com erro mostra "erro no Zoho" (passe o rato por cima para ver a mensagem) e um botão para tentar de novo.
- Supabase → **Edge Functions → zoho-calendar → Logs**.
- `select last_sync_at, last_sync_ok, last_sync_message from calendar_settings;`
- `select user_id, zoho_email, api_base, auth_scheme, calendar_uid, last_error from zoho_connections;`
