# Phase 11 — Production backend & real email

> Study-book style: what exists, why each call was made, how the code
> works, and what went wrong along the way. This is the phase that takes
> Chasien off the laptop: a hosted Supabase project, real email, the app
> running against it, and every file moved to Cloudflare R2. It was built
> in six slices between 2026-11-10 and 2026-12-02. Before each one, the
> plan went to Thenuja with what it touches and a recommendation, and
> their decisions shaped it. Every write to production was asked for
> first, and checked read-only before and after.
>
> Three principles run through it:
> - **The backend doesn't know which stack it's on.** Nothing in the
>   database or the functions has the local address written into it; each
>   project carries its own settings (Vault, function secrets).
> - **Production is touched on purpose, and checked.** A dry run, a
>   read-only look, the write with Thenuja's OK, then a read-only look
>   again.
> - **Moving storage meant moving the protection.** On Supabase Storage,
>   RLS policies decided who could see a file. R2 knows nothing about
>   Rooms, so that decision had to move into code of our own before a
>   single file could go there.

**Goal:** the backend is real for anyone, not just reachable from this
machine.
**Exit condition (from `docs/roadmap.md`):** someone not on your network,
on a real phone, with a real email address you don't control and no
`127.0.0.1` anywhere, can sign up, receive an actual confirmation email,
and log in. *Met 2026-12-02.*

---

## 1. What this phase produced

| Slice | What | Where |
|---|---|---|
| 1 | The database finds its Edge Functions through Vault; SMTP over TLS; plain-text pages | `20261110100000`, `call_edge_function()`, `docs/hosting.md` |
| 2 | Sign-up and password reset by a 6-digit code, not a link | `supabase/templates/`, `app/confirm-email.tsx`, `app/forgot-password.tsx`, `lib/auth-codes.ts` |
| 3 | The hosted project: linked, 90 migrations, nine functions, Vault, an app admin | project `bihcnyzempsvwhklegkl` (Singapore), `docs/hosting.md` |
| 3+ | Every function pins its `search_path`; a daily keep-alive | `20261126090000`, `.github/workflows/keep-alive.yml` |
| 4 | Real email through Resend from `noreply@chasien.com` | `config.toml` `[remotes.production]`, DNS at Namecheap |
| 5 | The app on production, Phase 2's checks there, push, cron, a backup; two fixes | `20261201120000`, `hooks/use-on-foreground.ts` |
| 6 | Every file on R2, behind a `media` gate function | `20261202120000`, `20261202130000`, `supabase/functions/media`, `_shared/storage.ts` |

Slice 6 was itself four parts: 6.1 a Cloudflare account and a test run of
presigned URLs; 6.2 the gate, built beside Supabase Storage; 6.3 the app
switched to it and Supabase Storage closed; 6.4 production.

Between slices, found along the way and fixed in their own commits: Explore
drew a coloured band on an empty backend (slice 4); Reply didn't open the
keyboard, and a second tap on your poll answer now clears it (2026-11-26);
a tall video in a post drew as a narrow column (2026-12-02).

The security re-check, `node supabase/tests/run.js --live`, grew from 521
checks at the end of Phase 10 to **655** at the end of this phase, every
one passing.

---

## 2. Decisions, and the reasoning behind each

### 2.1 Codes in the email, not links
The confirmation email used to hold a link to `127.0.0.1`. Hosted, it
would have needed a redirect URL pointing at a web page or a deep link,
and it breaks when the email is opened on another device. A 6-digit code
needs none of that: the person types it into the app they're already in.
Password reset came along the same way; before this phase, someone who
forgot their password was locked out for good.

### 2.2 One project, production, no staging
Two free projects would each pause on their own and every migration would
be pushed twice. The project is in **Singapore**: Mumbai was the plan, for
testers in Sri Lanka and India, and Singapore is what was created (a
region can't be changed afterwards; a first attempt in Sydney was deleted
while empty).

### 2.3 The database finds its functions through Vault
Four jobs call Edge Functions from inside the database: two push triggers
and two cleanups. Each had `http://edge_runtime:8081` and the demo key
written into its migration, so on a hosted project they'd have called
nothing, silently. `call_edge_function()` reads the address and the anon
key from Vault, set once per project. The re-check refuses an address or
key written into a trigger or a job again.

### 2.4 An Edge Function's page is plain text
Hosted Supabase serves an Edge Function's HTML as plain text on its
default domain, so the domain-verification link's page would have arrived
as its own source. Plain text also can't be injected into: the Room's
name, which anyone chooses, used to go into the HTML unescaped.

### 2.5 Production writes are asked for, and checked
The Supabase CLI detects an AI agent and then never prompts: a hosted
write needs `--yes`, and the CLI says to ask the person first. Every
production write in this phase was asked for in plain words, preceded by
a dry run or a read-only look, and followed by one. Read-only SQL runs
with `db query --remote --read-only`. Secrets never go through the chat:
they're read from gitignored files (`supabase/.env.hosted`,
`supabase/.env.r2.local`) into the CLI without being printed.

### 2.6 Email through Resend, and the limits that came with it
Resend verified `chasien.com` with DKIM, two sending `CNAME`s and DMARC
`p=none`; receiving stays off, so Namecheap's mail forwarding keeps
working. Auth's SMTP settings sit in `[remotes.production]`, so the local
stack keeps Mailpit. The diff before the push caught production about to
get the local file's limit of **2 emails an hour**; it has 30.

### 2.7 Opening a verification link is one transaction
Testing on production turned up that `verify-room-email` made four calls
in a row, with its two writes (mark verified, add the membership)
separate and their errors unchecked: a failed membership write still said
"You've joined", and it overwrote any role with `member`. Now
`confirm_room_email_verification()` does it all in one transaction,
locks the request row, and leaves an existing role alone.

### 2.8 Files moved to R2, and the protection moved into a function
R2 charges nothing for downloads, which is what keeps clips affordable.
But R2 checks nothing except a URL's signature. The 15 policies on
`storage.objects` (read, upload and delete for five kinds of file) became
`media_access()`, rule for rule, using `room_rank()`; the daily limit,
sizes and types became `authorize_media_upload()`. The `media` Edge
Function asks them, then signs a short-lived presigned URL. One rule was
made stricter on purpose, with Thenuja's agreement: a chat file now needs
an approved, unbanned participant, the same rule as the messages
themselves.

### 2.9 An upload URL is locked to the file's size and type
A test run on R2 and on the local stand-in showed both refuse an upload
whose length or type differs from the one signed into its URL. So the
function signs exactly what it checked, and there's no "confirm upload"
step: a modified app can't upload anything bigger or of another kind.

### 2.10 Supabase Storage is closed to the app
All 16 policies on `storage.objects` were dropped (15 rules and the
50-a-day one). Leaving any would be a second way in, round every check.
The security re-check now holds it: no policy on `storage.objects`.

### 2.11 Locally, Supabase Storage stands in for R2
R2 can't run on the laptop. Supabase Storage speaks the same S3 protocol,
presigned URLs included, so the same code runs against both; only the
address and the keys differ. No extra container, which matters on this
laptop's memory.

### 2.12 Kept alive, and backed up by hand
A free project pauses after a week without requests; a daily GitHub
Action calls the one function open without a session and fails loudly if
the project doesn't answer. Backups are a `supabase db dump` by hand
(monthly, and before every migration pushed), kept in Thenuja's Google
Drive, not in a scheduled job, because a dump holds every email address.
The data dump leaves out `auth.sessions` and `auth.refresh_tokens`: a
refresh token in a backup is a login.

---

## 3. Code walkthrough

### 3.1 Calling a function from the database (slice 1)
`call_edge_function(name, body, timeout)` is SECURITY DEFINER, because
Vault is readable only by its owner and the triggers run as whoever
inserted the row. With Vault unset it logs a warning and returns, so an
insert is never stopped by a missing setting. The push triggers send only
the row's id; the functions read the row themselves.

### 3.2 The code screens (slice 2)
`lib/auth-codes.ts` wraps the four Auth calls and turns their error codes
into sentences. `confirm-email.tsx` is an auth route (a correct code signs
in, and AuthGate takes them to Home); `forgot-password.tsx` is a public
route, or the new session would bounce it to Home before the password was
set. The reset screen says "if there's an account for …", because Auth
answers the same either way.

### 3.3 Noticing a verification from another app (slice 5)
`hooks/use-on-foreground.ts` runs a callback when the app returns to the
foreground. `verify-email.tsx` uses it to check the membership once on
the way back from the mail app, and only while it's the screen on
display, then goes into the Room.

### 3.4 The gate's rules (slice 6.2)
`media_access(user, kind, action, paths)` returns which paths the user
may read, upload or delete. Paths are `<room or conversation>/<uploader>/<file>`
(`<user>/<file>` for profile pictures), so each rule reads the first
folder for membership and the second for ownership, as the old policies
did with `storage.foldername()`. It's asked by the `media` function as
the service role, about the caller it verified, which is why it uses
`room_rank()` rather than the `is_room_*` helpers (those answer only
about `auth.uid()`).

### 3.5 Recording an upload (slice 6.2)
`authorize_media_upload()` checks, in order: the path's exact shape (ids
where the app puts them, a 32-hex file name), the type against the file's
extension (`.jpg`, `.mp4`, `.m4a` only), the size against the kind's
limit, the rule, and 50 uploads in 24 hours under a per-person advisory
lock. Then it inserts the `media_files` row. Errors carry a sentence and a
code the function maps to 400, 403 or 429.

### 3.6 Signing a URL (slice 6.1–6.2)
`_shared/storage.ts` uses `aws4fetch` with `signQuery` and `allHeaders`,
so an upload URL signs `content-length;content-type;host`. Locally it has
two addresses: the app's URLs are signed for `127.0.0.1:54321`, while the
function itself, inside Docker, calls `host.docker.internal:54321`.
`kong:8000` doesn't work: storage checks the signature against the host
as seen from outside. With no `STORAGE_S3_*` secrets it refuses to run
anywhere but the local stack rather than guess.

### 3.7 The app's seam (slice 6.3)
In `lib/mediaUtils.ts`: `uploadBase64` and `uploadLocalFile` ask `media`
for an upload URL for exactly these bytes, then PUT them there with
`fetchWithTimeout` (exported from `lib/supabase.ts`, which gives a
presigned PUT the 5-minute upload timeout). `signBucketUrls` asks for read
URLs in chunks of 100. `cachedImageSource` keys a photo by kind and path,
so a photo still downloads once. A failed `media` call is rethrown as it
is, so `errorMessage()` still recognises a `FunctionsFetchError` and says
"No connection". Screens didn't change: they pass the same bucket names
and paths as before.

---

## 4. Bugs and findings

- **The jobs and push triggers had the local address written in** (slice
  1). On a hosted project: no pushes, no cleanup, no error anywhere.
- **`config push` was refused on the free plan** (slice 3): custom email
  templates need a custom SMTP provider, and the push is all-or-nothing,
  so even the code length stayed at 8. Resend came first, then the push.
- **Production was about to get 2 emails an hour** (slice 4), caught by
  the diff.
- **Explore drew a band of colour on an empty backend** (slice 4): the
  seed's long list had always hidden it.
- **Four functions had no pinned `search_path`** (slice 3, fixed
  2026-11-26); the re-check now covers every function.
- **The re-check failed on a fresh clone** (2026-11-26): two checks
  leaned on local data made by hand.
- **Production signs tokens with ES256**, the local stack with HS256
  (slice 5). The gateway accepts both; Auth refuses a token after log-out
  (`session_not_found`), the database accepts it until it expires.
- **After verifying by email, the app stayed on "Check your inbox"**
  (slice 5): returning from the mail app isn't a navigation focus change.
- **`verify-room-email`'s writes weren't one transaction** (slice 5).
- **The first data dump held a live refresh token** (slice 5), and the
  laptop's Documents folder syncs to an organisation's OneDrive, so the
  backup was written elsewhere.
- **The R2 secret was pasted twice into the access-key line** (6.1),
  caught by comparing lengths and equality without printing either.
- **A `CASE` inside a PL/pgSQL `IF`** ends the condition at the CASE's own
  `THEN` (6.2): "syntax error at end of input". Found by applying the file
  in a rolled-back `psql` transaction.
- **The local Edge Function runtime never reloads edited code** on this
  Windows laptop, and a new function needs the stack stopped and started
  (6.2; running-locally.md gotchas 13, 9, 17).
- **Storage refused the function's own requests signed for `kong:8000`**
  (6.2), found by signing the same delete for several hosts.
- **There were 16 policies on `storage.objects`, not 18** (6.3): an
  early count included a dropped-and-recreated one.
- **A tall video in a post drew as a narrow column** (6.4's test): the box
  was `width: '100%'` with `aspectRatio` and `maxHeight`, and the layout
  engine gave up the width once the cap bit. It had always been so.
- **A typo in a sign-up address** (the exit check): a domain with no mail
  servers, so the code could never arrive; that account stays
  unconfirmed until something removes it.

---

## 5. Verification: what was actually tested

- **Slice 1:** a notification and a message went trigger → pg_net →
  function (200); both cleanups answered 200; with Vault's secrets
  removed in a rolled-back transaction, an insert still went through.
  `run.js --live`: 523.
- **Slice 2:** over the API (14 checks, saved as
  `phase11_slice2_live.js`) and on the A14: codes, wrong codes, reset,
  old password refused. `run.js --live`: 537.
- **Slices 3–4:** read-only after every push (migration count, triggers,
  jobs, buckets, functions over HTTPS); a real sign-up from the A14 got
  its code from `noreply@chasien.com`.
- **Slice 5, on production from the A14:**
  - the app admin;
  - sign-up, log in and out, and reset, by code (the code arrived and was
    entered within 37 s);
  - 16 of 16 token checks over the API: refresh, edited, re-signed,
    unsigned and garbage tokens refused, the refresh token dead after
    log-out;
  - a real domain-verification email, its link joining the Room;
  - both push paths, chat and activity, on the phone in about 2 s;
  - the four cron jobs: 1,003 runs, 0 failures;
  - the first backup; the test account deleted in the app.
  `run.js --live`: 555.
- **6.1:** 12 checks of presigned URLs, on R2 and on the local stand-in:
  upload, a bigger file refused, another type refused, read, a range
  request, an edited URL refused, an expired URL refused, delete.
- **6.2:** `phase11_slice6_suite.js` (65 checks: every rule by kind,
  action and person; the limits; the closed doors) and
  `phase11_slice6_live.js` (23). `run.js --live`: 645.
- **6.3:** the three older scripts moved to the gate with the same checks;
  account deletion, both cleanups and an admin's evidence URL checked
  against storage itself (`404` after). On the A14 against the laptop,
  every kind of file went through the gate. `run.js --live`: 655.
- **6.4, production:** read-only after the writes; on the A14, every kind
  of file went to R2, and `media_files` and a listing of the bucket
  agreed (10 and 10); a non-member saw nothing until joining.
- **The exit condition:** a friend's university address, whose mail runs
  on Microsoft 365, got its code in the inbox; sign-up to code took 28 s;
  they logged in.

### 5.1 Known limits, and what was not covered
- **iOS** is untested, as in every phase so far.
- **Web uploads to R2 on production** would need a CORS policy on the
  bucket. The phone app doesn't; web reads use `<img>` and `<video>`.
- **Unconfirmed sign-ups accumulate.** Nothing removes them yet.
- **A story video wasn't tried** on either stack (the stories tested were
  photos). It uploads through the same function as the post clips that
  were (`uploadLocalFile`). A chat photo and a profile picture, not tried
  locally in 6.3, were tried on production in 6.4.
- **82 advisor warnings** stay: 25 deliberate function grants, 2 Auth
  settings, and 55 performance hints (`auth.uid()` per row in policies).
- **Backups are by hand**, and only the database: files on R2 aren't in a
  dump.
- **The keep-alive stops** if the public repo goes 60 days without a
  commit; GitHub emails first.
- **An empty-message `Web ERROR`** showed once in Metro's log during the
  6.4 test and didn't come back; its cause wasn't found.

---

## 6. Concepts worth knowing before the APK Beta Phase

- **Two stacks, one codebase.** `mobile/.env.local` points at the laptop,
  `mobile/.env.development.local` (loaded first) at production. Metro
  prints which it loaded; restart it with `--clear` after switching,
  because the values are baked into the bundle. A release build gets them
  as EAS environment variables instead.
- **What a presigned URL is.** A URL with a signature over the method, the
  path, the host, the headers named in it, the time it was signed as of,
  and how long it lasts. Change any of them and the storage refuses it.
  Who gets one is decided before signing; the storage itself never asks.
- **Why video URLs are the same all day.** expo-video's cache keys on the
  full URL, so a URL signed again is a new cache entry. (This was built
  just after the phase closed, as the APK Beta Phase's first item;
  `presignStableRead()`.)
- **Vault and function secrets are per project.** Nothing in git says
  where production is; `docs/hosting.md` is the runbook for setting it all
  again from nothing.
- **`--remote` and `--yes`.** The CLI targets the local stack unless told
  otherwise, and refuses a hosted write without consent.

---

## What's next

The APK Beta Phase: a private Android build for a few testers. Its clip
cache and feed autoplay are already built and on production (decision-log,
2026-12-02). Next is clip compression, which needs a new native library
and a new dev client, then an `eas.json` with an APK profile, one release
signing key kept forever, version numbering, crash reports, notification
icons and channels, and a smoke test of the release build on the A14.
Alongside it, the Business & legal track's part A has to be settled
before Phase 12's $25 Play Console payment.
