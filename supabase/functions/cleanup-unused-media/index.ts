// Phase 10: fired daily by pg_cron
// (supabase/migrations/20261002140300_unused_media_cleanup.sql). Not
// user-invoked. Removes files that nothing points at any more: uploads
// whose post, message or story was never made, replaced profile and Room
// pictures, and the media of posts and messages removed over a week ago.
//
// The database decides what is unused (unused_media(), since Phase 11
// slice 6 read from media_files: 20261202130000) and this only carries the
// decision out: each file is deleted from R2 (locally, the stand-in)
// through _shared/storage.ts, then its media_files row. Expired stories
// are the hourly cleanup-expired-stories function's job and aren't touched
// here. A row whose upload URL was never used has no file; deleting a
// missing file counts as done, so its row goes too.
//
// Like that function, the only gate on this endpoint is a valid JWT, which
// the anon key is. That's acceptable for the same reason: nothing in the
// request is used, so all a caller can do is ask for a cleanup that was
// going to happen anyway.

import { createClient } from 'npm:@supabase/supabase-js@2';
import { deleteObjects, objectKey, type Kind } from '../_shared/storage.ts';

type UnusedFile = { kind: Kind; path: string };

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

Deno.serve(async () => {
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

  const { data, error } = await admin.rpc('unused_media');
  if (error) return json({ ok: false, error: error.message }, 500);

  const files = (data ?? []) as UnusedFile[];
  if (files.length === 0) return json({ ok: true, removed: {} });

  const removed: Record<string, number> = {};
  let failedCount = 0;
  for (const file of files) {
    let failed: string[];
    try {
      failed = await deleteObjects([objectKey(file.kind, file.path)]);
    } catch (e) {
      return json({ ok: false, removed, error: e instanceof Error ? e.message : String(e) }, 500);
    }
    if (failed.length > 0) {
      // Left for tomorrow's run: the row stays, so the file is still
      // listed as unused until it's actually gone.
      failedCount++;
      continue;
    }
    await admin.from('media_files').delete().eq('kind', file.kind).eq('path', file.path);
    removed[file.kind] = (removed[file.kind] ?? 0) + 1;
  }

  const ok = failedCount === 0;
  return json({ ok, removed, ...(ok ? {} : { failed: failedCount }) }, ok ? 200 : 500);
});
