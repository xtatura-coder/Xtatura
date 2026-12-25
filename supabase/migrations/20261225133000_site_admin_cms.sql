-- Xtatura CMS/admin: additive schema; does not modify or delete existing business data.
create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  role text not null check (role in ('super_admin', 'admin')),
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null
);

create table if not exists public.site_content (
  slug text primary key check (slug ~ '^[a-z0-9][a-z0-9._/-]{0,119}$'),
  content jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);

alter table public.admin_users enable row level security;
alter table public.site_content enable row level security;

create or replace function public.is_site_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.admin_users au
    where au.user_id = (select auth.uid())
      and au.role in ('super_admin', 'admin')
  );
$$;

create or replace function public.is_site_super_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.admin_users au
    where au.user_id = (select auth.uid())
      and au.role = 'super_admin'
  );
$$;

grant execute on function public.is_site_admin() to anon, authenticated;
grant execute on function public.is_site_super_admin() to authenticated;

drop policy if exists "Admins may read admin directory" on public.admin_users;
create policy "Admins may read admin directory"
  on public.admin_users for select to authenticated
  using (public.is_site_admin() or user_id = (select auth.uid()));

drop policy if exists "Super admins may add admins" on public.admin_users;
create policy "Super admins may add admins"
  on public.admin_users for insert to authenticated
  with check (public.is_site_super_admin());

drop policy if exists "Super admins may update admins" on public.admin_users;
create policy "Super admins may update admins"
  on public.admin_users for update to authenticated
  using (public.is_site_super_admin())
  with check (public.is_site_super_admin());

drop policy if exists "Super admins may remove admins" on public.admin_users;
create policy "Super admins may remove admins"
  on public.admin_users for delete to authenticated
  using (public.is_site_super_admin() and role <> 'super_admin');

grant select, insert, update, delete on public.admin_users to authenticated;

-- Public content is intentionally readable without a session; writes require an admin JWT.
drop policy if exists "Public may read site content" on public.site_content;
create policy "Public may read site content"
  on public.site_content for select to anon, authenticated using (true);
drop policy if exists "Admins may insert site content" on public.site_content;
create policy "Admins may insert site content"
  on public.site_content for insert to authenticated with check (public.is_site_admin());
drop policy if exists "Admins may update site content" on public.site_content;
create policy "Admins may update site content"
  on public.site_content for update to authenticated
  using (public.is_site_admin()) with check (public.is_site_admin());
drop policy if exists "Admins may delete site content" on public.site_content;
create policy "Admins may delete site content"
  on public.site_content for delete to authenticated using (public.is_site_admin());
grant select on public.site_content to anon, authenticated;
grant insert, update, delete on public.site_content to authenticated;

create or replace function public.bootstrap_xtatura_super_admin()
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  current_id uuid := auth.uid();
  current_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  verified text := coalesce(auth.jwt() ->> 'email_verified', 'false');
begin
  if current_id is null or current_email <> 'xtatura@gmail.com' or verified <> 'true' then
    raise exception 'A conta autenticada e verificada não está autorizada para o bootstrap.' using errcode = '42501';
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

-- A public media bucket serves only uploaded marketing assets. Database RLS still gates every write.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'site-media', 'site-media', true, 209715200,
  array['image/jpeg','image/png','image/webp','image/avif','video/mp4','video/webm','application/pdf']
)
on conflict (id) do nothing;

drop policy if exists "Site admins upload site media" on storage.objects;
create policy "Site admins upload site media"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'site-media' and public.is_site_admin());
drop policy if exists "Site admins update site media" on storage.objects;
create policy "Site admins update site media"
  on storage.objects for update to authenticated
  using (bucket_id = 'site-media' and public.is_site_admin())
  with check (bucket_id = 'site-media' and public.is_site_admin());
drop policy if exists "Site admins delete site media" on storage.objects;
create policy "Site admins delete site media"
  on storage.objects for delete to authenticated
  using (bucket_id = 'site-media' and public.is_site_admin());

-- Store settings are readable by the public site but writable only by the Super Admin.
create table if not exists public.site_settings (
  id integer primary key check (id = 1),
  settings jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);
alter table public.site_settings enable row level security;
drop policy if exists "Public may read public store settings" on public.site_settings;
create policy "Public may read public store settings"
  on public.site_settings for select to anon, authenticated using (true);
drop policy if exists "Super Admin manages store settings" on public.site_settings;
create policy "Super Admin manages store settings"
  on public.site_settings for all to authenticated
  using (public.is_site_super_admin())
  with check (public.is_site_super_admin());
grant select on public.site_settings to anon, authenticated;
grant insert, update, delete on public.site_settings to authenticated;

-- Enforce exactly one Super Admin even under concurrent bootstrap attempts.
create unique index if not exists admin_users_single_super_admin_idx
  on public.admin_users (role) where role = 'super_admin';

-- Storage listing is authenticated and restricted to site administrators.
drop policy if exists "Site admins list site media" on storage.objects;
create policy "Site admins list site media"
  on storage.objects for select to authenticated
  using (bucket_id = 'site-media' and public.is_site_admin());
