-- Chosen coach and pet in the account_settings aggregate: defaults, apply, range checks, older clients without the
-- keys keep the choice, and no direct column write.
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

insert into auth.users (id, email) values ('aaaaaaaa-0000-4000-8000-000000000001', 'a@test.local');

create function pg_temp.op(p_op text, p_base int, p_extra jsonb) returns jsonb
language sql as $$
  select jsonb_build_object('opId', p_op, 'aggregateType', 'account_settings',
    'aggregateId', 'aaaaaaaa-0000-4000-8000-000000000001', 'action', 'upsert', 'baseRevision', p_base,
    'doc', jsonb_build_object('id', 'aaaaaaaa-0000-4000-8000-000000000001', 'displayName', 'Alice',
      'visibility', 'private', 'weightUnit', 'kg', 'lengthUnit', 'cm', 'timezone', 'UTC', 'weeklyGoals', '[]'::jsonb)
      || p_extra)
$$;
grant execute on all functions in schema pg_temp to authenticated;

select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}', true);
set local role authenticated;
select public.complete_onboarding('alice', 'Alice', 'kg', 'cm', 'UTC', 3::smallint);

select is((select array[coach_who, pet_who] from public.profiles where id = 'aaaaaaaa-0000-4000-8000-000000000001'), array[0, 0]::smallint[], 'new accounts start with Marco and Roco');

select is(public.sync_push(pg_temp.op('a1000000-0000-4000-8000-000000000001', 2, '{"coachWho":1,"petWho":2}')) ->> 'status',
  'applied', 'choosing Vale and Brote applies');
select is((select array[coach_who, pet_who] from public.profiles where id = 'aaaaaaaa-0000-4000-8000-000000000001'), array[1, 2]::smallint[], 'choice stored');
select is((select revision from public.user_settings where owner_id = 'aaaaaaaa-0000-4000-8000-000000000001'), 3, 'a team change bumps the aggregate revision');

select is(public.sync_push(pg_temp.op('a1000000-0000-4000-8000-000000000002', 3, '{"coachWho":3,"petWho":0}')) ->> 'code',
  'invalid_doc', 'an unknown coach is rejected');

-- An operation queued by an older app version (no coachWho/petWho) keeps the choice.
select public.sync_push(pg_temp.op('a1000000-0000-4000-8000-000000000003', 3, '{"displayName":"Ali"}'));
select is((select array[coach_who, pet_who] from public.profiles where id = 'aaaaaaaa-0000-4000-8000-000000000001'), array[1, 2]::smallint[], 'older documents keep the choice');

select throws_ok($$ update public.profiles set pet_who = 0 $$, '42501', null, 'no direct write to the choice');

select * from finish();
rollback;
