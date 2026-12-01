// The link inside a domain-verification email (request-room-verification
// sends it). Deliberately public — no Authorization header, no Chasien
// session required to click it, since the whole point is it might be
// opened from an email client on a different device or browser than the
// one that requested it. The token itself (a random UUID, mailed
// out-of-band to an address only its owner can read) is what stands in
// for authentication here, the same trust model Supabase Auth's own
// email-confirmation links use.
//
// Runs entirely as the service role: this is the one place that's
// allowed to write an approved room_memberships row outside of the
// room-membership Edge Function, and only because "a real, unexpired
// token that was mailed to a matching-domain address" is exactly the
// business rule this whole feature exists to enforce — same discipline
// every other room_memberships write already follows (see
// room-membership/index.ts's own top-of-file comment).
//
// The rule itself is one database function since 2026-12-01,
// confirm_room_email_verification() (20261201120000): the lookup, the
// checks and both writes in one transaction. This used to make four calls
// in a row, with the two writes separate and their errors unchecked, so a
// failed membership write still answered "You've joined".

import { createClient } from 'npm:@supabase/supabase-js@2';

// Plain text, not a page (Phase 11). Hosted Supabase serves an Edge
// Function's text/html as text/plain on its default domain, so the HTML
// this used to return would have arrived as its own source code. Text also
// can't be injected into: the Room's name, which anyone can choose, used
// to go into the HTML unescaped.
function page(body: string, status = 200) {
  return new Response(`Chasien\n\n${body}\n`, {
    status,
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
}

Deno.serve(async (req) => {
  const token = new URL(req.url).searchParams.get('token');
  if (!token) {
    return page('Missing verification link.', 400);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const admin = createClient(supabaseUrl, serviceRoleKey);

  // The domain is checked again in there, not only in
  // request-room-verification: clients used to be able to insert their own
  // verification rows (any email, self-chosen token) and this trusted
  // whatever row the token matched — a full bypass of domain verification,
  // found and closed 2026-09-16 (20260916150000). Only the service role can
  // write these rows now, but a membership grant shouldn't depend on that
  // alone.
  const { data, error } = await admin.rpc('confirm_room_email_verification', { p_token: token });
  if (error) {
    // Nothing was written: the function's writes are one transaction.
    return page("Something went wrong on our side, and you haven't joined yet.\n\nTry the link again in a moment.", 500);
  }
  const result = (data as { outcome: string; room_name: string | null }[] | null)?.[0];
  const roomName = result?.room_name ?? 'this Room';

  switch (result?.outcome) {
    case 'joined':
      return page(`You're verified!\n\nYou've joined ${roomName}. Reopen the Chasien app to see it.`);
    case 'already':
      return page(`Already verified.\n\nThis link has been used to join ${roomName}. Reopen the Chasien app to see it.`);
    case 'expired':
      return page('This verification link has expired.\n\nGo back to the app and request a new one.', 410);
    case 'mismatch':
      return page('This verification link is invalid.\n\nGo back to the app and request a new one.', 403);
    default:
      return page('This verification link is invalid.', 404);
  }
});
