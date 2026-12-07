-- =============================================================================
-- CRM FEMIK — Raio-X digital: código de acesso do lead e respostas do formulário (6 dez 2026)
-- Rode uma vez no SQL Editor do Supabase (pode rodar de novo sem estragar nada).
-- Depois: Settings → Data API → exponha as tabelas "lead_codes" e "form_responses".
--
--   leads.access_code  código ATUAL do lead (FMK-XXXX-YY), o que vai no convite
--   lead_codes         todos os códigos já emitidos (nunca se repetem; os antigos continuam
--                      a identificar o lead se ele responder com um código trocado)
--   form_responses     respostas do formulário femik.ca/form (coladas do e-mail ou, no
--                      futuro, recebidas pela Edge Function "raio-x")
-- =============================================================================

-- Mesma verificação do site (femik-site/form/code.js): FNV-1a 32 bits com o sal "femik-r2|".
create or replace function public.crm_code_valid(c text) returns boolean
language plpgsql immutable as $$
declare
  alph constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';  -- sem 0, O, 1, I
  body text; s text; h bigint := 2166136261; i int;
begin
  if c is null or c !~ '^FMK-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{2}$' then return false; end if;
  body := substr(c, 5, 4);
  s := 'femik-r2|' || body;
  for i in 1 .. length(s) loop
    h := h # ascii(substr(s, i, 1));
    h := (h * 16777619) & 4294967295;
  end loop;
  return substr(alph, (h % 32)::int + 1, 1) || substr(alph, ((h >> 5) % 32)::int + 1, 1) = substr(c, 10, 2);
end $$;

-- --- código atual no lead ----------------------------------------------------------
alter table public.leads add column if not exists access_code text;
alter table public.leads drop constraint if exists leads_access_code_check;
alter table public.leads add constraint leads_access_code_check check (access_code is null or public.crm_code_valid(access_code));
create unique index if not exists leads_access_code_key on public.leads (access_code) where access_code is not null;

-- --- todos os códigos emitidos ---------------------------------------------------------
create table if not exists public.lead_codes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (public.crm_code_valid(code)),
  lead_id uuid not null references public.leads (id) on delete cascade,
  active boolean not null default true,
  replaced_at timestamptz,
  created_at timestamptz not null default now(), created_by uuid,
  updated_at timestamptz not null default now(), updated_by uuid
);
create unique index if not exists lead_codes_one_active on public.lead_codes (lead_id) where active;
create index if not exists lead_codes_lead_idx on public.lead_codes (lead_id);

-- --- respostas do formulário -------------------------------------------------------------
create table if not exists public.form_responses (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid references public.leads (id) on delete set null,   -- null = ainda não ligada a um lead
  code text not null default '',
  origin text not null default 'lead' check (origin in ('lead', 'site')),
  lang text not null default 'pt',
  answers jsonb not null default '{}'::jsonb,
  skipped jsonb not null default '[]'::jsonb,      -- perguntas que a pessoa pulou
  evaluation jsonb not null default '{}'::jsonb,   -- avaliação enviada pelo site (guardada como veio)
  temperature int,                                -- resumo para listas e filtros
  temp_label text default '',
  company text default '',                        -- empresa informada no formulário
  received_via text not null default 'manual' check (received_via in ('manual', 'edge')),
  payload_hash text not null unique,              -- impede importar o mesmo envio duas vezes
  created_at timestamptz not null default now(), created_by uuid,
  updated_at timestamptz not null default now(), updated_by uuid
);
alter table public.form_responses add column if not exists skipped jsonb not null default '[]'::jsonb;
create index if not exists form_responses_lead_idx on public.form_responses (lead_id);
create index if not exists form_responses_code_idx on public.form_responses (code);

-- carimbo e registro de alterações: os mesmos das outras tabelas
do $$
declare t text;
begin
  foreach t in array array['lead_codes', 'form_responses'] loop
    execute format('drop trigger if exists crm_stamp on public.%I', t);
    execute format('create trigger crm_stamp before insert or update on public.%I for each row execute function public.crm_stamp()', t);
    execute format('drop trigger if exists crm_audit on public.%I', t);
    execute format('create trigger crm_audit after insert or update or delete on public.%I for each row execute function public.crm_audit()', t);
    execute format('alter table public.%I enable row level security', t);
    -- ver: toda a equipe ativa · criar e alterar: Kim e Equipe · apagar: só o Kim
    execute format('drop policy if exists crm_select on public.%I', t);
    execute format('create policy crm_select on public.%I for select to authenticated using (public.crm_role() is not null)', t);
    execute format('drop policy if exists crm_insert on public.%I', t);
    execute format('create policy crm_insert on public.%I for insert to authenticated with check (public.crm_role() in (''admin'', ''comercial''))', t);
    execute format('drop policy if exists crm_update on public.%I', t);
    execute format('create policy crm_update on public.%I for update to authenticated using (public.crm_role() in (''admin'', ''comercial'')) with check (public.crm_role() in (''admin'', ''comercial''))', t);
    execute format('drop policy if exists crm_delete on public.%I', t);
    execute format('create policy crm_delete on public.%I for delete to authenticated using (public.crm_role() = ''admin'')', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);   -- a futura Edge Function
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
