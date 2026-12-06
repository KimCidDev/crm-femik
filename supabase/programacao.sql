-- =============================================================================
-- CRM FEMIK — Programação da Equipe (5 dez 2026)
-- Substitui a lista "Correrias da Semana" fixada no grupo do WhatsApp.
-- Rode uma vez no SQL Editor do Supabase (pode rodar de novo sem estragar nada).
-- Depois: Settings → Data API → exponha a tabela "team_items" (como as outras).
--
-- Colunas do quadro (status):
--   fazendo   = Fazendo     (trabalhando nisso)
--   proxima   = Próxima     (seja a minha próxima tarefa)
--   de_olho   = De olho     (atrasada, mas sei que preciso cuidar)
--   quem_pega = Quem pega?  (alguém pode assumir isso por mim?)
--   feito     = Feito       (concluída — aparece tachada)
-- =============================================================================

create table if not exists public.team_items (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) between 1 and 300),
  notes text not null default '',
  status text not null default 'proxima'
    check (status in ('fazendo', 'proxima', 'de_olho', 'quem_pega', 'feito')),
  owner_id uuid references public.profiles(id) on delete set null,   -- quem está com a tarefa
  lead_id uuid references public.leads(id) on delete set null,       -- opcional: tarefa ligada a um lead
  due_date date,                                                      -- opcional: prazo
  position double precision not null default 0,                       -- ordem dentro da coluna
  done_at timestamptz,
  created_at timestamptz not null default now(),
  created_by uuid,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
create index if not exists team_items_status_idx on public.team_items (status, position);

-- carimbo (quem criou / alterou) e registro de alterações: os mesmos das outras tabelas
drop trigger if exists crm_stamp on public.team_items;
create trigger crm_stamp before insert or update on public.team_items for each row execute function public.crm_stamp();
drop trigger if exists crm_audit on public.team_items;
create trigger crm_audit after insert or update or delete on public.team_items for each row execute function public.crm_audit();

-- segurança (RLS)
--   ver: toda a equipe ativa
--   criar: Kim e Equipe; quem é só leitura cria apenas para si
--   editar: Kim e Equipe; os outros só as próprias ou as que estão em "Quem pega?" (para assumir)
--   apagar: o Kim, ou quem criou o item
alter table public.team_items enable row level security;
drop policy if exists crm_select on public.team_items;
create policy crm_select on public.team_items for select to authenticated
  using (public.crm_role() is not null);
drop policy if exists crm_insert on public.team_items;
create policy crm_insert on public.team_items for insert to authenticated
  with check (public.crm_role() in ('admin', 'comercial') or (public.crm_role() is not null and owner_id = auth.uid()));
drop policy if exists crm_update on public.team_items;
create policy crm_update on public.team_items for update to authenticated
  using (public.crm_role() in ('admin', 'comercial') or (public.crm_role() is not null and (owner_id = auth.uid() or status = 'quem_pega')))
  with check (public.crm_role() in ('admin', 'comercial') or (public.crm_role() is not null and owner_id = auth.uid()));
drop policy if exists crm_delete on public.team_items;
create policy crm_delete on public.team_items for delete to authenticated
  using (public.crm_role() = 'admin' or (public.crm_role() is not null and created_by = auth.uid()));

revoke all on public.team_items from anon;
grant select, insert, update, delete on public.team_items to authenticated;

-- tempo real: todos veem as mudanças na hora
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'team_items') then
    alter publication supabase_realtime add table public.team_items;
  end if;
end $$;
