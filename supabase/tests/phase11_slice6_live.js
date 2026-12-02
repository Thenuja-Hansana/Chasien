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
