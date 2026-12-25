-- Base Supabase de RL Manager : tables, règles d'accès et suppression de compte.
-- À coller dans Supabase > SQL Editor > New query, puis Run. Le script peut être relancé sans risque : il ne supprime
-- aucune donnée. Il remplace seulement les règles d'accès qui portent les noms ci-dessous.

-- 1. Carrière en cours : une ligne par compte (table déjà en place).
create table if not exists public.saves (
  user_id uuid primary key references auth.users (id) on delete cascade,
  state jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.saves enable row level security;
drop policy if exists "saves: own row" on public.saves;
create policy "saves: own row" on public.saves for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- 2. Autres carrières et copies automatiques (écran « Mes carrières »).
create table if not exists public.save_slots (
  user_id uuid not null references auth.users (id) on delete cascade,
  slot text not null check (char_length(slot) <= 80),
  info jsonb not null default '{}'::jsonb,
  state jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, slot)
);
alter table public.save_slots enable row level security;
drop policy if exists "save_slots: own rows" on public.save_slots;
create policy "save_slots: own rows" on public.save_slots for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- 3. Suppression de compte depuis le jeu : efface l'utilisateur connecté, et ses sauvegardes avec lui.
create or replace function public.delete_my_account() returns void
  language sql security definer set search_path = ''
  as $$ delete from auth.users where id = (select auth.uid()); $$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- 4. Contrôle : les règles en place. Une règle d'un autre nom qui ouvre plus largement ces tables serait à supprimer.
select tablename, policyname, cmd, roles, qual, with_check from pg_policies where tablename in ('saves', 'save_slots');
