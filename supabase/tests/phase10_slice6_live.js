// Phase 10 slice 6, over the real API: the limits that live outside a plain
// table insert.
//
//  - the verification email: one a minute per Room, refused with a
//    sentence people can read, and the link already sent keeps working
//  - uploads: counted per person, capped at 50 a day, and a video over
//    25 MB refused (since Phase 11 slice 6 through the `media` Edge
//    Function and media_files, before it by Supabase Storage's bucket and
//    policies)
//  - a rate limit as the app meets it: the 11th comment in a minute
//
// Uses seed accounts with no devices. Leaves a Room `zz-live6`, one
// Mailpit email and some counters behind; clean up afterwards (README.md).
//   node supabase/tests/phase10_slice6_live.js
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
/** An upload as the app makes it: an upload URL from the `media` function, then the bytes to it. */
const upload = async (token, kind, path, bytes, type) => {
  const signed = await call('/functions/v1/media', { token, method: 'POST', body: { action: 'sign_upload', kind, path, content_type: type, size: bytes.length } });
  if (!signed.json?.url) return signed;
  const res = await fetch(signed.json.url, { method: 'PUT', body: bytes, headers: { 'content-type': type } });
  return { status: res.status, text: await res.text() };
};
const removeFile = (token, kind, path) => call('/functions/v1/media', { token, method: 'POST', body: { action: 'delete', kind, path } });
/** A file name as randomId() makes them: 32 hex characters. */
const fileName = (n, ext = 'jpg') => `${n.toString(16).padStart(32, '0')}.${ext}`;
const counter = async (userId, action, bucket) => {
  const r = await service(`/rest/v1/rate_limit_counters?user_id=eq.${userId}&action=eq.${encodeURIComponent(action)}&bucket=eq.${bucket}&select=count,window_start&order=window_start.desc&limit=1`);
  return r.json?.[0] ?? null;
};
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);

(async () => {
  const eve = await signIn('eve@example.com');
  const tobi = await signIn('tobi@example.com');

  // A domain-verified Room for the email, and tobi as a member through its
  // verification link, so the same Room serves the upload and comment checks.
  const room = await call('/rest/v1/rooms', {
    token: eve.token,
    method: 'POST',
    headers: { Prefer: 'return=representation' },
    body: { slug: 'zz-live6', name: 'Zz Live 6', visibility: 'domain_verified', required_email_domain: 'example.com', created_by: eve.id, category: 'Learning' },
  });
  const roomId = room.json?.[0]?.id;
  check('a domain-verified Room was created', room.status === 201 && !!roomId, short(room));

  console.log('\n== the verification email: one a minute per Room');
  const ask = () => call('/functions/v1/request-room-verification', { token: tobi.token, method: 'POST', body: { room_id: roomId, email: 'tobi@example.com' } });
  const first = await ask();
  check('the first request sends', first.status === 200, short(first));
  // The limit is one per clock minute, so a second request is refused
  // unless the minute turned over in between, in which case it is accepted
  // and the one after it is refused. Ask until one is refused (the hourly
  // limit of five leaves room for that).
  const currentToken = async () => (await service(`/rest/v1/room_email_verifications?room_id=eq.${roomId}&user_id=eq.${tobi.id}&select=token`)).json?.[0]?.token;
  let accepted = 1;
  let refusedRequest = null;
  let tokenBefore = null;
  for (let i = 0; i < 3 && !refusedRequest; i++) {
    tokenBefore = await currentToken();
    const again = await ask();
    if (again.status === 429) refusedRequest = again;
    else if (again.status === 200) accepted++;
  }
  check('another in the same minute is refused, with a sentence for people', !!refusedRequest && /too often/.test(refusedRequest.text), refusedRequest ? short(refusedRequest) : `none refused in ${accepted} requests`);
  const tokenAfter = await service(`/rest/v1/room_email_verifications?room_id=eq.${roomId}&user_id=eq.${tobi.id}&select=token`);
  check('and the refusal didn\'t replace the link already sent', !!tokenBefore && tokenBefore === tokenAfter.json?.[0]?.token);
  const perRoom = await counter(tobi.id, `verify_email:${roomId}`, 'minute');
  const perHour = await counter(tobi.id, 'verify_email', 'hour');
  check('counted: once this minute for the Room, and each accepted request against the hour', perRoom?.count === 1 && perHour?.count === accepted, JSON.stringify({ accepted, perRoom, perHour }));
  const verify = await fetch(`${API}/functions/v1/verify-room-email?token=${tokenAfter.json?.[0]?.token}`);
  check('the emailed link still joins the Room', verify.status === 200 && /verified/i.test(await verify.text()), `${verify.status}`);

  console.log('\n== uploads: sized, and capped at 50 files in 24 hours');
  const tooBig = await upload(tobi.token, 'post-media', `${roomId}/${tobi.id}/${fileName(0x26, 'mp4')}`, new Uint8Array(26 * 1024 * 1024), 'video/mp4');
  check('a 26 MB video is refused, with the limit', tooBig.status === 400 && /too big.*25 MB/i.test(tooBig.text), short(tooBig));
  // Fifty real uploads of four bytes each. tobi has no other files, so the
  // 50th is the last one allowed.
  const paths = [];
  let allowed = 0;
  for (let i = 1; i <= 50; i++) {
    const path = `${roomId}/${tobi.id}/${fileName(i)}`;
    const r = await upload(tobi.token, 'post-media', path, JPEG, 'image/jpeg');
    if (r.status === 200) {
      allowed++;
      paths.push(path);
    }
  }
  check('50 uploads go through', allowed === 50, `${allowed} of 50`);
  const over = await upload(tobi.token, 'post-media', `${roomId}/${tobi.id}/${fileName(51)}`, JPEG, 'image/jpeg');
  check('the 51st is refused (429), with a sentence', over.status === 429 && /a lot today/.test(over.text), short(over));
  const elsewhere = await upload(tobi.token, 'story-media', `${roomId}/${tobi.id}/${fileName(52)}`, JPEG, 'image/jpeg');
  check('in any kind of file', elsewhere.status === 429, short(elsewhere));
  const eveUpload = await upload(eve.token, 'post-media', `${roomId}/${eve.id}/${fileName(53)}`, JPEG, 'image/jpeg');
  check('someone else\'s upload still goes through', eveUpload.status === 200, short(eveUpload));
  let removedCount = 0;
  for (const p of paths) if ((await removeFile(tobi.token, 'post-media', p)).status === 200) removedCount++;
  check('deleting his own files', removedCount === 50, `${removedCount} of 50`);
  const again = await upload(tobi.token, 'post-media', `${roomId}/${tobi.id}/${fileName(54)}`, JPEG, 'image/jpeg');
  check('gives the allowance back: the limit is on what is stored', again.status === 200, short(again));
  await removeFile(tobi.token, 'post-media', `${roomId}/${tobi.id}/${fileName(54)}`);
  await removeFile(eve.token, 'post-media', `${roomId}/${eve.id}/${fileName(53)}`);
  check('the counters aren\'t readable by the person they count', (await call(`/rest/v1/rate_limit_counters?select=count`, { token: tobi.token })).status >= 400);

  console.log('\n== a rate limit as the app meets it');
  const post = await call('/rest/v1/rpc/create_post', { token: eve.token, method: 'POST', body: { p_room_id: roomId, p_text: 'comment on me' } });
  const comment = (n) => call('/rest/v1/comments', { token: tobi.token, method: 'POST', body: { post_id: post.json, author_id: tobi.id, text: `comment ${n}` } });
  // Ten in the same minute. If the minute turns over mid-run the count
  // starts again, so do it twice if the first eleven all pass.
  let eleventh;
  for (let attempt = 0; attempt < 2; attempt++) {
    for (let i = 1; i <= 10; i++) await comment(i);
    eleventh = await comment(11);
    if (eleventh.status !== 201) break;
  }
  check('the 11th comment in a minute: HTTP 400, code P0001, the sentence the app shows', eleventh.status === 400 && eleventh.json?.code === 'P0001' && /too often/.test(eleventh.json?.message ?? ''), short(eleventh));
  const tooLong = await call('/rest/v1/rpc/create_post', { token: eve.token, method: 'POST', body: { p_room_id: roomId, p_text: 'x'.repeat(2001) } });
  check('a 2,001-character post over the API is refused', tooLong.status === 400 && /posts_text_length/.test(tooLong.text), short(tooLong));

  console.log(`\n${failures === 0 ? 'ALL PASSED' : `${failures} FAILED`}  (room ${roomId})`);
  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => {
  console.error('ERROR', e.message);
  process.exit(2);
});
