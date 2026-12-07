-- Profile photos everywhere a person appears (Thenuja, 2026-12-07). Until
-- now only the profile screen showed someone's photo; every list drew the
-- first letter of their name. The app now reads profiles.avatar_url next
-- to the name wherever it embeds a profile, and <Avatar photoPath> signs it
-- (mobile/src/lib/avatars.ts). Two places read people through the database
-- instead of an embed, so they pass the photo path through too:
--
--   1. search_profiles(), the Search screen's people results;
--   2. my_inbox, for the other person in a DM (the Chats list and the
--      chat header).
--
-- Nothing becomes readable that wasn't: avatar_url is already in profiles'
-- column grant to authenticated (20261002130000), and a profile photo is
-- readable by anyone signed in (media_access(), 20261202120000). Both stay
-- SECURITY INVOKER, so they read profiles as the caller does.

-- ── 1. search_profiles ───────────────────────────────────────────────────
-- A new output column changes the return type, which CREATE OR REPLACE
-- can't do, so the function is dropped and created again. Dropping takes
-- its grant with it; the grant is given back below, as
-- 20261002100000_functions_closed_by_default.sql had it. The body is
-- 20260921100000_block_enforcement.sql's, with avatar_url added.
drop function search_profiles(text);

create function search_profiles(q text)
returns table (id uuid, handle text, name text, avatar_url text)
language sql
stable
set search_path = public
as $$
  select id, handle, name, avatar_url
  from profiles
  where id <> auth.uid()
    and (handle ilike '%' || q || '%' or name ilike '%' || q || '%')
    and not is_blocked_with(id)
  order by name
  limit 20;
$$;

revoke execute on function search_profiles(text) from public, anon;
grant execute on function search_profiles(text) to authenticated;

-- ── 2. my_inbox ──────────────────────────────────────────────────────────
-- Identical to 20260922100000_inbox_room_avatar.sql, the current
-- definition, plus the two DM people's photo paths at the end (CREATE OR
-- REPLACE VIEW can only add columns after the existing ones). Replacing a
-- view keeps its grants, so `grant select on my_inbox to authenticated`
-- still holds and covers the new columns.
create or replace view my_inbox
with (security_invoker = true)
as
select
  c.id as conversation_id,
  c.kind,
  c.room_id,
  c.name as channel_name,
  r.name as room_name,
  r.accent_color as room_accent_color,
  c.dm_user_a,
  c.dm_user_b,
  pa.handle as dm_user_a_handle,
  pa.name as dm_user_a_name,
  pb.handle as dm_user_b_handle,
  pb.name as dm_user_b_name,
  cp.muted,
  cp.pinned,
  cp.last_read_at,
  lm.id as last_message_id,
  lm.text as last_message_text,
  lm.image_url as last_message_image_url,
  lm.voice_url as last_message_voice_url,
  lm.author_id as last_message_author_id,
  lm.created_at as last_message_created_at,
  (
    select count(*)
    from messages m2
    where m2.conversation_id = c.id
      and m2.deleted_at is null
      and m2.author_id is distinct from cp.user_id
      and m2.created_at > coalesce(cp.last_read_at, 'epoch'::timestamptz)
  ) as unread_count,
  c.is_default,
  c.visibility as channel_visibility,
  c.description as channel_description,
  c.member_count as channel_member_count,
  r.avatar_url as room_avatar_url,
  pa.avatar_url as dm_user_a_avatar_url,
  pb.avatar_url as dm_user_b_avatar_url
from conversations c
join conversation_participants cp on cp.conversation_id = c.id and cp.user_id = auth.uid()
  and cp.join_state = 'approved' and not cp.banned
left join rooms r on r.id = c.room_id
left join profiles pa on pa.id = c.dm_user_a
left join profiles pb on pb.id = c.dm_user_b
left join lateral (
  select m.id, m.text, m.image_url, m.voice_url, m.author_id, m.created_at
  from messages m
  where m.conversation_id = c.id and m.deleted_at is null
  order by m.created_at desc
  limit 1
) lm on true;
