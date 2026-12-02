-- Phase 11 slice 6.2: the gate files will go through on Cloudflare R2.
--
-- Files live in Supabase Storage today, and 18 RLS policies on
-- storage.objects decide who may read, upload and delete them (the five
-- *_storage migrations, 20260908130200 and 20261002140200). R2 knows
-- nothing about Rooms: anyone holding a valid presigned URL gets the file.
-- So the decision moves here, and the `media` Edge Function hands out a
-- presigned URL only for what these functions allow (decision-log,
-- 2026-12-02).
--
-- Additive: nothing the app uses changes yet. The app keeps uploading to
-- Supabase Storage, and the quota, unused_media() and the account-deletion
-- file list keep reading storage.objects, until slice 6.3 switches them all.
--
-- media_files. One row per file handed an upload URL: kind (one of the five
-- old bucket names, now a key prefix in the one R2 bucket), path (the same
-- path the database already stores, e.g. posts' post_media.url), owner,
-- size and type. The row is written when the URL is handed out, not when
-- the upload finishes: an upload URL is locked to that exact size and type
-- (a signed content-length, which R2 and Supabase Storage both enforce,
-- tested 2026-12-02), so there's no "confirm" step. A URL nobody uses
-- leaves a row with no file; slice 6.3's daily cleanup removes those.
-- Server-written only: RLS on, no policy, no grant.
create table media_files (
  kind text not null check (kind in ('post-media', 'story-media', 'message-media', 'room-media', 'profile-media')),
  path text not null check (char_length(path) <= 200),
  owner_id uuid references profiles (id) on delete set null,
  size_bytes bigint not null check (size_bytes > 0),
  content_type text not null check (char_length(content_type) <= 100),
  created_at timestamptz not null default now(),
  primary key (kind, path)
);

create index media_files_owner_recent on media_files (owner_id, created_at);

alter table media_files enable row level security;
revoke all on media_files from anon, authenticated;

-- media_access(): which of `p_paths` `p_user` may read, upload or delete.
-- The storage.objects policies, rule for rule, with room_rank() in place of
-- the is_room_* helpers (which answer only about auth.uid(); this is asked
-- by the Edge Function, as the service role, about the caller it verified).
-- room_rank: 3 owner, 2 admin, 1 mod, 0 member, -1 not an approved member.
--
--   kind           read                                   upload                                       delete
--   post-media     member of the Room                     own folder; mod+, or members_can_post         own folder
--   story-media    member of the Room                     own folder; member                            own folder
--   room-media     the Room is public, request or         own folder; admin or owner                    own folder
--                  domain_verified, or a member
--   message-media  participant of the conversation        own folder; participant                       own folder
--   profile-media  anyone signed in                       own folder (the first)                        own folder
--
-- "Own folder" is the second path segment (the first for profile-media),
-- as in storage.foldername(). Paths are <room or conversation>/<user>/<file>
-- and <user>/<file> for profiles.
--
-- One change from the old policies, on purpose: a chat participant counts
-- only if approved and not banned. The message-media policies (20260815)
-- predate sub-group bans and joining by request (20260905), so a banned or
-- pending sub-group participant could still read and upload its files,
-- while is_conversation_participant() — which decides who reads the
-- messages themselves — already said no.
create function media_access(p_user uuid, p_kind text, p_action text, p_paths text[])
returns setof text
language sql
stable
security definer
set search_path = public
as $$
  select p.path
  from unnest(p_paths) as p(path)
  where p_user is not null
    and case
      -- delete: the uploader's own files, whatever their membership now
      when p_action = 'delete' then
        case p_kind
          when 'profile-media' then split_part(p.path, '/', 1) = p_user::text
          when 'post-media' then split_part(p.path, '/', 2) = p_user::text
          when 'story-media' then split_part(p.path, '/', 2) = p_user::text
          when 'room-media' then split_part(p.path, '/', 2) = p_user::text
          when 'message-media' then split_part(p.path, '/', 2) = p_user::text
          else false
        end

      when p_action = 'read' then
        case p_kind
          when 'profile-media' then true
          when 'post-media' then exists (
            select 1 from rooms r where r.id::text = split_part(p.path, '/', 1) and room_rank(r.id, p_user) >= 0)
          when 'story-media' then exists (
            select 1 from rooms r where r.id::text = split_part(p.path, '/', 1) and room_rank(r.id, p_user) >= 0)
          when 'room-media' then exists (
            select 1 from rooms r where r.id::text = split_part(p.path, '/', 1)
              and (r.visibility in ('public', 'request', 'domain_verified') or room_rank(r.id, p_user) >= 0))
          when 'message-media' then exists (
            select 1 from conversation_participants cp
            where cp.conversation_id::text = split_part(p.path, '/', 1) and cp.user_id = p_user
              and cp.join_state = 'approved' and not cp.banned)
          else false
        end

      when p_action = 'upload' then
        case p_kind
          when 'profile-media' then split_part(p.path, '/', 1) = p_user::text
          when 'post-media' then split_part(p.path, '/', 2) = p_user::text and exists (
            select 1 from rooms r where r.id::text = split_part(p.path, '/', 1)
              and room_rank(r.id, p_user) >= 0
              and (room_rank(r.id, p_user) >= 1 or r.members_can_post))
          when 'story-media' then split_part(p.path, '/', 2) = p_user::text and exists (
            select 1 from rooms r where r.id::text = split_part(p.path, '/', 1) and room_rank(r.id, p_user) >= 0)
          when 'room-media' then split_part(p.path, '/', 2) = p_user::text and exists (
            select 1 from rooms r where r.id::text = split_part(p.path, '/', 1) and room_rank(r.id, p_user) >= 2)
          when 'message-media' then split_part(p.path, '/', 2) = p_user::text and exists (
            select 1 from conversation_participants cp
            where cp.conversation_id::text = split_part(p.path, '/', 1) and cp.user_id = p_user
              and cp.join_state = 'approved' and not cp.banned)
          else false
        end

      else false
    end;
$$;

revoke execute on function media_access(uuid, text, text, text[]) from public, anon, authenticated;

-- authorize_media_upload(): everything an upload needs, checked and
-- recorded in one transaction, before the Edge Function signs an upload
-- URL for exactly this path, type and size.
--
-- What the buckets enforced (size and type) and what the restrictive
-- quota policy did (50 uploads a person in 24 hours, 20261002140200) move
-- here too. The types are the ones the app actually uploads, one per file
-- extension, which is narrower than the old buckets' lists (they also took
-- PNG, WebP, QuickTime, AAC and MP3 nobody sent):
--   .jpg image/jpeg   .mp4 video/mp4   .m4a audio/m4a
-- The path's shape is checked strictly: ids as in the app's paths, and the
-- file name a randomId() (32 hex characters, lib/mediaUtils.ts).
--
-- Errors carry a sentence for people, raised with a code the Edge
-- Function maps to a status: 22023 a bad request (400), 42501 not
-- allowed (403), 53400 over the daily limit (429).
create function authorize_media_upload(p_user uuid, p_kind text, p_path text, p_content_type text, p_size bigint)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uuid constant text := '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
  v_file constant text := '[0-9a-f]{32}\.(jpg|mp4|m4a)';
  v_shape text;
  v_extensions text[];
  v_max bigint;
  v_extension text;
  v_expected_type text;
  v_count int;
begin
  if p_user is null then
    raise exception 'Not signed in.' using errcode = '42501';
  end if;

  case p_kind
    when 'post-media' then v_shape := '^' || v_uuid || '/' || v_uuid || '/' || v_file || '$'; v_extensions := array['jpg', 'mp4']; v_max := 25 * 1024 * 1024;
    when 'story-media' then v_shape := '^' || v_uuid || '/' || v_uuid || '/' || v_file || '$'; v_extensions := array['jpg', 'mp4']; v_max := 25 * 1024 * 1024;
    when 'message-media' then v_shape := '^' || v_uuid || '/' || v_uuid || '/' || v_file || '$'; v_extensions := array['jpg', 'm4a']; v_max := 10 * 1024 * 1024;
    when 'room-media' then v_shape := '^' || v_uuid || '/' || v_uuid || '/' || v_file || '$'; v_extensions := array['jpg']; v_max := 5 * 1024 * 1024;
    when 'profile-media' then v_shape := '^' || v_uuid || '/' || v_file || '$'; v_extensions := array['jpg']; v_max := 5 * 1024 * 1024;
    else raise exception 'Unknown kind of file.' using errcode = '22023';
  end case;

  if p_path is null or p_path !~ v_shape then
    raise exception 'That file path isn''t valid.' using errcode = '22023';
  end if;

  v_extension := substring(p_path from '\.([a-z0-9]+)$');
  if not (v_extension = any (v_extensions)) then
    raise exception 'That kind of file can''t go here.' using errcode = '22023';
  end if;
  -- Worked out first: a CASE inside an IF condition would end the
  -- condition at the CASE's own THEN.
  v_expected_type := case v_extension when 'jpg' then 'image/jpeg' when 'mp4' then 'video/mp4' when 'm4a' then 'audio/m4a' end;
  if p_content_type is distinct from v_expected_type then
    raise exception 'The file type doesn''t match its name.' using errcode = '22023';
  end if;
  if p_size is null or p_size < 1 then
    raise exception 'That file is empty.' using errcode = '22023';
  end if;
  if p_size > v_max then
    raise exception 'That file is too big. The limit here is % MB.', v_max / (1024 * 1024) using errcode = '22023';
  end if;

  if not exists (select 1 from media_access(p_user, p_kind, 'upload', array[p_path])) then
    raise exception 'You can''t upload a file here.' using errcode = '42501';
  end if;

  -- One person's uploads are counted one at a time, so two at once can't
  -- both slip in as the 50th.
  perform pg_advisory_xact_lock(hashtext('media_upload:' || p_user::text));
  select count(*) into v_count from media_files where owner_id = p_user and created_at > now() - interval '24 hours';
  if v_count >= 50 then
    raise exception 'You''ve uploaded a lot today. Try again tomorrow.' using errcode = '53400';
  end if;

  insert into media_files (kind, path, owner_id, size_bytes, content_type)
  values (p_kind, p_path, p_user, p_size, p_content_type);
exception
  when unique_violation then
    raise exception 'That file has already been uploaded.' using errcode = '22023';
end;
$$;

revoke execute on function authorize_media_upload(uuid, text, text, text, bigint) from public, anon, authenticated;
