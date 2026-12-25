-- Endurece bootstrap e protege o papel Super Admin contra auto-alteração/exclusão.
-- Apenas o primeiro registo confirmado para xtatura@gmail.com pode usar o bootstrap.
create or replace function public.bootstrap_xtatura_super_admin()
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  current_id uuid := auth.uid();
  confirmed_at timestamptz;
  current_email text;
begin
  if current_id is null then
    raise exception 'Sessão inválida.' using errcode = '42501';
  end if;
  select lower(u.email), u.email_confirmed_at
    into current_email, confirmed_at
    from auth.users u
    where u.id = current_id;
  if current_email <> 'xtatura@gmail.com' or confirmed_at is null then
    raise exception 'A conta autenticada e confirmada não está autorizada para o bootstrap.' using errcode = '42501';
  end if;
  if exists (select 1 from public.admin_users where role = 'super_admin') then
    raise exception 'O Super Admin já foi configurado.' using errcode = '23505';
  end if;
  insert into public.admin_users(user_id, email, role)
    values (current_id, current_email, 'super_admin');
  return jsonb_build_object('role', 'super_admin');
end;
$$;
revoke all on function public.bootstrap_xtatura_super_admin() from public, anon;
grant execute on function public.bootstrap_xtatura_super_admin() to authenticated;

-- Defense in depth: even a direct authenticated request cannot alter/delete the Super Admin.
create or replace function public.protect_site_super_admin()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.role = 'super_admin' then
    raise exception 'O papel Super Admin não pode ser alterado ou removido.' using errcode = '42501';
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;
revoke all on function public.protect_site_super_admin() from public, anon, authenticated;
drop trigger if exists protect_site_super_admin on public.admin_users;
create trigger protect_site_super_admin
  before update or delete on public.admin_users
  for each row execute function public.protect_site_super_admin();

-- Índices nas FKs criadas pela migração para reduzir custo de cascatas e consultas.
create index if not exists admin_users_created_by_idx on public.admin_users(created_by);
create index if not exists site_content_updated_by_idx on public.site_content(updated_by);
create index if not exists site_settings_updated_by_idx on public.site_settings(updated_by);
