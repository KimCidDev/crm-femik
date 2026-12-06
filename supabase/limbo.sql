-- =============================================================================
-- CRM FEMIK — Limbo de Leads (6 dez 2026)
-- Nova etapa "limbo": leads com potencial que não responderam, não mostraram
-- interesse agora ou não quiseram marcar data. Fica entre continuar e cancelar.
-- Rode uma vez no SQL Editor do Supabase (pode rodar de novo sem problema).
-- Não precisa expor nada no Data API: usa a mesma tabela "leads".
-- =============================================================================
alter table public.leads drop constraint if exists leads_stage_check;
alter table public.leads add constraint leads_stage_check check (stage in
  ('novo','apresentacao','followup','r3','form_r3','form_ok','escopo','r4','negociacao','decisao','ganho','execucao','posvenda','perdido','limbo'));
