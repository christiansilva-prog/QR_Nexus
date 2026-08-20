create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text,
  email text,
  created_at timestamptz not null default now()
);

create table if not exists public.qr_codes (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  url text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.site_visits (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users(id) on delete set null,
  visited_at timestamptz not null default now()
);

create table if not exists public.messages (
  id bigint generated always as identity primary key,
  room_id text not null default '123',
  user_id uuid not null references auth.users(id) on delete cascade,
  content text not null,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.qr_codes enable row level security;
alter table public.site_visits enable row level security;
alter table public.messages enable row level security;

drop policy if exists "profiles_select_own" on public.profiles;
drop policy if exists "profiles_insert_own" on public.profiles;
drop policy if exists "qr_select_own" on public.qr_codes;
drop policy if exists "qr_insert_own" on public.qr_codes;
drop policy if exists "visits_insert_own" on public.site_visits;
drop policy if exists "visits_select_own" on public.site_visits;
drop policy if exists "messages_select_own" on public.messages;
drop policy if exists "messages_insert_own" on public.messages;

create policy "profiles_select_own" on public.profiles for select to authenticated using (auth.uid() = id);
create policy "profiles_insert_own" on public.profiles for insert to authenticated with check (auth.uid() = id);
create policy "qr_select_own" on public.qr_codes for select to authenticated using (auth.uid() = user_id);
create policy "qr_insert_own" on public.qr_codes for insert to authenticated with check (auth.uid() = user_id);
create policy "visits_insert_own" on public.site_visits for insert to authenticated with check (auth.uid() = user_id);
create policy "visits_select_own" on public.site_visits for select to authenticated using (auth.uid() = user_id);
create policy "messages_select_own" on public.messages for select to authenticated using (auth.uid() = user_id);
create policy "messages_insert_own" on public.messages for insert to authenticated with check (auth.uid() = user_id);

create or replace function public.get_user_count()
returns bigint
language sql
security definer
set search_path = public
as $$
  select count(*) from public.profiles;
$$;

revoke all on function public.get_user_count() from public;
grant execute on function public.get_user_count() to authenticated;

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'messages'
  ) then
    alter publication supabase_realtime add table public.messages;
  end if;
end
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, name, email)
  values (new.id, new.raw_user_meta_data->>'name', new.email);
  return new;
end;
$$;

insert into public.profiles (id, name, email, created_at)
select
  id,
  raw_user_meta_data->>'name',
  email,
  created_at
from auth.users
on conflict (id) do update
set name = excluded.name,
    email = excluded.email;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.handle_new_user();
