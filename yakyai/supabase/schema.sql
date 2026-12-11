-- Yakyai: one shared public graph. Run in Supabase SQL Editor.
create extension if not exists pgcrypto;

create table if not exists public.nodes (
  id uuid primary key default gen_random_uuid(),
  label text not null check (char_length(trim(label)) between 1 and 120),
  description text not null default '' check (char_length(description) <= 2000),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  status text not null default 'active' check (status in ('active','pending','disputed','archived'))
);
create unique index if not exists nodes_label_unique_ci on public.nodes (lower(trim(label)));
create table if not exists public.edges (
  id uuid primary key default gen_random_uuid(),
  source_id uuid not null references public.nodes(id) on delete restrict,
  target_id uuid not null references public.nodes(id) on delete restrict,
  relationship text not null check (char_length(trim(relationship)) between 1 and 100),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  status text not null default 'active' check (status in ('active','pending','disputed','archived')),
  constraint edges_no_self_link check (source_id <> target_id)
);
create unique index if not exists edges_relationship_unique on public.edges (source_id,target_id,lower(trim(relationship)));
create index if not exists edges_source_idx on public.edges (source_id);
create index if not exists edges_target_idx on public.edges (target_id);

alter table public.nodes enable row level security;
alter table public.edges enable row level security;
revoke all on table public.nodes from anon, authenticated;
revoke all on table public.edges from anon, authenticated;
grant select on table public.nodes to anon, authenticated;
grant select on table public.edges to anon, authenticated;
grant insert (label,description,status) on public.nodes to anon, authenticated;
grant insert (source_id,target_id,relationship,status) on public.edges to anon, authenticated;

drop policy if exists "Anyone can read active nodes" on public.nodes;
create policy "Anyone can read active nodes" on public.nodes for select to anon,authenticated using (status='active');
drop policy if exists "Anyone can add active nodes anonymously" on public.nodes;
create policy "Anyone can add active nodes anonymously" on public.nodes for insert to anon,authenticated with check (created_by is null and status='active');
drop policy if exists "Anyone can read active edges" on public.edges;
create policy "Anyone can read active edges" on public.edges for select to anon,authenticated using (status='active' and exists(select 1 from public.nodes n where n.id=source_id and n.status='active') and exists(select 1 from public.nodes n where n.id=target_id and n.status='active'));
drop policy if exists "Anyone can add active edges anonymously" on public.edges;
create policy "Anyone can add active edges anonymously" on public.edges for insert to anon,authenticated with check (created_by is null and status='active' and source_id<>target_id and exists(select 1 from public.nodes n where n.id=source_id and n.status='active') and exists(select 1 from public.nodes n where n.id=target_id and n.status='active'));

-- Enable Realtime for shared updates, only if the tables are not already included.
do $$ begin
  if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='nodes') then execute 'alter publication supabase_realtime add table public.nodes'; end if;
  if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='edges') then execute 'alter publication supabase_realtime add table public.edges'; end if;
end $$;

-- Prototype warning: public anonymous inserts can be spammed. Before a wide public launch,
-- revoke direct INSERT and route contributions through a server-side Edge Function with
-- validation, rate limiting, CAPTCHA/abuse controls, and reporting/moderation.
