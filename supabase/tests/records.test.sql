begin;
select plan(14);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'one@test.invalid'),
  ('22222222-2222-2222-2222-222222222222', 'two@test.invalid');

set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
select lives_ok($$insert into public.records (kind, id, rev, data) values ('workouts', 'w1', 1, '{"a":1}')$$, '자기 기록을 쓴다');
select lives_ok($$update public.records set rev = 2 where id = 'w1'$$, '자기 기록을 고친다');
select results_eq('select rev from public.records', array[2], '자기 기록을 읽는다');
select throws_ok('delete from public.records', '42501', null, '자기 기록도 지우지 못한다');
select throws_ok($$update public.records set user_id = '22222222-2222-2222-2222-222222222222'$$, '42501', null, '주인을 바꾸지 못한다');
select throws_ok($$insert into public.records (kind, id, rev, data) values ('other', 'x', 1, '{}')$$, '23514', null, '모르는 종류는 막는다');

set local request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';
select is_empty('select * from public.records', '남의 기록은 보이지 않는다');
select is_empty($$update public.records set rev = 99 where id = 'w1' returning 1$$, '남의 기록은 고쳐지지 않는다');
select throws_ok($$insert into public.records (user_id, kind, id, rev, data) values ('11111111-1111-1111-1111-111111111111', 'workouts', 'w1', 9, '{}')$$, '42501', null, '남의 이름으로 쓰지 못한다');
select throws_ok('select * from public.heartbeat', '42501', null, '로그인한 사용자는 확인용 표가 필요 없다');

set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select throws_ok('select * from public.records', '42501', null, '로그인 없이 읽지 못한다');
select throws_ok($$insert into public.records (kind, id, rev, data) values ('workouts', 'x', 1, '{}')$$, '42501', null, '로그인 없이 쓰지 못한다');
select lives_ok('select * from public.heartbeat', '확인용 표는 읽는다');
select throws_ok('insert into public.heartbeat values (1)', '42501', null, '확인용 표에 쓰지 못한다');

select * from finish();
rollback;
