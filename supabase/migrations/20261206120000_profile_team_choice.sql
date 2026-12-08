-- Chosen coach and pet ("Tu equipo", cream and sage redesign). Private to the owner: they live in user_settings
-- (owner-only RLS), never in profiles, which every signed-in user can read. Coach data is private (HANDOFF rule 4)
-- and other people's posts show no pet, so nobody else needs them. Part of the account_settings sync aggregate,
-- so the choice works offline and follows the account.
-- 0 Marco / Roco, 1 Vale / Toby, 2 Don Toño / Brote. Changing them never touches level or XP.

alter table public.user_settings
  add column coach_who smallint not null default 0 constraint user_settings_coach_who_range check (coach_who between 0 and 2),
  add column pet_who smallint not null default 0 constraint user_settings_pet_who_range check (pet_who between 0 and 2);

-- Written only through sync_push (apply_account_settings). The update grant is column-level and does not include
-- them; the table-wide insert grant is narrowed to the columns that existed before, so onboarding cannot set them.
revoke insert on public.user_settings from authenticated;
grant insert (owner_id, weight_unit, length_unit, timezone, created_at, updated_at, revision)
  on public.user_settings to authenticated;

drop trigger user_settings_account_settings_changed on public.user_settings;
create trigger user_settings_account_settings_changed
  after update of weight_unit, length_unit, timezone, coach_who, pet_who on public.user_settings
  for each row when ((old.weight_unit, old.length_unit, old.timezone, old.coach_who, old.pet_who)
                     is distinct from (new.weight_unit, new.length_unit, new.timezone, new.coach_who, new.pet_who))
  execute function private.account_settings_changed('owner_id');

-- Same as 20261125180000 plus coachWho/petWho in account_settings.
create or replace function private.aggregate_doc(p_type text, p_id uuid) returns jsonb
language sql stable set search_path = '' as $$
  select case p_type
    when 'custom_exercise' then (select doc from public.custom_exercises where id = p_id and not deleted)
    when 'routine' then (select doc from public.routines where id = p_id and not deleted)
    when 'program' then (select doc from public.programs where id = p_id and not deleted)
    when 'session' then (select doc from public.sessions where id = p_id and not deleted)
    when 'body_weight' then (
      select jsonb_build_object('id', id, 'measuredAt', measured_at, 'weightGrams', weight_grams)
        from public.body_weight_entries where id = p_id and not deleted)
    when 'account_settings' then (
      select jsonb_build_object('id', p.id, 'displayName', p.display_name, 'visibility', p.visibility,
          'coachWho', s.coach_who, 'petWho', s.pet_who,
          'weightUnit', s.weight_unit, 'lengthUnit', s.length_unit, 'timezone', s.timezone,
          'weeklyGoals', coalesce((
            select jsonb_agg(jsonb_build_object('effectiveWeek', g.effective_week, 'targetDays', g.target_days,
                     'timezone', g.timezone) order by g.effective_week)
              from public.weekly_goals g where g.owner_id = p.id), '[]'::jsonb))
        from public.profiles p join public.user_settings s on s.owner_id = p.id
       where p.id = p_id)
  end
$$;

-- Same as 20261125180000 plus optional coachWho/petWho.
create or replace function private.apply_account_settings(
  p_owner uuid, p_op_id uuid, p_id uuid, p_action text, p_base int, d jsonb
) returns jsonb
language plpgsql set search_path = '' as $$
declare
  cur_rev int;
  v_name text;
  v_visibility public.profile_visibility;
  v_weight public.weight_unit;
  v_length public.length_unit;
  v_tz text;
  v_goals jsonb;
  v_goal jsonb;
  v_from date;
  v_target int;
  v_latest int;
  v_week date;
  v_before jsonb;
  v_coach smallint;
  v_pet smallint;
begin
  if p_id <> p_owner then
    perform private.reject('forbidden', 'account settings belong to the signed-in account');
  end if;
  if p_action <> 'upsert' then
    perform private.fail('op.action', 'account_settings only supports upsert');
  end if;
  select revision into cur_rev from public.user_settings where owner_id = p_owner for update;
  if cur_rev is null or not exists (select 1 from public.profiles where id = p_owner) then
    perform private.reject('not_onboarded', 'complete onboarding first');
  end if;
  if p_base is distinct from cur_rev then
    return jsonb_build_object('status', 'conflict', 'opId', p_op_id, 'serverRevision', cur_rev,
      'serverDeleted', false, 'serverDoc', private.aggregate_doc('account_settings', p_owner));
  end if;

  -- coachWho/petWho are optional so operations queued by older app versions still apply (they keep the choice).
  if d ? 'coachWho' or d ? 'petWho' then
    perform private.check_keys(d, 'doc',
      array['id', 'displayName', 'visibility', 'weightUnit', 'lengthUnit', 'timezone', 'weeklyGoals', 'coachWho', 'petWho']);
    v_coach := private.get_int(d, 'coachWho', 'doc', 0, 2);
    v_pet := private.get_int(d, 'petWho', 'doc', 0, 2);
  else
    perform private.check_keys(d, 'doc',
      array['id', 'displayName', 'visibility', 'weightUnit', 'lengthUnit', 'timezone', 'weeklyGoals']);
  end if;
  if (d ->> 'id') is distinct from p_id::text then
    perform private.fail('doc.id', 'must equal aggregateId');
  end if;
  v_name := btrim(private.get_text(d, 'displayName', 'doc', 1, 50));
  v_visibility := private.get_enum(d, 'visibility', 'doc', array['public', 'private'])::public.profile_visibility;
  v_weight := private.get_enum(d, 'weightUnit', 'doc', array['kg', 'lb'])::public.weight_unit;
  v_length := private.get_enum(d, 'lengthUnit', 'doc', array['cm', 'ft_in'])::public.length_unit;
  v_tz := private.get_text(d, 'timezone', 'doc', 1, 64);
  if not public.is_valid_timezone(v_tz) then
    perform private.fail('doc.timezone', 'is not a known time zone');
  end if;
  v_goals := private.get_array(d, 'weeklyGoals', 'doc', 0, 1000);
  if jsonb_array_length(v_goals) > 0 then
    v_goal := v_goals -> -1;
    perform private.check_keys(v_goal, 'doc.weeklyGoals[-1]', array['effectiveWeek', 'targetDays', 'timezone']);
    v_from := private.get_date(v_goal, 'effectiveWeek', 'doc.weeklyGoals[-1]');
    v_target := private.get_int(v_goal, 'targetDays', 'doc.weeklyGoals[-1]', 1, 7);
    perform private.get_text(v_goal, 'timezone', 'doc.weeklyGoals[-1]', 1, 64);
  end if;

  v_before := private.aggregate_doc('account_settings', p_owner);
  perform set_config('app.account_settings_batch', 'on', true);
  update public.profiles set display_name = v_name, visibility = v_visibility
   where id = p_owner and (display_name, visibility) is distinct from (v_name, v_visibility);
  -- A timezone change fires carry_goal_timezone (applies from the next week boundary).
  update public.user_settings set weight_unit = v_weight, length_unit = v_length, timezone = v_tz,
         coach_who = coalesce(v_coach, coach_who), pet_who = coalesce(v_pet, pet_who)
   where owner_id = p_owner
     and (weight_unit, length_unit, timezone, coach_who, pet_who)
         is distinct from (v_weight, v_length, v_tz, coalesce(v_coach, coach_who), coalesce(v_pet, pet_who));

  if v_target is not null then
    select g.target_days into v_latest from public.weekly_goals g
     where g.owner_id = p_owner order by g.effective_week desc limit 1;
    if v_latest is distinct from v_target then
      -- Never the current or a past week, even when the edit was queued offline weeks ago.
      v_week := greatest(date_trunc('week', v_from)::date, public.week_start(now(), v_tz) + 7);
      insert into public.weekly_goals (owner_id, effective_week, target_days, timezone)
      values (p_owner, v_week, v_target, v_tz)
      on conflict (owner_id, effective_week) do update set target_days = excluded.target_days;
      -- Later scheduled rows (e.g. a timezone carry) follow the newest wish.
      update public.weekly_goals set target_days = v_target
       where owner_id = p_owner and effective_week > v_week and target_days <> v_target;
    end if;
  end if;

  perform set_config('app.account_settings_batch', '', true);
  if private.aggregate_doc('account_settings', p_owner) is distinct from v_before then
    cur_rev := cur_rev + 1;
    update public.user_settings set revision = cur_rev where owner_id = p_owner;
    perform private.log_change(p_owner, 'account_settings', p_owner, cur_rev, false);
  end if;
  return private.applied(p_op_id, cur_rev, false);
end $$;

revoke execute on function private.apply_account_settings(uuid, uuid, uuid, text, int, jsonb) from public;
