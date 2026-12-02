// The gate every file goes through (Phase 11 slice 6). The app asks here
// for a URL to upload, read or delete a file; the database decides whether
// the caller may (media_access(), authorize_media_upload(),
// 20261202120000), and only then is a presigned URL signed
// (_shared/storage.ts). R2 itself checks nothing but the signature, so
// this function is what keeps each Room's files to that Room.
//
//   { action: 'sign_upload', kind, path, content_type, size }
//       -> { url }   PUT the file there, with that Content-Type, within
//                    10 minutes. The URL is locked to that size and type.
//   { action: 'sign_read', kind, paths: [...] }   (1-100 paths)
//       -> { urls: { [path]: url } }   only the paths the caller may read;
//                    the others are left out, as unsigned paths always were.
//                    A video's (.mp4) URL is the same all day (48 hours'
//                    life), so the phone's video cache finds it again; any
//                    other file's lasts an hour (_shared/storage.ts).
//   { action: 'delete', kind, path }
//       -> { ok: true }   the caller's own files only
//
// kind is one of the five old bucket names (post-media, story-media,
// message-media, room-media, profile-media); path is what the database
// stores. Gated: the gateway requires a JWT, and a real session is checked
// here, as in every other function the app calls.

import { createClient } from 'npm:@supabase/supabase-js@2';
import { deleteObjects, isKind, objectKey, presignRead, presignStableRead, presignUpload } from '../_shared/storage.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

const MAX_PATHS = 100;
const MAX_PATH_LENGTH = 200;
const isPath = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && value.length <= MAX_PATH_LENGTH;

/** authorize_media_upload() raises a sentence for people with a code that says what kind of no it is. */
function statusFor(code: string | undefined) {
  if (code === '42501') return 403;
  if (code === '53400') return 429;
  if (code === '22023') return 400;
  return 500;
}

type Body =
  | { action: 'sign_upload'; kind?: unknown; path?: unknown; content_type?: unknown; size?: unknown }
  | { action: 'sign_read'; kind?: unknown; paths?: unknown }
  | { action: 'delete'; kind?: unknown; path?: unknown };

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

  const callerClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  });
  const {
    data: { user },
  } = await callerClient.auth.getUser();
  if (!user) {
    return json({ error: 'Not authenticated.' }, 401);
  }

  const body = (await req.json().catch(() => ({}))) as Body;
  if (!isKind(body.kind)) {
    return json({ error: 'Unknown kind of file.' }, 400);
  }
  const kind = body.kind;
  const admin = createClient(supabaseUrl, serviceRoleKey);

  try {
    if (body.action === 'sign_upload') {
      const { path, content_type: contentType, size } = body;
      if (!isPath(path) || typeof contentType !== 'string' || typeof size !== 'number' || !Number.isInteger(size)) {
        return json({ error: 'path, content_type and size are required.' }, 400);
      }
      const { error } = await admin.rpc('authorize_media_upload', {
        p_user: user.id,
        p_kind: kind,
        p_path: path,
        p_content_type: contentType,
        p_size: size,
      });
      if (error) {
        const status = statusFor(error.code);
        if (status === 500) console.error('media: authorize_media_upload failed:', error.code, error.message);
        return json({ error: status === 500 ? 'Could not prepare the upload. Try again.' : error.message }, status);
      }
      return json({ url: await presignUpload(objectKey(kind, path), contentType, size) });
    }

    if (body.action === 'sign_read') {
      const { paths } = body;
      if (!Array.isArray(paths) || paths.length === 0 || paths.length > MAX_PATHS || !paths.every(isPath)) {
        return json({ error: `paths must be 1 to ${MAX_PATHS} file paths.` }, 400);
      }
      const { data, error } = await admin.rpc('media_access', {
        p_user: user.id,
        p_kind: kind,
        p_action: 'read',
        p_paths: [...new Set(paths)],
      });
      if (error) {
        console.error('media: read access check failed:', error.code, error.message);
        return json({ error: 'Could not load these files. Try again.' }, 500);
      }
      const urls: Record<string, string> = {};
      for (const path of (data ?? []) as string[]) {
        const key = objectKey(kind, path);
        urls[path] = path.endsWith('.mp4') ? await presignStableRead(key) : await presignRead(key);
      }
      return json({ urls });
    }

    if (body.action === 'delete') {
      const { path } = body;
      if (!isPath(path)) {
        return json({ error: 'path is required.' }, 400);
      }
      const { data, error } = await admin.rpc('media_access', {
        p_user: user.id,
        p_kind: kind,
        p_action: 'delete',
        p_paths: [path],
      });
      if (error) {
        console.error('media: delete access check failed:', error.code, error.message);
        return json({ error: 'Could not delete this file. Try again.' }, 500);
      }
      if (!((data ?? []) as string[]).includes(path)) {
        return json({ error: 'You can only delete your own files.' }, 403);
      }
      const failed = await deleteObjects([objectKey(kind, path)]);
      if (failed.length > 0) {
        // deleteObjects() has logged why.
        return json({ error: 'Could not delete this file. Try again.' }, 502);
      }
      // The file goes first: a row left behind is harmless (the daily
      // cleanup finds it), a file with no row is one nothing will find.
      await admin.from('media_files').delete().eq('kind', kind).eq('path', path);
      return json({ ok: true });
    }

    return json({ error: 'Unknown action.' }, 400);
  } catch (e) {
    // Storage not configured, or not reachable. Nothing was signed.
    console.error('media:', e instanceof Error ? e.message : e);
    return json({ error: 'File storage is unavailable right now. Try again.' }, 503);
  }
});
