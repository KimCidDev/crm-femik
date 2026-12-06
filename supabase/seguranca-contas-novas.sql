-- =============================================================================
-- CRM FEMIK — segurança: contas novas nascem sem acesso (5 dez 2026)
-- Corrige o achado C1 do relatório "Segurança 101". Rode uma vez no SQL Editor.
-- Antes: toda conta criada no Supabase virava "Equipe" (comercial) com acesso a tudo.
-- Agora: nasce inativa; o Kim ativa em Equipe → editar → "Acesso ativo".
-- =============================================================================
-- perfil automático para cada novo usuário: o Kim vira administrador; qualquer outra conta
-- nasce SEM ACESSO (inativa) até o Kim ativá-la em Equipe — negar por padrão.
-- (Além disso, desligue "Allow new users to sign up" no Supabase e convide pelo painel.)
create or replace function public.crm_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare is_admin boolean := lower(coalesce(new.email, '')) = public.crm_admin_email();
begin
  insert into public.profiles (id, email, name, role, active)
  values (
    new.id, coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'name', initcap(split_part(coalesce(new.email, ''), '@', 1))),
    case when is_admin then 'admin' else 'comercial' end,
    is_admin
  )
  on conflict (id) do nothing;
  return new;
end $$;

-- Contas que já existem: lista para conferir (devem ser só Kim, Isabel e Felipe)
select p.email, p.role, p.active, u.created_at, u.last_sign_in_at
  from public.profiles p join auth.users u on u.id = p.id
 order by u.created_at;
