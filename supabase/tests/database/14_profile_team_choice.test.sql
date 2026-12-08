-- Chosen coach and pet in the account_settings aggregate: defaults, apply, range checks, older clients without the
-- keys keep the choice, no direct column write, and privacy: the choice lives in owner-only user_settings, so
-- another account cannot read it, not even with an approved follow of a public profile.
begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

insert into auth.users (id, email) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'a@test.local'),
  ('bbbbbbbb-0000-4000-8000-000000000002', 'b@test.local'),
  ('cccccccc-0000-4000-8000-000000000003', 'p@test.local'),
  ('dddddddd-0000-4000-8000-000000000004', 'x@test.local');

create function pg_temp.op(p_op text, p_base int, p_extra jsonb) returns jsonb
language sql as $$
  select jsonb_build_object('opId', p_op, 'aggregateType', 'account_settings',
    'aggregateId', 'aaaaaaaa-0000-4000-8000-000000000001', 'action', 'upsert', 'baseRevision', p_base,
    'doc', jsonb_build_object('id', 'aaaaaaaa-0000-4000-8000-000000000001', 'displayName', 'Alice',
      'visibility', 'private', 'weightUnit', 'kg', 'lengthUnit', 'cm', 'timezone', 'UTC', 'weeklyGoals', '[]'::jsonb)
      || p_extra)
$$;
create function pg_temp.as_user(p_id text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true)
$$;
-- Runs with the caller's role, so RLS applies.
create function pg_temp.team(p_id uuid) returns smallint[] language sql as $$
  select array[coach_who, pet_who] from public.user_settings where owner_id = p_id
$$;
grant execute on all functions in schema pg_temp to authenticated;

select hasnt_column('public', 'profiles', 'coach_who', 'profiles (readable by other accounts) has no coach_who');
select hasnt_column('public', 'profiles', 'pet_who', 'profiles (readable by other accounts) has no pet_who');

select pg_temp.as_user('aaaaaaaa-0000-4000-8000-000000000001');
set local role authenticated;
select public.complete_onboarding('alice', 'Alice', 'kg', 'cm', 'UTC', 3::smallint);

select is(pg_temp.team('aaaaaaaa-0000-4000-8000-000000000001'), array[0, 0]::smallint[], 'new accounts start with Marco and Roco');

select is(public.sync_push(pg_temp.op('a1000000-0000-4000-8000-000000000001', 2, '{"coachWho":1,"petWho":2}')) ->> 'status',
  'applied', 'choosing Vale and Brote applies');
select is(pg_temp.team('aaaaaaaa-0000-4000-8000-000000000001'), array[1, 2]::smallint[], 'choice stored');
select is((select revision from public.user_settings where owner_id = 'aaaaaaaa-0000-4000-8000-000000000001'), 3, 'a team change bumps the aggregate revision');
select is(public.sync_pull(0, 500) -> 'changes' -> -1 -> 'doc' -> 'petWho', '2'::jsonb, 'the owner pulls the choice in account_settings');

select is(public.sync_push(pg_temp.op('a1000000-0000-4000-8000-000000000002', 3, '{"coachWho":3,"petWho":0}')) ->> 'code',
  'invalid_doc', 'an unknown coach is rejected');

-- An operation queued by an older app version (no coachWho/petWho) keeps the choice.
select public.sync_push(pg_temp.op('a1000000-0000-4000-8000-000000000003', 3, '{"displayName":"Ali"}'));
select is(pg_temp.team('aaaaaaaa-0000-4000-8000-000000000001'), array[1, 2]::smallint[], 'older documents keep the choice');

select throws_ok($$ update public.user_settings set pet_who = 0 $$, '42501', null, 'no direct update of the choice');
select throws_ok($$ insert into public.user_settings (weight_unit, length_unit, timezone, coach_who)
  values ('kg', 'cm', 'UTC', 2) $$, '42501', null, 'no direct insert of the choice');

-- B follows A (approved) and A's profile is public: B still cannot read A's choice.
reset role;
update public.profiles set visibility = 'public' where id = 'aaaaaaaa-0000-4000-8000-000000000001';
select pg_temp.as_user('bbbbbbbb-0000-4000-8000-000000000002');
set local role authenticated;
select public.complete_onboarding('bob', 'Bob', 'kg', 'cm', 'UTC', 3::smallint);
reset role;
insert into public.follows (requester_id, followee_id, status)
  values ('bbbbbbbb-0000-4000-8000-000000000002', 'aaaaaaaa-0000-4000-8000-000000000001', 'accepted');
select pg_temp.as_user('bbbbbbbb-0000-4000-8000-000000000002');
set local role authenticated;

select is((select count(*)::int from public.follows
            where requester_id = 'bbbbbbbb-0000-4000-8000-000000000002' and status = 'accepted'), 1,
  'B has an approved follow of A');
select is((select count(*)::int from public.profiles where id = 'aaaaaaaa-0000-4000-8000-000000000001'), 1,
  'B can read A''s profile row');
select is(pg_temp.team('aaaaaaaa-0000-4000-8000-000000000001'), null, 'B cannot read A''s coach_who or pet_who');
select is((select count(*)::int from jsonb_array_elements(public.sync_pull(0, 500) -> 'changes') e
            where e ->> 'aggregateId' = 'aaaaaaaa-0000-4000-8000-000000000001'), 0,
  'B''s pull never includes A''s account_settings');

-- Pending requester P and blocked account X (access matrix): none either.
reset role;
insert into public.follows (requester_id, followee_id, status)
  values ('cccccccc-0000-4000-8000-000000000003', 'aaaaaaaa-0000-4000-8000-000000000001', 'pending');
insert into public.blocks (blocker_id, blocked_id)
  values ('aaaaaaaa-0000-4000-8000-000000000001', 'dddddddd-0000-4000-8000-000000000004');
select pg_temp.as_user('cccccccc-0000-4000-8000-000000000003');
set local role authenticated;
select is(pg_temp.team('aaaaaaaa-0000-4000-8000-000000000001'), null, 'a pending requester cannot read the choice');
reset role;
select pg_temp.as_user('dddddddd-0000-4000-8000-000000000004');
set local role authenticated;
select is(pg_temp.team('aaaaaaaa-0000-4000-8000-000000000001'), null, 'a blocked account cannot read the choice');

select * from finish();
rollback;
