-- =============================================================================
-- CRM FEMIK × Zoho Calendar — parte 1: banco (rode DEPOIS do schema.sql)
-- Supabase → SQL Editor → New query → cole tudo → Run. Pode rodar mais de uma vez.
--
-- O que cria:
--   • novas colunas nas tarefas: instante absoluto (UTC) + fuso de origem,
--     duração e o estado da ligação com o evento no Zoho
--   • zoho_connections   — tokens OAuth de cada pessoa (só o backend lê)
--   • calendar_settings  — qual calendário é o "Femik Planning" e o estado da sincronização
--   • zoho_events        — espelho dos eventos do Femik Planning (janela −30 / +90 dias)
--   • gatilho que marca a tarefa como "a sincronizar" quando ela muda no CRM
-- =============================================================================

-- --- tarefas: data/hora com fuso e ligação ao evento ---------------------------
alter table public.tasks add column if not exists start_at timestamptz;          -- instante absoluto (UTC); null = dia inteiro
alter table public.tasks add column if not exists duration_min integer;          -- duração (R3 = 30, R4 = 60 por padrão)
alter table public.tasks add column if not exists tz text not null default '';   -- fuso IANA de quem agendou
alter table public.tasks add column if not exists cal_sync boolean not null default false;  -- deve estar no calendário
alter table public.tasks add column if not exists cal_status text not null default 'none';
alter table public.tasks add column if not exists cal_local_at timestamptz;      -- quando mudou no CRM pela última vez
alter table public.tasks add column if not exists cal_error text not null default '';
alter table public.tasks add column if not exists cal_synced_at timestamptz;     -- escrito só pela sincronização
alter table public.tasks add column if not exists zoho_event_uid text;
alter table public.tasks add column if not exists zoho_etag text;
alter table public.tasks add column if not exists zoho_modified_at timestamptz;
alter table public.tasks add column if not exists cal_lock_until timestamptz;     -- evita dois envios ao mesmo tempo
alter table public.tasks drop constraint if exists tasks_cal_status_check;
alter table public.tasks add constraint tasks_cal_status_check check (cal_status in ('none', 'pending', 'ok', 'removed', 'error'));
create unique index if not exists tasks_zoho_uid_idx on public.tasks (zoho_event_uid) where zoho_event_uid is not null;
create index if not exists tasks_cal_pending_idx on public.tasks (cal_status) where cal_sync;

-- --- gatilho: mudança feita no CRM → "pending" (a sincronização envia ao Zoho) ----
-- Regras:
--   • reunião vai sempre para o calendário (cal_sync = true)
--   • quem escreve cal_status ou cal_synced_at explicitamente (a sincronização, ou o
--     botão "tentar de novo") decide o estado: o gatilho não mexe
--   • reunião removida no Zoho só volta ao calendário quando a data/hora muda (reagendar)
create or replace function public.crm_task_calendar() returns trigger
language plpgsql as $$
begin
  if coalesce(current_setting('crm.migrating', true), '') = '1' then return new; end if;
  if new.kind = 'reuniao' then new.cal_sync := true; end if;

  if tg_op = 'INSERT' then
    if new.cal_sync and new.cal_status = 'none' then
      new.cal_status := 'pending'; new.cal_local_at := now();
    end if;
    return new;
  end if;

  if new.cal_status is distinct from old.cal_status or new.cal_synced_at is distinct from old.cal_synced_at then
    return new;
  end if;
  if not new.cal_sync then return new; end if;
  if not old.cal_sync then
    new.cal_status := 'pending'; new.cal_local_at := now();
    return new;
  end if;
  if (new.title, new.notes, new.due_date, new.due_time, new.start_at, new.duration_min, new.tz)
     is distinct from (old.title, old.notes, old.due_date, old.due_time, old.start_at, old.duration_min, old.tz) then
    if old.cal_status = 'removed'
       and (new.due_date, new.due_time, new.start_at) is not distinct from (old.due_date, old.due_time, old.start_at) then
      return new;
    end if;
    new.cal_status := 'pending'; new.cal_local_at := now();
  end if;
  return new;
end $$;
drop trigger if exists crm_task_calendar on public.tasks;
create trigger crm_task_calendar before insert or update on public.tasks for each row execute function public.crm_task_calendar();

-- --- carimbo de quem/quando: escritas do backend não apagam "quem atualizou" ----------
-- (mesma função do schema.sql, atualizada)
create or replace function public.crm_stamp() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  tech text[] := array['updated_at', 'updated_by', 'cal_lock_until', 'cal_synced_at', 'cal_status', 'cal_error', 'cal_local_at', 'zoho_etag', 'zoho_modified_at'];
begin
  if tg_op = 'UPDATE' and auth.uid() is null
     and (to_jsonb(new) - tech) = (to_jsonb(old) - tech) then
    -- só estado técnico da sincronização (ex.: trava do envio ao Zoho): não conta como alteração
    new.updated_at := old.updated_at;
    new.updated_by := old.updated_by;
  else
    new.updated_at := now();
    -- escrita do backend (Edge Function, sem usuário): mantém quem fez a última alteração
    new.updated_by := coalesce(auth.uid(), case when tg_op = 'UPDATE' then old.updated_by end);
  end if;
  if tg_op = 'INSERT' then
    new.created_at := coalesce(new.created_at, now());
    new.created_by := coalesce(auth.uid(), new.created_by);
  else
    new.created_at := old.created_at;
    new.created_by := old.created_by;
  end if;
  return new;
end $$;

-- --- registro de alterações: ignora o estado técnico da sincronização ----------------
-- (mesma função do schema.sql, com a lista de campos ignorados ampliada)
create or replace function public.crm_audit() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  j jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  changed text[] := '{}';
begin
  if tg_op = 'UPDATE' then
    select coalesce(array_agg(n.key), '{}') into changed
      from jsonb_each(to_jsonb(new)) n
     where n.value is distinct from (to_jsonb(old) -> n.key)
       and n.key not in ('updated_at', 'updated_by',
                         -- estado técnico da sincronização com o Zoho Calendar (não é alteração de negócio)
                         'cal_lock_until', 'cal_synced_at', 'cal_status', 'cal_error', 'cal_local_at', 'zoho_etag', 'zoho_modified_at',
                         'cal_sync', 'start_at', 'tz');
    if array_length(changed, 1) is null then return new; end if;
  end if;
  insert into public.audit_log (user_id, table_name, record_id, record_label, lead_id, action, fields)
  values (
    auth.uid(), tg_table_name, (j ->> 'id')::uuid,
    coalesce(j ->> 'company', j ->> 'title', j ->> 'name', left(j ->> 'summary', 60), ''),
    case when tg_table_name = 'leads' then (j ->> 'id')::uuid else (j ->> 'lead_id')::uuid end,
    lower(tg_op), changed
  );
  return coalesce(new, old);
end $$;

-- --- dados que já existem: hora local → instante absoluto + fuso de origem --------
-- Fuso base de cada pessoa (Kim: Calgary · Isabel: Vitória da Conquista · Felipe: Caudete).
select set_config('crm.migrating', '1', false);
update public.tasks t set
  tz = coalesce((select case lower(split_part(p.email, '@', 1))
                          when 'isabel' then 'America/Bahia'
                          when 'felipe' then 'Europe/Madrid'
                          else 'America/Edmonton' end
                   from public.profiles p where p.id = coalesce(t.created_by, t.owner_id)), 'America/Edmonton')
where t.tz = '';
update public.tasks set start_at = ((due_date::text || ' ' || due_time)::timestamp at time zone tz)
where start_at is null and due_time ~ '^\d{2}:\d{2}$';
update public.tasks set duration_min = case when stage = 'r3' then 30 else 60 end
where kind = 'reuniao' and duration_min is null;
-- reuniões abertas de hoje em diante entram no calendário na primeira sincronização
update public.tasks set cal_sync = true,
  cal_status = case when not done and due_date >= current_date and cal_status = 'none' then 'pending' else cal_status end,
  cal_local_at = coalesce(cal_local_at, now())
where kind = 'reuniao' and not cal_sync;
select set_config('crm.migrating', '', false);

-- --- tokens OAuth (um por pessoa) — só o backend (service role) lê e escreve -------
create table if not exists public.zoho_connections (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  zoho_email text not null default '',
  accounts_server text not null,                 -- ex.: https://accounts.zohocloud.ca (devolvido pelo callback)
  location text not null default '',             -- ex.: ca
  api_base text not null default '',             -- base da API do Calendar que respondeu no teste
  auth_scheme text not null default '',          -- 'Zoho-oauthtoken' ou 'Bearer' (o que funcionou)
  refresh_token text not null,
  access_token text,
  access_expires_at timestamptz,
  calendar_uid text,                             -- uid do Femik Planning visto por esta conta
  connected_at timestamptz not null default now(),
  last_error text not null default ''
);
alter table public.zoho_connections enable row level security;
revoke all on public.zoho_connections from anon, authenticated;

-- --- configuração do calendário global e estado da sincronização (linha única) ----
create table if not exists public.calendar_settings (
  id integer primary key default 1 check (id = 1),
  calendar_uid text,                             -- uid do "Femik Planning" (nunca o nome)
  calendar_name text not null default 'Femik Planning',
  owner_user_id uuid references public.profiles (id) on delete set null,  -- conta usada na sincronização automática
  api_base text not null default '',
  last_sync_at timestamptz,
  last_sync_ok boolean,
  last_sync_message text not null default '',
  sync_lock_until timestamptz,
  updated_at timestamptz not null default now()
);
insert into public.calendar_settings (id) values (1) on conflict (id) do nothing;
alter table public.calendar_settings enable row level security;
drop policy if exists crm_select on public.calendar_settings;
create policy crm_select on public.calendar_settings for select to authenticated using (public.crm_role() is not null);
revoke insert, update, delete on public.calendar_settings from anon, authenticated;
grant select on public.calendar_settings to authenticated;

-- --- espelho dos eventos do Femik Planning -----------------------------------------
-- id = uid do evento no Zoho. task_id preenchido = evento do CRM; vazio = evento "externo".
create table if not exists public.zoho_events (
  id text primary key,
  title text not null default '',
  description text not null default '',
  all_day boolean not null default false,
  start_at timestamptz, end_at timestamptz,      -- eventos com hora
  start_date date, end_date date,                -- eventos de dia inteiro
  tz text not null default '',
  etag text, modified_at timestamptz,
  organizer text not null default '',
  recurring boolean not null default false,
  task_id uuid references public.tasks (id) on delete set null,
  lead_id uuid references public.leads (id) on delete set null,
  seen_at timestamptz not null default now()
);
create index if not exists zoho_events_start_idx on public.zoho_events (start_at);
alter table public.zoho_events enable row level security;
drop policy if exists crm_select on public.zoho_events;
create policy crm_select on public.zoho_events for select to authenticated using (public.crm_role() is not null);
revoke insert, update, delete on public.zoho_events from anon, authenticated;
grant select on public.zoho_events to authenticated;

-- --- tempo real -------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['zoho_events', 'calendar_settings'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- --- permissões do backend (service_role) nas tabelas novas -------------------------
-- Alguns projetos não dão estas permissões automaticamente às tabelas novas; sem elas a
-- Edge Function não consegue ler nem gravar a ligação ao Zoho.
grant select, insert, update, delete on public.zoho_connections, public.calendar_settings, public.zoho_events to service_role;
