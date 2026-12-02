// Phase 11 slice 6.2, over the real API on the local stack: the `media`
// Edge Function, and the storage behind it (locally Supabase Storage's S3
// endpoint, standing in for R2: supabase/functions/_shared/storage.ts).
//
// What a SQL transaction can't show: that the URLs the function hands out
// work, that storage refuses an upload that differs from its URL (size,
// type), that someone outside a Room is given no URL at all, and that a
// delete removes the file.
//
// Leaves nothing: the files it uploads are deleted through the function,
// and run.js deletes the zz- Room and any media_files rows under it.
//
//   node supabase/tests/phase11_slice6_live.js
const crypto = require('crypto');

const API = 'http://127.0.0.1:54321';
const ANON =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0';
const SERVICE =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU';

let failures = 0;
const check = (label, ok, detail = '') => {
  if (!ok) failures++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? `  [${detail}]` : ''}`);
};
const call = async (path, { token = ANON, method = 'GET', body, headers = {} } = {}) => {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { apikey: ANON, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* not JSON */
  }
  return { status: res.status, json, text };
};
const service = (path, opts = {}) => call(path, { ...opts, token: SERVICE, headers: { apikey: SERVICE, ...(opts.headers ?? {}) } });
const signIn = async (email) => {
  const r = await call('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password: 'password123' } });
  if (!r.json?.access_token) throw new Error(`sign-in failed for ${email}: ${r.text}`);
  return { token: r.json.access_token, id: r.json.user.id };
};
const short = (r) => `${r.status} ${r.text.slice(0, 120)}`;
const media = (who, body) => call('/functions/v1/media', { token: who.token, method: 'POST', body });
const file = () => crypto.randomBytes(16).toString('hex');
const put = async (url, bytes, type) => (await fetch(url, { method: 'PUT', body: bytes, headers: { 'content-type': type } })).status;

(async () => {
  const eve = await signIn('eve@example.com');
  const tobi = await signIn('tobi@example.com');
  const outsider = await signIn('outsider@example.com');

  // A Room that takes requests: eve owns it, tobi is a member. Its posts'
  // files are for members only, whatever the visibility. (Not invite-only:
  // an invite-only Room isn't visible to its creator until the owner
  // membership exists, so `return=representation` on the insert fails RLS.)
  const room = await call('/rest/v1/rooms', {
    token: eve.token,
    method: 'POST',
    headers: { Prefer: 'return=representation' },
    body: { slug: 'zz-live11-6', name: 'Zz Live 11 6', visibility: 'request', created_by: eve.id, category: 'Learning' },
  });
  const roomId = room.json?.[0]?.id;
  const joined = await service('/rest/v1/room_memberships', { method: 'POST', body: { room_id: roomId, user_id: tobi.id, role: 'member', join_state: 'approved' } });
  check('a Room, eve owns it, tobi a member', room.status === 201 && !!roomId && joined.status === 201, `${short(room)} | ${short(joined)}`);

  console.log('\n== upload: the URL works for exactly what was signed');
  const photo = crypto.randomBytes(3000);
  const path = `${roomId}/${eve.id}/${file()}.jpg`;
  const up = await media(eve, { action: 'sign_upload', kind: 'post-media', path, content_type: 'image/jpeg', size: photo.length });
  check('eve is given an upload URL for her photo', up.status === 200 && typeof up.json?.url === 'string', short(up));
  check('the URL is locked to the type and the size', new URL(up.json.url).searchParams.get('X-Amz-SignedHeaders') === 'content-length;content-type;host');
  check('the photo uploads', (await put(up.json.url, photo, 'image/jpeg')) === 200);

  const bigPath = `${roomId}/${eve.id}/${file()}.jpg`;
  const big = await media(eve, { action: 'sign_upload', kind: 'post-media', path: bigPath, content_type: 'image/jpeg', size: 1000 });
  check('a bigger file than the URL allows is refused by storage', (await put(big.json.url, crypto.randomBytes(50000), 'image/jpeg')) === 403);
  const typePath = `${roomId}/${eve.id}/${file()}.jpg`;
  const typed = await media(eve, { action: 'sign_upload', kind: 'post-media', path: typePath, content_type: 'image/jpeg', size: 1000 });
  check('another type than the URL allows is refused by storage', (await put(typed.json.url, crypto.randomBytes(1000), 'video/mp4')) === 403);

  console.log('\n== upload: refused before any URL is signed');
  const outsiderUp = await media(outsider, { action: 'sign_upload', kind: 'post-media', path: `${roomId}/${outsider.id}/${file()}.jpg`, content_type: 'image/jpeg', size: 100 });
  check('someone outside the Room gets no upload URL (403)', outsiderUp.status === 403 && !outsiderUp.json?.url, short(outsiderUp));
  const intoEve = await media(tobi, { action: 'sign_upload', kind: 'post-media', path: `${roomId}/${eve.id}/${file()}.jpg`, content_type: 'image/jpeg', size: 100 });
  check('a member gets no URL into someone else\'s folder (403)', intoEve.status === 403, short(intoEve));
  const tooBig = await media(eve, { action: 'sign_upload', kind: 'post-media', path: `${roomId}/${eve.id}/${file()}.mp4`, content_type: 'video/mp4', size: 25 * 1024 * 1024 + 1 });
  check('a clip over 25 MB gets no URL (400, with the limit)', tooBig.status === 400 && /25 MB/.test(tooBig.json?.error ?? ''), short(tooBig));
  const badType = await media(eve, { action: 'sign_upload', kind: 'post-media', path: `${roomId}/${eve.id}/${file()}.jpg`, content_type: 'image/png', size: 100 });
  check('a type that doesn\'t match the name gets no URL (400)', badType.status === 400, short(badType));
  const badKind = await media(eve, { action: 'sign_upload', kind: 'everything', path: `${roomId}/${eve.id}/${file()}.jpg`, content_type: 'image/jpeg', size: 100 });
  check('an unknown kind gets no URL (400)', badKind.status === 400, short(badKind));

  console.log('\n== read: a URL only for those who may see the file');
  const asTobi = await media(tobi, { action: 'sign_read', kind: 'post-media', paths: [path] });
  const url = asTobi.json?.urls?.[path];
  check('tobi, a member, is given a read URL', asTobi.status === 200 && typeof url === 'string', short(asTobi));
  const got = url ? Buffer.from(await (await fetch(url)).arrayBuffer()) : Buffer.alloc(0);
  check('it returns the photo, byte for byte', got.equals(photo), `${got.length} bytes`);
  const asOutsider = await media(outsider, { action: 'sign_read', kind: 'post-media', paths: [path] });
  check('someone outside is given no URL for it', asOutsider.status === 200 && Object.keys(asOutsider.json?.urls ?? {}).length === 0, short(asOutsider));
  const tooMany = await media(tobi, { action: 'sign_read', kind: 'post-media', paths: Array.from({ length: 101 }, () => path) });
  check('more than 100 paths in one request is refused (400)', tooMany.status === 400, short(tooMany));

  console.log('\n== a video\'s read URL is the same all day (the phone\'s video cache keys on it)');
  // _shared/storage.ts presignStableRead(): signed as of 00:00 UTC today,
  // for 48 hours, so every request today gets the identical URL. A photo's
  // stays an hour, signed now (its cache keys on the path instead).
  const clipBytes = crypto.randomBytes(4000);
  const clipPath = `${roomId}/${eve.id}/${file()}.mp4`;
  const clipUp = await media(eve, { action: 'sign_upload', kind: 'post-media', path: clipPath, content_type: 'video/mp4', size: clipBytes.length });
  await put(clipUp.json.url, clipBytes, 'video/mp4');
  const first = (await media(eve, { action: 'sign_read', kind: 'post-media', paths: [clipPath] })).json?.urls?.[clipPath];
  await new Promise((r) => setTimeout(r, 1100)); // a second later, so a URL signed "now" would differ
  const second = (await media(eve, { action: 'sign_read', kind: 'post-media', paths: [clipPath] })).json?.urls?.[clipPath];
  const byTobi = (await media(tobi, { action: 'sign_read', kind: 'post-media', paths: [clipPath] })).json?.urls?.[clipPath];
  check('two requests a second apart get the identical URL', !!first && first === second);
  check('and so does another member', !!first && first === byTobi);
  const today = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const firstUrl = new URL(first);
  check(
    'signed as of 00:00 UTC today, for 48 hours',
    firstUrl.searchParams.get('X-Amz-Date') === `${today}T000000Z` && firstUrl.searchParams.get('X-Amz-Expires') === '172800',
    `${firstUrl.searchParams.get('X-Amz-Date')} ${firstUrl.searchParams.get('X-Amz-Expires')}`,
  );
  const clipGot = Buffer.from(await (await fetch(first)).arrayBuffer());
  check('and it works: the clip, byte for byte', clipGot.equals(clipBytes), `${clipGot.length} bytes`);
  const rangeRes = await fetch(first, { headers: { range: 'bytes=0-99' } });
  check('a range request on it (video seeking) works too', rangeRes.status === 206, `${rangeRes.status}`);
  check('the outsider still gets no URL for it', Object.keys((await media(outsider, { action: 'sign_read', kind: 'post-media', paths: [clipPath] })).json?.urls ?? {}).length === 0);
  check('a photo\'s URL still lasts an hour', new URL(url).searchParams.get('X-Amz-Expires') === '3600', new URL(url).searchParams.get('X-Amz-Expires'));
  await media(eve, { action: 'delete', kind: 'post-media', path: clipPath });

  console.log('\n== delete: your own files only');
  const tobiDeletes = await media(tobi, { action: 'delete', kind: 'post-media', path });
  check('tobi can\'t delete eve\'s photo (403)', tobiDeletes.status === 403, short(tobiDeletes));
  check('and it is still there', (await fetch(url)).status === 200);
  const eveDeletes = await media(eve, { action: 'delete', kind: 'post-media', path });
  check('eve deletes her photo', eveDeletes.status === 200 && eveDeletes.json?.ok === true, short(eveDeletes));
  check('the file is gone: its read URL now gets 404', (await fetch(url)).status === 404);
  const row = await service(`/rest/v1/media_files?kind=eq.post-media&path=eq.${encodeURIComponent(path)}&select=path`);
  check('and so is its media_files row', row.status === 200 && Array.isArray(row.json) && row.json.length === 0, short(row));
  // The two refused uploads left rows with no file; delete them the same way.
  for (const p of [bigPath, typePath]) await media(eve, { action: 'delete', kind: 'post-media', path: p });

  console.log('\n== the cleanups delete the files themselves (slice 6.3)');
  // An upload nobody attached, made to look a day old: the daily cleanup
  // (unused_media() over media_files) takes the file and its row.
  const unusedPath = `${roomId}/${eve.id}/${file()}.jpg`;
  const unusedUp = await media(eve, { action: 'sign_upload', kind: 'post-media', path: unusedPath, content_type: 'image/jpeg', size: photo.length });
  await put(unusedUp.json.url, photo, 'image/jpeg');
  const unusedUrl = (await media(eve, { action: 'sign_read', kind: 'post-media', paths: [unusedPath] })).json?.urls?.[unusedPath];
  await service(`/rest/v1/media_files?kind=eq.post-media&path=eq.${encodeURIComponent(unusedPath)}`, {
    method: 'PATCH',
    body: { created_at: new Date(Date.now() - 25 * 3600 * 1000).toISOString() },
  });
  const swept = await call('/functions/v1/cleanup-unused-media', { method: 'POST', body: {} });
  check('the daily cleanup runs', swept.status === 200 && swept.json?.ok === true && (swept.json?.removed?.['post-media'] ?? 0) >= 1, short(swept));
  check('and the unused file is gone from storage', !!unusedUrl && (await fetch(unusedUrl)).status === 404);
  const unusedRow = await service(`/rest/v1/media_files?path=eq.${encodeURIComponent(unusedPath)}&select=path`);
  check('with its media_files row', Array.isArray(unusedRow.json) && unusedRow.json.length === 0, short(unusedRow));

  // A story, made to look expired: the hourly cleanup takes the story, its
  // file and its row.
  const storyPath = `${roomId}/${eve.id}/${file()}.jpg`;
  const storyUp = await media(eve, { action: 'sign_upload', kind: 'story-media', path: storyPath, content_type: 'image/jpeg', size: photo.length });
  await put(storyUp.json.url, photo, 'image/jpeg');
  const story = await call('/rest/v1/stories', {
    token: eve.token,
    method: 'POST',
    headers: { Prefer: 'return=representation' },
    body: { room_id: roomId, author_id: eve.id, media_url: storyPath },
  });
  const storyId = story.json?.[0]?.id;
  const storyUrl = (await media(eve, { action: 'sign_read', kind: 'story-media', paths: [storyPath] })).json?.urls?.[storyPath];
  check('a story with its photo', story.status === 201 && !!storyId && !!storyUrl, short(story));
  await service(`/rest/v1/stories?id=eq.${storyId}`, { method: 'PATCH', body: { expires_at: new Date(Date.now() - 60 * 1000).toISOString() } });
  const expired = await call('/functions/v1/cleanup-expired-stories', { method: 'POST', body: {} });
  check('the hourly story cleanup runs', expired.status === 200 && expired.json?.ok === true && expired.json?.deleted >= 1, short(expired));
  check('the expired story\'s file is gone from storage', !!storyUrl && (await fetch(storyUrl)).status === 404);
  const storyLeft = await service(`/rest/v1/stories?id=eq.${storyId}&select=id`);
  const storyRow = await service(`/rest/v1/media_files?path=eq.${encodeURIComponent(storyPath)}&select=path`);
  check('with the story and its media_files row', storyLeft.json?.length === 0 && storyRow.json?.length === 0, `${short(storyLeft)} | ${short(storyRow)}`);

  console.log('\n== an app admin sees a report\'s photo (moderate, slice 6.3)');
  // eve posts a photo, tobi reports the post, mara (made an app admin for
  // this check only) asks for the evidence: a full presigned URL now, not
  // a Supabase Storage path for the app to finish.
  const mara = await signIn('mara@example.com');
  const evidencePath = `${roomId}/${eve.id}/${file()}.jpg`;
  const evidenceUp = await media(eve, { action: 'sign_upload', kind: 'post-media', path: evidencePath, content_type: 'image/jpeg', size: photo.length });
  await put(evidenceUp.json.url, photo, 'image/jpeg');
  const reported = await call('/rest/v1/rpc/create_post', { token: eve.token, method: 'POST', body: { p_room_id: roomId, p_text: 'reported', p_media_paths: [evidencePath] } });
  const filed = await call('/rest/v1/reports', { token: tobi.token, method: 'POST', body: { reporter_id: tobi.id, target_type: 'post', target_id: reported.json, reason: 'spam' } });
  const reportId = (await service(`/rest/v1/reports?target_id=eq.${reported.json}&select=id`)).json?.[0]?.id;
  check('a post with a photo, reported', reported.status === 200 && filed.status === 201 && !!reportId, `${short(reported)} | ${short(filed)}`);
  await service('/rest/v1/app_admins', { method: 'POST', body: { user_id: mara.id } });
  const evidence = await call('/functions/v1/moderate', { token: mara.token, method: 'POST', body: { action: 'sign_report_media', report_id: reportId } });
  const evidenceUrl = evidence.json?.media?.[0]?.url;
  check('the admin is given a full URL for the photo', evidence.status === 200 && typeof evidenceUrl === 'string' && evidenceUrl.startsWith('http'), short(evidence));
  const evidenceBytes = evidenceUrl ? Buffer.from(await (await fetch(evidenceUrl)).arrayBuffer()) : Buffer.alloc(0);
  check('and it opens the photo', evidenceBytes.equals(photo), `${evidenceBytes.length} bytes`);
  await service(`/rest/v1/app_admins?user_id=eq.${mara.id}`, { method: 'DELETE' });
  await service(`/rest/v1/reports?id=eq.${reportId}`, { method: 'DELETE' });
  await media(eve, { action: 'delete', kind: 'post-media', path: evidencePath });

  console.log('\n== who may call it at all');
  const noKey = await fetch(`${API}/functions/v1/media`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  check('no key: the gateway refuses (401)', noKey.status === 401, `${noKey.status}`);
  const anonOnly = await call('/functions/v1/media', { method: 'POST', body: { action: 'sign_read', kind: 'profile-media', paths: [`${eve.id}/${file()}.jpg`] } });
  check('the anon key with no session: refused (401)', anonOnly.status === 401, short(anonOnly));
  const left = await service(`/rest/v1/media_files?path=like.${roomId}*&select=path`);
  check('nothing left under the Room in media_files', Array.isArray(left.json) && left.json.length === 0, short(left));

  console.log(failures === 0 ? '\nALL PASSED' : `\n${failures} FAILED`);
  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => {
  console.log(`FAIL  the script itself  [${e.message}]`);
  process.exit(1);
});
