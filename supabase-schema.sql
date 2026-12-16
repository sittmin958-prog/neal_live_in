-- DeluluMumu Complete Schema
create extension if not exists pgcrypto;

do $$ begin create type public.account_role as enum ('admin','customer'); exception when duplicate_object then null; end $$;
do $$ begin create type public.account_status as enum ('active','suspended','closed'); exception when duplicate_object then null; end $$;
do $$ begin create type public.novel_visibility as enum ('public','private'); exception when duplicate_object then null; end $$;

create table if not exists public.profiles(
  id uuid primary key references auth.users(id) on delete cascade,
  email text unique,
  role public.account_role not null default 'customer',
  status public.account_status not null default 'active',
  novel_quota integer not null default 5 check(novel_quota >= 0),
  novels_created integer not null default 0 check(novels_created >= 0),
  gemini_api_key text,
  created_at timestamptz not null default now()
);

create table if not exists public.quota_history(
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  admin_id uuid references public.profiles(id) on delete set null,
  added_quota integer not null,
  previous_quota integer not null,
  new_quota integer not null,
  note text,
  created_at timestamptz not null default now()
);

create table if not exists public.libraries(
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.novels(
  id uuid primary key default gen_random_uuid(),
  author_id uuid references auth.users(id) on delete cascade,
  user_id uuid references auth.users(id) on delete cascade,
  title text not null,
  description text,
  visibility public.novel_visibility not null default 'private',
  is_public boolean not null default false,
  context_memory text not null default '',
  library_id uuid references public.libraries(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint novels_owner_sync check(author_id is not distinct from user_id),
  constraint novels_visibility_sync check(is_public = (visibility = 'public'))
);

create table if not exists public.term_locks(
  id uuid primary key default gen_random_uuid(),
  novel_id uuid not null references public.novels(id) on delete cascade,
  source_term text not null,
  target_term text not null,
  created_at timestamptz not null default now(),
  unique(novel_id, source_term)
);

create table if not exists public.translation_memory(
  id uuid primary key default gen_random_uuid(),
  novel_id uuid not null references public.novels(id) on delete cascade,
  source_text text not null,
  target_text text not null,
  approved boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.chapters(
  id uuid primary key default gen_random_uuid(),
  novel_id uuid not null references public.novels(id) on delete cascade,
  chapter_number integer not null check(chapter_number between 1 and 500),
  title text not null default '',
  source_text text not null default '',
  translated_text text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(novel_id, chapter_number)
);

create table if not exists public.chapter_versions(
  id uuid primary key default gen_random_uuid(),
  chapter_id uuid not null references public.chapters(id) on delete cascade,
  source_text text not null,
  translated_text text not null,
  label text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

create or replace function public.sync_novel_fields() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    new.author_id := coalesce(new.author_id, new.user_id, auth.uid());
    new.user_id := coalesce(new.user_id, new.author_id);
    if new.visibility is null then
      new.visibility := case when coalesce(new.is_public, false) then 'public'::public.novel_visibility else 'private'::public.novel_visibility end;
    end if;
    new.is_public := (new.visibility = 'public');
  else
    if new.author_id is distinct from old.author_id then new.user_id := new.author_id;
    elsif new.user_id is distinct from old.user_id then new.author_id := new.user_id; end if;
    if new.visibility is distinct from old.visibility then new.is_public := (new.visibility = 'public');
    elsif new.is_public is distinct from old.is_public then new.visibility := case when new.is_public then 'public'::public.novel_visibility else 'private'::public.novel_visibility end; end if;
  end if;
  return new;
end $$;

drop trigger if exists trg_sync_novel_fields on public.novels;
create trigger trg_sync_novel_fields before insert or update on public.novels for each row execute function public.sync_novel_fields();

create or replace function public.enforce_library_limit() returns trigger language plpgsql as $$
begin
  if (select count(*) from public.libraries where user_id = new.user_id) >= 20 then
    raise exception 'Maximum 20 libraries per user.';
  end if;
  return new;
end $$;

drop trigger if exists trg_library_limit on public.libraries;
create trigger trg_library_limit before insert on public.libraries for each row execute function public.enforce_library_limit();

create or replace function public.enforce_novel_quota() returns trigger language plpgsql security definer set search_path = public as $$
declare p public.profiles%rowtype;
begin
  if new.author_id is null then new.author_id := auth.uid(); new.user_id := new.author_id; end if;
  select * into p from public.profiles where id = new.author_id for update;
  if not found or p.status <> 'active' then raise exception 'Account is not active.'; end if;
  if p.role <> 'admin' and p.novels_created >= p.novel_quota then raise exception 'Novel quota exceeded.'; end if;
  update public.profiles set novels_created = novels_created + 1 where id = new.author_id;
  return new;
end $$;

drop trigger if exists trg_novel_quota on public.novels;
create trigger trg_novel_quota before insert on public.novels for each row execute function public.enforce_novel_quota();

create or replace function public.enforce_chapter_limit() returns trigger language plpgsql as $$
begin
  if (select count(*) from public.chapters where novel_id = new.novel_id) >= 500 then
    raise exception 'Maximum 500 chapters per novel.';
  end if;
  return new;
end $$;

drop trigger if exists trg_chapter_limit on public.chapters;
create trigger trg_chapter_limit before insert on public.chapters for each row execute function public.enforce_chapter_limit();

create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles(id, email, role, status, novel_quota)
  values(
    new.id,
    new.email,
    case when lower(new.email) = 'xixi510191@gmail.com' then 'admin'::public.account_role else 'customer'::public.account_role end,
    'active',
    case when lower(new.email) = 'xixi510191@gmail.com' then 999999 else 5 end
  )
  on conflict(id) do update set
    email = excluded.email,
    role = case when lower(excluded.email) = 'xixi510191@gmail.com' then 'admin'::public.account_role else public.profiles.role end,
    novel_quota = case when lower(excluded.email) = 'xixi510191@gmail.com' then 999999 else public.profiles.novel_quota end;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.quota_history enable row level security;
alter table public.libraries enable row level security;
alter table public.novels enable row level security;
alter table public.term_locks enable row level security;
alter table public.translation_memory enable row level security;
alter table public.chapters enable row level security;
alter table public.chapter_versions enable row level security;

create or replace function public.is_admin() returns boolean language sql security definer set search_path = public as $$
  select exists(select 1 from public.profiles where id = auth.uid() and role = 'admin' and status = 'active');
$$;

drop policy if exists profiles_authenticated_read on public.profiles;
drop policy if exists profiles_self_or_admin_read on public.profiles;
create policy profiles_self_or_admin_read on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_admin());

drop policy if exists profiles_owner_update on public.profiles;
create policy profiles_owner_update on public.profiles for update to authenticated
  using (id = auth.uid())
  with check (
    id = auth.uid()
    and role = (select p.role from public.profiles p where p.id = auth.uid())
    and status = (select p.status from public.profiles p where p.id = auth.uid())
    and novel_quota = (select p.novel_quota from public.profiles p where p.id = auth.uid())
    and novels_created = (select p.novels_created from public.profiles p where p.id = auth.uid())
  );

drop policy if exists quota_history_read on public.quota_history;
create policy quota_history_read on public.quota_history for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists libraries_owner_all on public.libraries;
create policy libraries_owner_all on public.libraries for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists novels_owner_all on public.novels;
create policy novels_owner_all on public.novels for all to authenticated
  using (author_id = auth.uid()) with check (author_id = auth.uid());

drop policy if exists novels_public_read on public.novels;
create policy novels_public_read on public.novels for select to authenticated
  using ((is_public = true or visibility = 'public') and exists(select 1 from public.profiles p where p.id = auth.uid() and p.status = 'active'));

drop policy if exists chapters_owner_all on public.chapters;
create policy chapters_owner_all on public.chapters for all to authenticated
  using (exists(select 1 from public.novels n where n.id = novel_id and n.author_id = auth.uid()))
  with check (exists(select 1 from public.novels n where n.id = novel_id and n.author_id = auth.uid()));

drop policy if exists chapters_public_read on public.chapters;
create policy chapters_public_read on public.chapters for select to authenticated
  using (
    exists(select 1 from public.novels n where n.id = novel_id and (n.is_public = true or n.visibility = 'public'))
    and exists(select 1 from public.profiles p where p.id = auth.uid() and p.status = 'active')
  );

drop policy if exists terms_owner_all on public.term_locks;
create policy terms_owner_all on public.term_locks for all to authenticated
  using (exists(select 1 from public.novels n where n.id = novel_id and n.author_id = auth.uid()))
  with check (exists(select 1 from public.novels n where n.id = novel_id and n.author_id = auth.uid()));

drop policy if exists memory_owner_all on public.translation_memory;
create policy memory_owner_all on public.translation_memory for all to authenticated
  using (exists(select 1 from public.novels n where n.id = novel_id and n.author_id = auth.uid()))
  with check (exists(select 1 from public.novels n where n.id = novel_id and n.author_id = auth.uid()));

drop policy if exists versions_owner_all on public.chapter_versions;
create policy versions_owner_all on public.chapter_versions for all to authenticated
  using (exists(select 1 from public.chapters c join public.novels n on n.id = c.novel_id where c.id = chapter_id and n.author_id = auth.uid()))
  with check (exists(select 1 from public.chapters c join public.novels n on n.id = c.novel_id where c.id = chapter_id and n.author_id = auth.uid()));

revoke all on all tables in schema public from anon;
grant usage on schema public to authenticated, service_role;
grant all on all tables in schema public to authenticated, service_role;
grant all on all sequences in schema public to authenticated, service_role;

notify pgrst, 'reload schema';
