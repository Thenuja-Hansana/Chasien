-- Phase 11 slice 6.3: files go through the `media` gate only.
--
-- 20261202120000 built the gate beside Supabase Storage. From here the app
-- uploads and reads through the `media` Edge Function (R2 on production,
-- the local stack's own Storage through its S3 endpoint locally), so:
--
-- 1. What used to read Supabase Storage's list of files reads media_files:
--    unused_media() (the daily cleanup) and account_storage_paths()
--    (account deletion). Same rules as before, from the new list. Both now
--    return the kind (the old bucket name, now a key prefix in the one R2
--    bucket) as `kind`, so their return types change: dropped and created.
--    A row whose upload URL was never used points at no file and nothing
--    references it, so unused_media() lists it a day later like any other
--    unused upload; the cleanup deletes the (missing) file and the row.
--
-- 2. Supabase Storage is closed to the app. The 16 policies on
--    storage.objects (15 for read, upload and delete across the five
--    buckets, and the restrictive 50-a-day one) are dropped, so no client
--    can read, write or delete a stored object directly, and nothing can go
--    round the gate. The daily limit lives in authorize_media_upload() now,
--    so within_upload_quota() goes too. The five old buckets stay, empty
--    (production never had a file in them; the local stand-in bucket,
--    chasien-media, is reached with the S3 keys, which RLS doesn't apply
--    to).

-- ── 1. the cleanup and account deletion read media_files ──────────────────

drop function unused_media(interval, interval);

-- Files nothing points at any more (20261002140300's rules): an upload
-- whose post, message or story was never made (after p_orphan_after), a
-- replaced profile or Room picture, and the media of posts and messages
-- removed more than p_removed_after ago. Expired stories are the hourly
-- cleanup-expired-stories function's job.
create function unused_media(
  p_orphan_after interval default interval '24 hours',
  p_removed_after interval default interval '7 days'
)
returns table (kind text, path text)
language sql
stable
security definer
set search_path = public
as $$
  select f.kind, f.path
  from media_files f
  where f.created_at < now() - p_orphan_after
    and case f.kind
      when 'post-media' then not exists (
        select 1
        from post_media pm
        join posts p on p.id = pm.post_id
        where pm.url = f.path
          and (p.deleted_at is null or p.deleted_at > now() - p_removed_after))
      when 'message-media' then not exists (
        select 1
        from messages m
        where (m.image_url = f.path or m.voice_url = f.path)
          and (m.deleted_at is null or m.deleted_at > now() - p_removed_after))
      when 'story-media' then not exists (select 1 from stories s where s.media_url = f.path)
      when 'profile-media' then not exists (select 1 from profiles pr where pr.avatar_url = f.path or pr.banner_url = f.path)
      when 'room-media' then not exists (select 1 from rooms r where r.avatar_url = f.path or r.banner_url = f.path)
      else false
    end;
$$;

revoke execute on function unused_media(interval, interval) from public, anon, authenticated;

drop function account_storage_paths(uuid);

-- The files an account deletion removes (20260922120000's rules): what the
-- person uploaded to posts, stories and chats, their profile pictures, and
-- every file of a Room that goes with them (nobody left to inherit it) and
-- of its conversations and their DMs. Room pictures they uploaded for a
-- Room that survives are kept: they belong to the Room now. Listed before
-- delete_account_data() runs, which is why it can still see the Rooms.
create function account_storage_paths(p_user uuid)
returns table (kind text, path text)
language sql
stable
security definer
set search_path = public
as $$
  with doomed_rooms as (
    select m.room_id::text as id
    from room_memberships m
    where m.user_id = p_user and m.role = 'owner' and m.join_state = 'approved'
      and room_successor(m.room_id, p_user) is null
  ),
  doomed_conversations as (
    select c.id::text as id from conversations c where c.room_id::text in (select id from doomed_rooms)
    union
    select c.id::text from conversations c where c.kind = 'dm' and p_user in (c.dm_user_a, c.dm_user_b)
  )
  select f.kind, f.path
  from media_files f
  where (f.kind in ('post-media', 'story-media', 'message-media') and split_part(f.path, '/', 2) = p_user::text)
     or (f.kind = 'profile-media' and split_part(f.path, '/', 1) = p_user::text)
     or (f.kind in ('post-media', 'story-media', 'room-media') and split_part(f.path, '/', 1) in (select id from doomed_rooms))
     or (f.kind = 'message-media' and split_part(f.path, '/', 1) in (select id from doomed_conversations));
$$;

revoke execute on function account_storage_paths(uuid) from public, anon, authenticated;

-- ── 2. Supabase Storage closed to the app ─────────────────────────────────

drop policy "room members can read that room's post media" on storage.objects;
drop policy "members can upload post media where they can post" on storage.objects;
drop policy "uploaders can delete their own post media" on storage.objects;

drop policy "conversation participants can read that conversation's media" on storage.objects;
drop policy "participants can upload media to their own conversations" on storage.objects;
drop policy "uploaders can delete their own message media" on storage.objects;

drop policy "room members can read that room's story media" on storage.objects;
drop policy "room members can upload story media" on storage.objects;
drop policy "uploaders can delete their own story media" on storage.objects;

drop policy "anyone who can see a room can view its avatar/banner" on storage.objects;
drop policy "room admins can upload their room's avatar/banner" on storage.objects;
drop policy "uploaders can delete their own room media" on storage.objects;

drop policy "any authenticated user can view a profile photo" on storage.objects;
drop policy "users can upload their own profile photo" on storage.objects;
drop policy "users can delete their own profile photo" on storage.objects;

drop policy "uploads are capped per person per day" on storage.objects;
drop function within_upload_quota();
