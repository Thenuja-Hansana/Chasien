-- Phase 11 slice 5: opening a domain-verification link is one transaction.
--
-- verify-room-email (the page an emailed link opens) used to make four
-- calls one after another as the service role: find the token, read the
-- Room, mark the request verified, write the membership. Tested on the
-- hosted project on 2026-12-01, reading it turned up two faults:
--
-- 1. The two writes were separate and neither's error was checked. If the
--    membership write failed, the page still said "You're verified! You've
--    joined ...", and the request was already marked verified, so the next
--    tap said "Already verified. You're a member": both untrue, with no way
--    forward except asking for a new email.
-- 2. The membership was written with role 'member' whatever was there. A
--    person who joined another way between the email and the tap, and was
--    made a moderator, lost the role.
--
-- confirm_room_email_verification() does the lookup, the checks and both
-- writes in one transaction: either both writes happen or neither does,
-- and an error reaches the Edge Function, which now says so instead of
-- claiming success. The request row is locked first, so two taps of the
-- same link can't both write. An existing membership keeps its role; only
-- join_state becomes 'approved'. One call instead of four also saves three
-- round trips on the page people wait for.
--
-- The checks are the ones the Edge Function made, in the same order, with
-- the same reasoning (20260916150000 for why the domain is checked again
-- here and not only when the email is sent).
--
-- Not an endpoint: execute is revoked from the app's roles, like
-- hit_rate_limit(). The service role keeps it, which is how the Edge
-- Function calls it. Outcomes, one row:
--   invalid   no request has this token
--   mismatch  the Room isn't domain-verified any more, or its domain
--             changed since the email was sent
--   already   this link was used before
--   expired   past expires_at
--   joined    verified now, and a member
create function confirm_room_email_verification(p_token text)
returns table (outcome text, room_name text)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_request room_email_verifications%rowtype;
  v_room rooms%rowtype;
begin
  select * into v_request from room_email_verifications where token = p_token for update;
  if not found then
    return query select 'invalid'::text, null::text;
    return;
  end if;

  select * into v_room from rooms where id = v_request.room_id;
  if not found
     or v_room.visibility <> 'domain_verified'
     or v_room.required_email_domain is null
     or split_part(lower(trim(v_request.email)), '@', 2) <> lower(v_room.required_email_domain) then
    return query select 'mismatch'::text, null::text;
    return;
  end if;

  if v_request.verified_at is not null then
    return query select 'already'::text, v_room.name;
    return;
  end if;
  if v_request.expires_at < now() then
    return query select 'expired'::text, v_room.name;
    return;
  end if;

  update room_email_verifications set verified_at = now() where id = v_request.id;

  -- An approved membership fires sync_channel_participants_on_membership_change
  -- (the Room's General channel) and sync_room_member_count, as every other
  -- way of joining does.
  insert into room_memberships (room_id, user_id, role, join_state)
  values (v_request.room_id, v_request.user_id, 'member', 'approved')
  on conflict (room_id, user_id) do update set join_state = 'approved';

  return query select 'joined'::text, v_room.name;
end;
$$;

revoke execute on function confirm_room_email_verification(text) from public, anon, authenticated;
