-- 운동 기록 백업. 로그인한 본인의 기록만 읽고 쓴다. 지우는 권한은 아무에게도 없다.
create table public.records (
  user_id uuid not null default auth.uid() references auth.users (id),
  kind text not null check (kind in ('workouts', 'measures', 'settings')),
  id text not null,
  rev integer not null,
  deleted_at timestamptz,
  data jsonb not null,
  primary key (user_id, kind, id)
);
alter table public.records enable row level security;
revoke all on public.records from public, anon, authenticated;
grant select, insert, update on public.records to authenticated;
create policy own_select on public.records for select to authenticated
  using ((select auth.uid()) = user_id);
create policy own_insert on public.records for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy own_update on public.records for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- 무료 프로젝트가 멈추지 않게 매일 읽는 빈 표. 기록과 관계없다.
create table public.heartbeat (id integer primary key);
alter table public.heartbeat enable row level security;
revoke all on public.heartbeat from public, anon, authenticated;
grant select on public.heartbeat to anon;
create policy read_empty on public.heartbeat for select to anon using (true);
