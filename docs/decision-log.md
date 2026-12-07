# Chasien — Decision log

Append-only journal. Newest entry on top. Each entry: what we decided, the
context at the time, why, what we considered instead, and what would make us
revisit it. This is the "why" behind `architecture.md` — that file says what
we're doing now, this file says how we got there.

---

## 2026-12-07 — Four fixes from testing the APK: profile photos everywhere, "Joined", grey icons, a warning before removing

Thenuja listed four problems after using the standalone APK, and chose a
fix for each. All four were tried on the A14 and work.

**1. Profile photos wherever a person appears** (option B, the widest of
the three offered). Only the profile screen and its edit screen loaded
the photo; every other avatar drew the first letter.
- **The data was already readable.** `profiles.avatar_url` is in the
  table's column grant (20261002130000) and any signed-in person may
  read a profile photo (`media_access()`, 20261202120000). So each
  query that reads a person's handle and name now reads `avatar_url`
  too: posts and clips, tagged people, likes, comments, taggable
  members, stories, chat messages, notifications, friends, blocked.
  No database change for those.
- **One shared signer, `lib/avatars.ts`,** rather than each screen
  signing its own photos. Every avatar that mounts in the same moment is
  signed in one `media` request; a URL is reused by every screen for
  45 minutes (they live an hour). `<Avatar photoPath>` reads it through
  `useSyncExternalStore`, with the letter underneath until the photo
  arrives and for anyone without one. Considered: signing per screen,
  as the profile screen does. Rejected, because a feed would sign the
  same face once per post, and a dozen screens would each need the
  same code.
- **Two places read people through the database,** so they needed a
  migration (20261207100000): `search_profiles()` returns `avatar_url`
  (a new output column means drop and create, so its grant is given
  back in the same file), and `my_inbox` adds both DM people's paths.
  Both stay SECURITY INVOKER; nothing becomes readable that wasn't.
  The app reads the new inbox columns as optional, so it works against
  a database that doesn't have them yet. **On production 2026-12-07**,
  with Thenuja's OK: a dry run first, then a read-only check that the
  function, the view and their grants came out as on the local stack.
- **Why a changed photo shows everywhere:** content doesn't keep a copy;
  it's read with the author's current `avatar_url`, and each upload has
  a new path, so no cached URL or image stands in for the new one.
- **Checked:** the security re-check (662 of 662, `--live`); every new
  query through the local API as test users, and an outsider still
  getting zero posts, messages and stories; on the A14, the photo in the
  story bar and on posts.

**2. Explore: "Open" on a Room you're already in.** The button said
"Open" but ran `joinRoom()`, which the server refused ("already a
member"). Now a grey **Joined** that does nothing (`app/discover.tsx`,
and the same button in `app/search.tsx`). Two things only the phone
showed:
- A fill of `colors.surface` vanished against the card, which is the
  same colour. It's `colors.divider` now.
- **A `disabled` Pressable passes the tap to the Pressable around it,**
  so tapping "Joined" opened the Room through the card. The button is
  now never `disabled`: when it can't act it takes the tap and ignores
  it, and sets `accessibilityState.disabled` for screen readers. Worth
  remembering for any button inside a pressable card.

**3. Grey icons, not colour emoji, as icons.** "📷 Photo" and "🎤 Voice
message" in both chat lists, "📊 Poll" on a profile and its preview
card, and a "📷" prefix on Home sat oddly beside the app's own line
icons. A new `components/PreviewLine.tsx` draws one line with a small
grey icon; `messagePreview()` in `lib/chat.ts` says which icon and word a
chat row gets; Home's preview carries an `icon` field instead of an
emoji in its text. Emoji reactions stay: people chose to send those.

**4. A warning before removing a photo or video from a draft.** The
review screen's × removed at once, and a shot from the in-app camera
exists nowhere else. Now a trash icon and a `ConfirmModal`, worded by
where the item came from: a gallery item "stays in your gallery"; a
shot taken in Chasien "isn't saved anywhere else". A gallery item has an
`assetId` and a shot doesn't, which is how the app tells them apart.

---

## 2026-12-07 — The camera: a shot opens on review, and video in the Post tab and stories

Found testing the first standalone APK. Nothing was broken in the
release build itself; the release only made it visible.

**New Story couldn't record video.** Its one "Take photo or video"
button asked expo-image-picker for both kinds. On Android there's no
camera request for both, so expo-image-picker sends the take-a-picture
one (`ACTION_IMAGE_CAPTURE`) unless the request is videos-only. Now two
buttons, "Take photo" and "Record video", each asking for one kind
(`captureWithCamera()` in `lib/media.ts`). A video over 60 s is refused
as a gallery pick is, in case a camera app ignores the limit.

**New Post's camera worked, but nobody could tell.** A photo went into a
hidden list and only switched on "Next". Thenuja's choices:
- **1A:** a shot opens straight on the review screen, on that shot, with
  an **"Add more"** button back to the camera and gallery (hidden at 10
  items). The same after a recording stops. A failed shot says so on
  the camera.
- **2A:** the two story buttons above.
- **3B:** a **Photo | Video switch** on the Post tab's camera, so a post
  can mix photos and videos taken in the app. The microphone is asked
  for only when Video is chosen, and without it a video records silent
  (`mute`) instead of failing.

Considered for New Story: the in-app camera (expo-camera) instead of
the phone's camera app. Left for later; two buttons fixed the bug.

`components/create/MediaGridPicker.tsx` holds the change. A shot hands
the parent the post's whole list with a flag saying a shot was taken,
and `create-post.tsx` opens the review on it (`PostMediaCarousel`
gained an `initialIndex`). "Next" during a recording stops it and goes
on with the video. A lone video recorded on the Post tab is sized from
the player, so it shows at the right shape in the feed.

**Seen while testing, not a bug in the app:** the A14's USB link
dropped, and the development build hung loading the compressor (it
comes from Metro the first time, through `import()`). When it failed,
the story went up uncompressed, 13 MB, as agreed for a failed
compression. A standalone build has the code inside, so it can't
happen there.

---

## 2026-12-03 — The first standalone APK, built on EAS

Thenuja asked for an APK that works on any internet connection, not a
development build that needs this laptop's Metro. That's the APK Beta
Phase's `eas.json` item.

**Why EAS rather than this laptop.** A release build made here would
point at the local stack: Expo reads `.env.local` (`localhost`) for a
release build, and `.env.development.local` (production) only in
development. EAS already held the Phase 6 upload key as the project's
default Android key (alias `chasien-upload`, 2026-09-01), and the
project's tracked files are a few MB.

**`mobile/eas.json`:**
- `apk` (an APK for sideloading, EAS environment `preview`) and
  `production` (an AAB for Play, environment `production`).
- **Node 24.23.0, exact.** The roadmap said `24.x`; EAS refuses a range.
- **Version codes come from EAS** (`appVersionSource: remote`,
  `autoIncrement`). The first good build is `versionCode` 3; a failed
  upload used 2.
- **`EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` are
  EAS environment variables** in `preview` and `production`. Both end up
  inside the app anyway; the anon key is public by design.

**An eas-cli bug on Windows, and `.easignore`.** The first upload was
411 MB and failed. eas-cli 27 reads each folder's `.gitignore`, but
compares the folder `mobile/` with Windows paths like `mobile\android`,
so `mobile/.gitignore` never applied and the native build output went
in. It also warned, wrongly, that `google-services.json` isn't checked
in. **Workaround:** a root `.easignore`. While it exists eas-cli uses it
alone, from the repo root, so the slashes don't matter. It repeats every
rule in the four `.gitignore` files, so **it must change when they do**
(its header says so). Checked by running eas-cli's own filter over the
repo before uploading: 349 files, about 5 MB, git's own set, with no
env file, key or `android/`. The second upload took 2 seconds.

**The APK:** 153 MB (native code for all four chip types; trimming to
the two ARM ones is for later), signed with the upload key (same
SHA-256 as EAS lists), `versionCode` 3, not debuggable, the hosted
project's address inside and `localhost:54321` nowhere. On the A14, its
two post videos reached production at 1.47 MB and 0.96 MB: compression
works in the release build.

**Not done by this:** backing the signing key up off the laptop, the
release smoke test, notification channels and icon, crash reports, a
smaller APK. They stay APK Beta Phase items.

---

## 2026-12-02 — Clip compression: 720p at about 2 Mbit/s, on the phone

The second half of the APK Beta Phase's clip item. Clips went up as
recorded, so `MAX_CLIP_SECONDS = 60` existed only to keep a raw file
under 25 MB.

**The library: `react-native-compressor` 2.0.6** (with
`react-native-nitro-modules` 0.37.2; MIT). Supports the New
Architecture, RN 0.75+, Android SDK 24+, with releases through 2026.
It's a new native dependency, so a new development build. Its config
plugin, added by `expo install`, turns out to do nothing (autolinking
links it). Read in its Android code, since the README doesn't say:
H.264 in an MP4 rewritten with the index at the front (playback starts
before the download ends), rotation handled for portrait recordings,
audio copied as it is, frame rate kept up to 60, one output file in the
cache folder. Importing it on web throws, so it's loaded with
`import()` on the phone only, like `expo-notifications`.

**Thenuja's choices:** 720p (longest edge 1280) at about 2 Mbit/s, about
15 MB a minute; if shrinking fails, upload the original when it's
25 MB or less, otherwise say so ("This video is over 25 MB and couldn't
be made smaller"); keep 60 seconds.

**The code:** `uploadVideoFile()` in `lib/mediaUtils.ts` shrinks
(`preserveMetadata: false` drops location and date), uploads, then
deletes its copy (`expo-file-system`; the library's `clearCache()`
empties a whole folder). Posts (`lib/media.ts`) and stories
(`lib/stories.ts`) both use it, and the composers show "Preparing
video… 40%" before "Uploading…". `MAX_VIDEO_BYTES` and the message are
in `constants/limits.ts`. No server change: the 25 MB limit in
`authorize_media_upload()` stays as the backstop, because a modified
app can skip compression.

**Measured** on the standalone APK (entry above): post videos of
1.47 MB and 0.96 MB.

---

## 2026-12-02 — Phase 11 closed: sign-up email reaches a Microsoft-hosted inbox too

Phase 11's exit condition: someone not on Thenuja's network, with an
email address Thenuja doesn't control, signs up, gets a real
confirmation email and logs in. Every earlier check had used Thenuja's
own inboxes: Gmail, its `+test` alias, and an IIT address, which is
Google Workspace.

**The check.** A friend of Thenuja's signed up with a university
address on `students.nsbm.ac.lk`.
- **Its mail servers are Microsoft's**
  (`students-nsbm-ac-lk.mail.protection.outlook.com`): Exchange Online
  Protection, the filtering an Outlook address meets, and the case
  still untested.
- **The code landed in the inbox.** Production: created 16:33:44, code
  entered 16:34:12, then a sign-in.

So mail from `noreply@chasien.com` (Resend, with SPF, DKIM and DMARC
`p=none`) gets through both Google's and Microsoft's filtering.

**A first attempt a minute earlier** used `student.nsb.ac.lk`, which
has no mail servers at all: a typo. Its account stays
unconfirmed. It can never be confirmed, yet it holds a handle and an
email address.
- Supabase doesn't remove unconfirmed sign-ups by itself, and nothing
  here does yet.
- **A follow-up worth planning:** a cleanup job for sign-ups left
  unconfirmed past a few days (CLAUDE.md: what accumulates needs one).
- The code screen already shows the address the code went to
  (`confirm-email.tsx`: "We sent a 6-digit code to …"), which is likely
  how the typo was caught, followed by a second sign-up.

**Phase 11 is done:** slices 1–6 and the exit condition. Next is the
APK Beta Phase, whose clip cache and autoplay are already built.

---

## 2026-12-02 — The clip cache and feed autoplay (APK Beta Phase, first item)

The first part of the APK Beta Phase's clip item, built locally:
autoplay together with the cache (Thenuja's option A). Compression is
split off: it needs a new native library and a new dev client.

**Why a cache needed stable URLs.** expo-video 57 caches with
`useCaching: true`, but it has no cache-key option. Read in its native
source:
- **Android:** `CacheDataSource` with no key factory, so the key is the
  full URL.
- **iOS:** the cache file is a SHA-256 of the full URL.

A presigned URL signed again has a new date and signature, so it's a
new cache entry. So were the feed and the clips viewer, and every
reload.

**Decided (Thenuja: 1a, 2a, 3a):**
1. **A video's read URL is the same all day.**
   - `presignStableRead()` (`_shared/storage.ts`) signs as of 00:00 UTC
     for 48 hours, using `aws4fetch`'s `datetime`;
   - `media`'s `sign_read` uses it for `.mp4`;
   - photos and voice notes keep 1-hour URLs (photos cache by path
     already).
   - **The cost:** a copied video URL works for up to 48 hours instead
     of 1. Only callers `media_access()` allows are given one, and a
     member could screen-record anyway.
   - Considered instead: 6 h / 12 h, or keeping 1 h (only loops saved).
2. **Autoplay in the feed, for clips and videos in posts.**
   - The topmost post at least 60% visible plays.
   - Only while the screen is focused and the app is active.
   - Looping, muted by default (one in-memory setting,
     `lib/feed-sound.ts`), with `audioMixingMode: 'auto'` so other apps'
     audio carries on.
   - Videos in regular posts keep native controls.
3. **A 512 MB video cache** (`lib/video-cache.ts`), set as the root
   layout module loads, before any player exists. expo-video only
   accepts the size then. The default is 1 GB.

**Changed from Thenuja's test of it:**
- **The ▶ "tap to play" badge** showed until autoplay started. It's
  gone from the feed (kept where cards don't autoplay).
- **A tap in the middle third of a clip pauses and resumes it** in the
  feed, with ▶ only while paused. Anywhere else opens the clips viewer.
- **The pause is forgotten** when the post leaves the screen.

**A compiler refusal.** `player.muted = …` in an effect failed
`react-hooks/immutability`, which would leave the carousel uncompiled.
The player is a handle to a native object, set by property like a DOM
node, so the assignment moved to a module-level `setPlayerMuted()`.

**Checked:**
- **On the A14 against the local stack,** counting storage's own
  request log for mara's 11.8 MB clip:
  - one download at 10:36:13 (three requests: the start, the MP4's
    index, which sits at the end of the file, and the rest);
  - then **none** through 10:45:38, while it looped in the feed, was
    scrolled away and back, was opened in the clips viewer, the app
    went to the background, and the app was closed and reopened;
  - meanwhile the app signed URLs 11 times, all identical for the clip.
- **`phase11_slice6_live.js`:** 40 (+7: the identical URL, its date and
  lifetime, the bytes, a range request, the outsider, a photo's 1 h).
- **`run.js --live`:** 662 of 662.
- **App checks:** typecheck and lint clean; the compiler shows 127
  components, 0 skipped.

**Not yet:** the `media` function on production (it needs a deploy).
Until then, the hosted project hands out 1-hour video URLs, and the
cache only saves loops.

**Noticed for compression:** the test clip's index is at the end of
the file, which costs the player an extra request before it can start.
Compressed files should be written with it at the start ("faststart").

---

## 2026-12-02 — Slice 6.4: production on R2, and Phase 11's slices done

**The three production writes** (Thenuja's OK: "do the three production
writes"):
1. **Five `STORAGE_S3_*` secrets** through a temporary file outside the
   repo, built from `supabase/.env.r2.local` without printing a value,
   deleted straight after.
2. **`db push --remote`:** `20261202120000` and `20261202130000` (94
   migrations).
3. **`functions deploy`:** `media`, `cleanup-expired-stories`,
   `cleanup-unused-media`, `delete-account` and `moderate`, each bundling
   `_shared/storage.ts`.

Push first: the functions call the new database functions. Production
had 0 files in Supabase Storage, so nothing had to move.

**Checked read-only after:**
- 0 `storage.objects` policies, and `within_upload_quota()` gone;
- the gate functions run for the service role only;
- `media` answers `401` to no key and to the anon key with no session;
- R2 empty, at 0 files.

**On the A14, against production.** Thenuja tested as `thenuja` in a
public Room "Test", not with a throwaway `+test` account as planned.
- **Every kind went to R2:** post photo and clips, a story, a chat photo
  and voice note, a profile picture and banner, a Room banner.
  `media_files` and a read-only listing of the bucket agree, 10 and 10.
- **`thenu`, in the browser,** joined the Room and saw the media.
- **Notifications for `thenu`** reached push, which answered "no
  registered devices", correctly: `thenu` is on the web only.

**Decided:**
- **"Test" stays on production, invite-only.** Keeping `thenuja` means
  keeping its Room, because the app has no "delete Room". Invite-only
  takes it out of Explore.
- **No CORS policy on the bucket.** The phone app doesn't need one, and
  a browser's `<img>`/`<video>` reads don't either. Only a web upload
  against production would. Checked in expo-image's web source: it
  `fetch()`es only an image that has headers, and ours have none.

**A bug the test turned up, fixed: a tall video in a post drew as a
narrow column.**
- **Cause, in `PostMediaCarousel.tsx`:** the box had `width: '100%'`,
  `aspectRatio` and `maxHeight`, and the layout engine kept the ratio
  over the width once the height cap bit.
- **Who it hit:** a regular post's video keeps its own shape, and a
  screen recording is about 1 : 2.2. So it hit any portrait video in a
  regular post, and portrait photos on short screens. Not R2's doing;
  it was always there.
- **Fix:** the box measures its width and sets height = min(width ÷
  shape, cap), and the media letterboxes inside. A video's stored
  `videoAspect` now wins over its raw track size.
- **Checked** on the A14: the post is full width, and a clip is
  unchanged.

**Seen, not solved:** one `Web ERROR` with an empty message in Metro's
log, its frame on the carousel's `FlatList`, before the fix loaded. It
didn't come back after the web app reloaded with the fix. Look again if
it reappears.

**With this, Phase 11's slices are all done.** Left: the sign-up with
someone else's email, which Thenuja put off. Next is the APK Beta Phase:
the clip cache with feed autoplay first (option A, 2026-12-02).

---

## 2026-12-02 — Slice 6.3: the app goes through the gate, and Supabase Storage is closed to it

The switch, on the local stack. Production is still on the pre-6.3 setup
until 6.4.

**Decided:**
- **All 16 `storage.objects` policies dropped**, the 15 per-kind rules
  and the restrictive 50-a-day one, with `within_upload_quota()`
  (`20261202130000`).
  - Leaving any would be a second way in, round the size, type, rule
    and quota checks in `authorize_media_upload()`.
  - The security re-check now holds it: "no policy on
    `storage.objects`".
  - The five old buckets stay, empty (production never had a file in
    them).
  - (An earlier count of "18 policies" in these docs was wrong. It
    counted policy lines across migrations, one of them a drop.)
- **`unused_media()` and `account_storage_paths()` read `media_files`,
  same rules,** and return `(kind, path)`.
  - A row whose upload URL was never used has no file and nothing
    references it, so the daily cleanup takes it.
  - Deleting a missing file counts as done.
- **Every function that deletes files deletes the file first, then its
  row.** A failure keeps the row, so the daily cleanup (or the next
  hourly run, for stories) tries again. A file with no row would be one
  nothing finds.
- **`moderate` returns a full presigned URL** (still 10 minutes) for
  each reported file that still has a row. It used to return a Supabase
  Storage path for the app to finish with its own Supabase address,
  which an R2 URL can't be.
- **The app's seam is the only app change.**
  - `uploadBase64`, `uploadLocalFile`, `signBucketUrls`,
    `cachedImageSource` and a new `deleteMedia` in `lib/mediaUtils.ts`.
  - Screens and the other `lib/` files pass the same bucket names
    (kinds) and paths as before.
  - A presigned PUT gets the 5-minute upload timeout:
    `fetchWithTimeout` is exported from `lib/supabase.ts`.
  - **A failed `media` request is rethrown as it is,** so
    `errorMessage()` still recognises a `FunctionsFetchError` by name and
    says "No connection". Wrapping it in a new `Error`, as some older
    `lib/` callers do, would lose that.
  - The two best-effort deletes never throw, as Storage's `remove()`
    didn't.

**Checked:**
- **`run.js --live`: 655 of 655**, with the data before and after the
  same. The three older scripts that uploaded to Supabase Storage now
  go through `media`, with the same checks. New ones:
  - account deletion removes the person's file (`404`) and its row;
  - the daily cleanup and the story cleanup remove files;
  - an admin's evidence URL opens the photo.
- **App checks:** typecheck and lint clean; the compiler check shows
  123 components, 0 skipped.
- **On the A14, against the laptop, as `mara`:**
  - a post photo and clip (11.5 MB), Grit Club's picture and banner, a
    story photo, a chat voice note (the stricter rule) and a profile
    banner all went through the gate into `chasien-media`;
  - none went into the old buckets;
  - Thenuja: "everything works".
  - A story video, a chat photo and a profile picture weren't tried.
    Each uses the same code path as one that was.

**From the same test, a request:** feed videos should autoplay, muted,
with a mute button. It's planned with the clip cache in the APK Beta
Phase (option A), because without a cache every scroll and every loop
downloads the clip again (roadmap).

---

## 2026-12-02 — Slice 6.2: the file gate, built beside Supabase Storage

The server half of moving files to R2. It's additive: the app still
uploads to and reads from Supabase Storage until 6.3, and nothing went
to production.

**What was built:**
- **`20261202120000_media_gate.sql`:**
  - **`media_files`:** kind, path, owner, size, type. Server-written:
    RLS on, no grant.
  - **`media_access(user, kind, action, paths)`:** the 15
    `storage.objects` policies, rule for rule, using `room_rank()`
    (asked by the service role about the caller the Edge Function
    verified).
  - **`authorize_media_upload(...)`:** path shape, type against the file
    name, the size limit per kind, the rule, and 50 uploads in 24 hours
    (under a per-person advisory lock), then the row. All in one
    transaction.
  - Neither function is granted to the app.
- **`supabase/functions/_shared/storage.ts`:** `aws4fetch` presigning,
  with a 10-minute upload URL signing `content-type` and
  `content-length`, and a 1-hour read URL; and a delete.
- **The `media` Edge Function:** `sign_upload`, `sign_read` (up to 100
  paths; unreadable ones are left out) and `delete` (own files). Gated
  like the others.

**Decided while building:**
- **A chat file needs an approved, unbanned participant.** That's
  stricter than the old `message-media` policies, which (from 20260815)
  took any participant row. They predate sub-group bans and requests
  (20260905). So a banned or pending sub-group participant could still
  read and upload its files, while `is_conversation_participant()`,
  which gates the messages, said no. The only rule that changed.
  Confirmed by Thenuja, with the narrowed types below.
- **Types narrowed to what the app sends:** `.jpg` `image/jpeg`, `.mp4`
  `video/mp4`, `.m4a` `audio/m4a`. The buckets also took PNG, WebP,
  QuickTime, AAC and MP3, which nothing uploads.
- **Paths checked strictly:** ids where the app puts them, and a
  `randomId()` file name.
- **The quota, `unused_media()` and account-deletion rewrites move to
  6.3.** While the app still uploads to Supabase Storage, they must keep
  reading `storage.objects`.
- **Locally, the function reaches storage at
  `host.docker.internal:54321`.**
  - The app's URLs are signed for `127.0.0.1:54321`.
  - The function's own calls are signed for the address it calls.
  - **Signed for `kong:8000`, storage refused them
    (`SignatureDoesNotMatch`).** Signed for `host.docker.internal:54321`,
    they pass. Found with a probe that signed the same delete for
    several hosts.
  - On R2 there's one address, so production isn't affected.
- **The local key pair is the Supabase CLI's fixed default** (the same
  on every local stack, checked against `supabase status`), used only
  when no `STORAGE_S3_*` secret is set. With none set, the function
  refuses to run anywhere but the local stack.

**Found while testing:**
- **A `CASE` inside a PL/pgSQL `IF` condition** ends the condition at
  the `CASE`'s own `THEN`: "syntax error at end of input". The first
  local apply failed and rolled back cleanly. Fixed by working the value
  out first.
- **The local runtime never reloads edited code on this laptop**
  (running-locally.md gotcha 13, now "every time"). A new function also
  needed the stack stopped and started (gotcha 9). Gotcha 17 is new.
- **The live script couldn't create an invite-only Room** with
  `return=representation`. Its creator can't see it until the owner
  membership exists, so RLS refuses. It uses a request Room.

**Checked:**
- `phase11_slice6_suite.js`, 65 checks: every rule, by kind, action and
  person, then the upload checks and the closed doors.
- `phase11_slice6_live.js`, 23 checks: real URLs. A bigger file and
  another type are refused by storage; nothing is given to an outsider;
  a deleted file is `404`.
- **`run.js --live`: 645 of 645**, with the data before and after the
  same.

---

## 2026-12-02 — Slice 6.1: presigned R2 links lock an upload to its size and type

Slice 6 moves files from Supabase Storage to Cloudflare R2 (decided
2026-11-24). R2 knows nothing about Rooms, so the 15 RLS policies on
`storage.objects` move into a `media` Edge Function that checks access
and hands out short-lived presigned URLs. It's planned in four
sub-slices (roadmap). 6.1 tested the pieces before any code.

**Set up:**
- A Cloudflare account with an R2 bucket, `chasien-media`.
- An **account** API token (not a user token, which stops working if
  that user leaves the account), with Object Read & Write on that one
  bucket and no expiry. Its S3 key pair is in the gitignored
  `supabase/.env.r2.local`.

**Tested** with a throwaway script, signing the way the Edge Function
will: `aws4fetch` 1.0.20, the library Cloudflare's docs show,
`signQuery` with all headers signed. Run against R2 and against the
local stack's Supabase Storage S3 endpoint
(`supabase status`: `STORAGE_S3_URL`, `S3_PROTOCOL_*`). Both, 12 of 12:
- **An upload link signs `content-length`, `content-type` and `host`.**
  - The exact file: accepted.
  - **A bigger file: `403`.**
  - Another type: `403`.
- **A view link:**
  - returns the bytes;
  - answers a range request with `206` (video seeking);
  - edited to point at another file, `403`;
  - expired: refused. R2 says `403 ExpiredRequest`, Supabase says
    `400 ExpiredToken`.
- **The server can `HEAD` a file for its size, and a delete link
  works.**

**Decided from it:**
1. **No "confirm upload" step.** Cloudflare's docs only promise that a
   signed `Content-Type` is enforced; the size was the open question.
   Since R2 refuses a body of another length, the `media` function
   signs the exact size and type it has checked against the limits.
   A modified client can't upload anything bigger or of another kind.
2. **Locally, Supabase Storage's S3 endpoint stands in for R2.** The
   same signing code, with only the address and keys differing. No
   extra container, which matters on this laptop's RAM
   (running-locally.md).
3. **One R2 bucket, with the five old bucket names as key prefixes**
   (agreed with Thenuja the same day)
   (`post-media/…`, `story-media/…`). The paths stored in the database
   stay as they are, and one CORS policy and one key cover it all.

**Cloudflare asked for a payment card** to switch R2 on, even on the
free plan (Thenuja, 2026-12-02). Usage within the free allowance is
still $0. Its docs only call it a "checkout flow".

**Still open:** the bucket's CORS policy for the web app, set in 6.4.

**Revisit** if R2 ever stops enforcing a signed `content-length`. The
6.1 script is the check: keep it in the tests when 6.2 adds a live
script.

---

## 2026-12-01 — Phase 11 slice 5, first half: the app on production, and a verification link in one transaction

The A14 ran the app against the hosted project for the first time, through
`mobile/.env.development.local` (hosting.md step 8). Checked against
production, with a second account (`thenuja_test`, a Gmail `+` address, so
the code lands in Thenuja's own inbox):

- **The app admin** (hosting.md step 6): `thenu` inserted into
  `app_admins`. Slice 3 is complete.
- **Sign-up, log in and out, and reset, by code, on the phone.** The code
  email arrived and was typed in within 37 s of signing up.
- **Phase 2's token checks, over the API** (16 of 16). The script ran in
  Thenuja's own terminal, so no password passed through Claude; it
  refused any address without a `+`.
  - a wrong password is refused;
  - refresh works;
  - edited tokens are refused by Auth (`403 bad_jwt`) and the database
    (`401 PGRST301`): `role` changed to `service_role`, another user's
    id, a replaced signature, an unsigned `alg: none` token, and
    garbage;
  - after log-out, the refresh token is refused.
- **A real domain-verification email, and its link** (Room "Slice 5
  test", `domain_verified`, `gmail.com`).

Two things learned:

- **Production signs tokens with ES256** (asymmetric signing keys); the
  local stack uses HS256. The Edge Function gateway's `verify_jwt` check
  accepts the ES256 tokens: `request-room-verification` ran for a real
  user. After log-out, Auth now refuses the old access token
  (`403 session_not_found`), while the database accepts it until it
  expires (an hour), as Phase 2 found.
- **Auth's audit log isn't written to the hosted database**
  (`auth.audit_log_entries` is empty), so sign-ins can't be checked
  there.

Two fixes, from Thenuja's test:

1. **After verifying, the app stayed on "Check your inbox".** The link's
   page can't link back into the app: it's plain text, because hosted
   Supabase serves an Edge Function's HTML as plain text
   (2026-11-10). And `verify-email.tsx` only checked the membership on
   navigation focus, which returning from the mail app isn't. Now
   `useOnForeground()` (new, `hooks/use-on-foreground.ts`, AppState)
   re-checks the membership on the way back, only while the screen is
   the one on display, and goes into the Room. Considered and left out:
   - re-checking every few seconds, which covers a link opened on
     another device but costs a query every few seconds per waiting
     person;
   - a link that opens the app directly, which needs Android App Links,
     a page at `chasien.com` and a native build. Phase 12 is where
     `chasien.com` pages are planned.
2. **`verify-room-email` made four calls in a row, its two writes
   separate and unchecked.** A failed membership write still answered
   "You've joined", and the next tap said "Already verified. You're a
   member", both untrue. It also overwrote the role with `member`.
   - Now `confirm_room_email_verification()` (`20261201120000`) does the
     lookup, the checks and both writes in one transaction. It locks
     the request row, so two taps can't both write, and leaves an
     existing role alone.
   - The page calls it once, and on an error says "you haven't joined
     yet".
   - SECURITY DEFINER, `search_path` pinned, no grant to the app's
     roles (the service role calls it, like `hit_rate_limit()`).
   - It also saves three round trips. Most of the wait Thenuja felt is
     outside our code: Gmail opening a tab, and the first run of a
     just-deployed function. Measured with a made-up token: 0.34–0.55 s
     warm, about 1 s after a quiet spell, in `ap-southeast-1`.

Checked with `phase11_slice5_suite.js` (18 checks: 14 fail before the
migration, 18 pass after; one uses a temporary trigger to refuse the
membership write, and the request stays unverified). The full re-check
`run.js --live`: 555 of 555. Pushed to production
(`db push --remote`, then `functions deploy verify-room-email`), then
on the A14:
- `thenu` left the Room and verified again;
- after tapping the link, switching back landed in the Room;
- production shows the new membership (22:16:58), a seat in General,
  and a member count of 2.

**Revisit** the every-few-seconds re-check if people verify on a laptop
and wait on the phone, and the direct link once `chasien.com` hosts
pages.

---

## 2026-11-26 — Every function pins its search_path, a keep-alive, and two fixes from the phone

Two Phase 11 loose ends built on the new laptop, plus what testing them
on the A14 turned up.

**1. `search_path` on the last four functions** (`20261126090000`).
- Supabase's advisor flagged four SECURITY INVOKER functions on the
  hosted project on 2026-11-11 (slice 3, entry below; lint
  `function_search_path_mutable`):
  - `set_updated_at()`, a trigger on 9 tables;
  - `enforce_single_level_comment_replies()`;
  - `validate_polymorphic_content_target()`;
  - `vote_poll(uuid, uuid)`.
- Without a pinned `search_path`, a function finds the tables it names
  through its caller's `search_path`.
- The security re-check covered SECURITY DEFINER functions only, so
  nothing caught them.
- **What changed:**
  - The migration has four `alter function … set search_path = public`.
    Body, owner, grants and SECURITY INVOKER stay as they were.
    `vote_poll` stays SECURITY INVOKER on purpose.
  - Every name in the four bodies resolves in `public`, in `pg_catalog`
    (`now()`) or is qualified (`auth.uid()`).
  - All four are PL/pgSQL, which the planner never inlines, so the SET
    costs nothing.
  - `security_invariants.js`: "every SECURITY DEFINER function pins its
    search_path" became "every function". `architecture.md` and
    `CLAUDE.md` state the rule.
- **Verified:**
  - **Control run:** the widened rule failed first, naming exactly the
    four.
  - After `supabase migration up`, 0 functions are unpinned and the
    grants are unchanged.
  - `run.js --live`: 535 of 537, with the data counts before and after
    equal. The 2 failures were already there and aren't this change;
    with the migration undone, the same 2 fail (see "Found" below).
  - **On the A14, as mara**, each changed function ran and the database
    shows the result:
    - switching a poll answer (`vote_poll`);
    - a comment reply (the reply trigger);
    - saving the profile (`set_updated_at` stamped `updated_at`).
  - Retracting a vote, checked in SQL as mara (rolled back): a second
    tap on the same answer removes it.
- **Not yet:** pushing to the hosted project, then
  `supabase db advisors --remote`. That needs Thenuja's login.
  *(Later the same day: pushed, Thenuja approving, from the new laptop
  with `supabase login` and no database password (see hosting.md, "The
  CLI"). The dry run listed only this migration and no seeds. The hosted
  project has 91 migrations, and the four functions show
  `search_path=public`. The advisor went from 86 warnings to 82, with no
  `function_search_path_mutable` left.)*
  - The other 82, recorded so they aren't rediscovered:
    - 25 are "SECURITY DEFINER function executable", on purpose: the
      functions the app calls, and signup's `text_is_allowed` for
      `anon`.
    - 2 are Auth settings: the leaked-password check and the MFA
      options.
    - 51 `auth_rls_initplan` and 4 `multiple_permissive_policies` are
      performance. The policies call `auth.uid()` per row, where
      `(select auth.uid())` runs once per query. A mechanical cleanup
      worth doing before real growth; not scheduled.

**2. Keep-alive** (`.github/workflows/keep-alive.yml`).
- A free project pauses after about a week without requests (hosting.md,
  step 9).
- **What it does:**
  - A daily GitHub Action (03:17 UTC, and by hand) calls
    `rpc/text_is_allowed`, the one function open without a session, so
    the request reaches Postgres itself.
  - The URL and anon key come from two repository secrets,
    `HOSTED_SUPABASE_URL` and `HOSTED_SUPABASE_ANON_KEY`.
  - `permissions: {}`.
  - It fails, and GitHub emails the owner, if the secrets are missing,
    the project doesn't answer, or the answer isn't `true`. So it also
    alarms if the project ever pauses.
  - curl retries timeouts, 429, 5xx and refused connections, but not a
    401.
- **Verified** by running the step's exact script:
  - against the local stack: passes;
  - with no secrets: fails, naming them;
  - against the hosted project with a wrong key: 401, fails in under a
    second.

  The first version retried that 401 four times (`--retry-all-errors`);
  changed.
- **Considered instead:**
  - a `pg_cron` job: activity inside the database doesn't stop the
    pause, and the project already runs hourly jobs;
  - a paid uptime service.
- **Known limit:** the repository is public. GitHub turns off scheduled
  workflows in a public repo after 60 days without a commit, and emails
  first.
- **Not yet:** the two secrets and a first manual run, which Thenuja does
  after the push. *(Later the same day: both secrets set, and run #1
  succeeded in 8 s.)*

**3. The security re-check passes on a fresh clone**
(`phase10_slice2_suite.js`). Two checks failed on the new laptop, with
or without the migration above:
- **`account_deletion_preview answers`** asked as tobi, who owns no Room
  in the seed, so it returned no rows.
  - Now it asks as eve, who owns the suite's Room, and checks that it
    names that Room with kwame, its admin, as successor.
- **`the report … reached the app admin`** needed an app admin, and
  `seed.sql` makes nobody one. On the old laptop mara had been made one by
  hand "for the test only" (2026-11-10 entry), which hid this.
  - Now the suite makes mara an app admin inside its rolled-back
    transaction, before tobi's report, and checks that the report reached
    **mara**.
- Still 52 checks, and nothing is left behind (`app_admins` is empty after
  the rollback).
- `run.js --live`: **537 of 537**, with the data counts before and after
  equal.

**4. Two things found testing on the A14, both fixed in the app.**
- **Reply didn't open the keyboard.**
  - Reply only set who you were replying to. Nothing focused the box;
    the app has no `.focus()` anywhere.
  - Fixed in both places with Reply:
    - `components/CommentsSheet.tsx` (the Room feed and the Clips
      viewer);
    - `app/c/[communityId]/post/[postId].tsx`.

    Each box has a `ref`, and Reply focuses it.
- **A second tap on your poll answer now clears your vote** (decided with
  Thenuja).
  - Single-choice polls used to ignore that tap (radio-button style; the
    card said "tap another option to change your vote").
  - `vote_poll()` always supported clearing: the same option twice
    deletes the vote. Checked in SQL as mara.
  - `PollCard.tsx` no longer returns early, and its on-screen update
    removes the answer. The hint now reads "…, or yours to clear it".
- **Verified on the A14:**
  - clear, re-pick and switch a vote;
  - Reply opens the keyboard in the feed's comments sheet and on the post
    page;
  - a reply sent from there is saved as a reply.

  Typecheck, lint and the compiler check (122, 0 skipped) pass. The
  Clips viewer shares `CommentsSheet` and wasn't tried: the seed has no
  clip.

**Found on the way:**
- **The local gateway accepts a wrong API key** (HTTP 200). The hosted
  one answers 401. A local-stack quirk.
- The CLI warns that `auth.sms.enable_signup` in `config.toml` is
  deprecated and goes in v4.
- **`npx supabase` installs the newest CLI.** On the new laptop it started
  replacing 3.3.0 with 3.4.0 in the same npx cache folder and left a
  broken binary when stopped. A new CLI also pulls new images on the next
  `start` (running-locally.md, gotcha 9). On a slow connection, install
  the CLI binary at a fixed version instead. To go into SETUP.md with the
  other lessons from the new laptop.

---

## 2026-11-26 — A business & legal track, alongside Phases 11 and 12

No code. Added to the roadmap at Thenuja's request, after a session on
topic 4 (legal and business setup).

**Decision.** There's a new roadmap section, the "Business & legal
track". It sits between Phase 11 and the APK Beta Phase, and runs
alongside the technical phases. It has five parts, each with a gate:
- **A.** Account type, payments country, bank account and public
  address: before Phase 12's $25.
- **B.** Terms, privacy policy, guidelines, the copyright page and
  signup's checkbox: before the closed test.
- **C.** The minimum age and the data laws: before the closed test.
- **D.** Business registration, tax and a trademark: before the first
  payout.
- **E.** The university's permission: before the campaign.

**Why a separate track, not more Phase 12 items:**
- **Part A can't wait for Phase 12.** Phase 12 starts with the $25. The
  account type and the payments country are hard or impossible to
  change after that.
  - An organisation account needs a D-U-N-S number, which can take up
    to 30 days.
  - It's not confirmed that a personal account can be converted later.
- **The roadmap assumed documents that don't exist.** Phase 12 said
  "re-check the privacy policy and terms", but there are no terms of
  service, and signup only asks people to accept the guidelines.
- **Phase 12 fixed the age at "16 or older".** India's DPDP Act treats
  anyone under 18 as a child, who needs a parent's verifiable consent.
  So the age is now a decision in part C, and Phase 12's content rating
  points to it.
- **None of it is code,** so it can move while the technical work
  continues.

**Checked 2026-11-26, from Play Console Help:**
- Sri Lanka supports developer and merchant registration, with USD as
  the default currency.
- A payments profile's country can't be changed, and the bank account
  must be in the same country.
- Google deducts up to 10% withholding tax on Sri Lankan purchases
  charged to a phone bill.
- Personal accounts created after 2023-11-13 need a closed test with 12
  testers who stay opted in for 14 days.

**Reported, not confirmed:** organisation accounts are exempt from that
test. This comes from third-party sources only.

**What would make us revisit it:**
- Google changes the closed-test rule or the account types.
- A lawyer's review changes parts B or C.

---

## 2026-11-26 — Subscriptions settled: prices, RevenueCat, and frozen Rooms get deleted

No code. These close the open points of the two 2026-11-25 entries
below. Decided by Thenuja.

**Decision.**
- **Prices**, a month, set in USD:
  - Plus (5 Rooms): **$2.99**
  - Pro (20 Rooms): **$6.99**
  - Ultimate (no limit): **$14.99**
- **Local prices.** Google converts the prices for each country. Sri
  Lanka and India still get set by hand in the Play Console; those
  amounts aren't chosen yet.
- **RevenueCat for billing.** Google Play still takes the payment, sets
  the prices and pays out; its billing is required in a Play app.
  RevenueCat never touches the money. It tracks who has which plan, and
  sends one webhook into our own `subscriptions` table, which stays the
  source of truth for the database rules.
  - Cost, checked 2026-11-25 from third-party summaries: free while
    revenue is at or under $2,500 a month, then 1%.
- **Frozen Rooms get deleted.** A Room frozen at the end of its 14-day
  window is deleted **30 days after it freezes**.
  - That's 44 days after the owner's plan ends, plus whatever was left
    of the paid month.
  - Anyone who takes it over with a plan before then saves it.

**Why delete.** Thenuja: there's no need to keep them. A frozen Room is
one nobody would pay to keep, and it still holds files and rows.

**What deleting has to do:**
- **Warn every member before the Room is deleted**, at least 7 days
  ahead and again on the last day. Deleting takes every member's posts,
  chats and files with it, and **the app has no export.**
- **Delete the files too.** Deleting a Room's row doesn't remove its
  files from Storage. That's why `delete_account_data` lists the files
  first and removes them last (`20260922120000`). The daily
  `cleanup-unused-media` may catch what's left, but check that before
  relying on it.
- **This is the first way a Room gets deleted outside account
  deletion.** The app has no "delete this Room" today.

**What would make us revisit it:**
- Members ask to keep a Room's history.
- A local price turns out to be too high to sell.

---

## 2026-11-25 (later) — Owning a Room needs a plan too: a handover window, then the Room expires

No code. This replaces the first "proposed" point of the entry below.
Thenuja found the loophole that entry had only noted: pay once, create
the Rooms, cancel, and leave the admins owning them for free.

**Decision.**
- **Every Room must have an owner whose plan is active and has room
  for it.** The owner's plan counts every Room they own, including Rooms
  they took over. Admins and mods still don't pay.
- **The handover window.** A Room gets a deadline when:
  - its owner cancels, or their plan ends after a failed payment; or
  - its owner downgrades below the number of Rooms they own. They choose
    which Rooms to keep; the rest get a deadline.
- **During the window:**
  - **The owner offers the Room to a member they choose.** That member
    gets a request. To accept, they need a plan with space: they buy or
    upgrade one, or use the one they already have. They can also turn it
    down.
  - **Or the owner sends a call to the whole Room:** "This Room needs a
    new owner; anyone who takes a plan can take over."
  - The first member to accept with a plan gets the Room. The old owner
    becomes an admin.
- **If nobody takes it by the deadline, the Room expires.**

**The loophole has three more doors, all in today's code.** Each one
hands over ownership without a plan:
1. Manual transfer, the `role` action in `room-membership`. Today the
   owner can hand over to anyone, and becomes a member.
2. The owner leaving: the `promote_next_owner_on_owner_departure`
   trigger (`20260905140500`, redefined in `20260922120000`) promotes
   `room_successor()` at once.
3. Account deletion: `delete_account_data` hands owned Rooms to
   `room_successor()` (`20260922120000`).

All three either need the new owner to have a plan with space, or start
the handover window. So `room_successor()` no longer decides who owns
the Room. At most it suggests who to offer it to first.

**No exceptions, carried through:** Rooms created during testing, before
billing exists, get the handover window when the Play release ships.
Their owners take a plan, or the Room finds a new owner, or it expires.

**Settled the same day:**
- **"Expires" means frozen.** Members can read the Room but not post,
  it's hidden from Discover, and anyone who takes a plan can revive it
  by taking it over. Whether a frozen Room is ever deleted isn't
  decided. Keeping it costs little once files are on R2, and deleting
  it would delete every member's posts and chats.
- **The window is 14 days after the plan ends.** A cancelled plan
  already runs to the end of its paid month.

**Not decided yet:**
- **Where the call to the Room shows up.** Suggested: a banner on the
  Room ("needs a new owner by …, Take over") plus a push to every
  member. Not a chat message, which scrolls away.
- **What happens when two members race to accept.** First come, first
  served. The plan the other person bought stays theirs, for their own
  Rooms.

**Cost of the change:** it's noticeably more work than gating Room
creation alone:
- a Room status (active, needs an owner, frozen) and its deadline;
- offers that can be accepted or refused, written only through
  `room-membership`;
- a daily job for reminders, freezing and deletion;
- every write path refusing a frozen Room;
- the three doors above.

The marketing campaign has to wait for all of it.

---

## 2026-11-25 — Only subscribers can create Rooms: three plans, no trial, no exceptions

No code. Decided by Thenuja in a business session, ahead of a planned
marketing campaign.

**Decision.**
- **Creating a Room needs a subscription.** Joining, posting, chatting,
  and being made an admin or mod stay free.
- **Three plans**, by how many Rooms a person can own:
  - 5 Rooms
  - 20 Rooms
  - no limit
- **Names:** Plus (5 Rooms), Pro (20), Ultimate (no limit). Thenuja
  first had Pro, Plus, Ultimate, and took the suggested order the same
  day, because "Pro" usually reads as higher than "Plus".
- **Prices:** one price set in USD. Google converts it for each country,
  adds tax where it applies, and rounds it to a local-looking number.
  Sri Lanka and India get set by hand, so they feel right locally. The
  amounts aren't decided.
- **No free trial.**
- **No exceptions:** no free plan for founding Rooms or partners.
- **When an owner's plan ends, each Room they own goes to the next person
  in line.** The rule is `room_successor()`
  (`20260922120000_account_deletion.sql`): the first admin, then a mod,
  then a member, with the longest-standing first. It's the same rule as
  when an owner leaves or deletes their account.

**Why.**
- The campaign is expected to bring many people at once.
- Creating Rooms should be paid from the start, not changed afterwards.

**Considered instead:** free to create with limits, and a paid "Room
Pro" for growing and earning (suggested 2026-11-25). The worry was that
new Rooms are how the app grows, and that free alternatives exist.
Thenuja chose to charge for creating Rooms.

**How it's enforced.** Today, the only check on creating a Room is the
policy "any authenticated user can create a room they own"
(`20260813051235_row_level_security.sql`, line 118), plus 5 Rooms a day.
That policy gets replaced:
- A new `subscriptions` table, one row per person, written only by an
  Edge Function. The app can read its own row and nothing else.
- A helper that answers only about `auth.uid()`.
- Creating a Room needs an active plan, and fewer Rooms owned than the
  plan allows.
- The 5-a-day rate limit stays, even on the no-limit plan.

Billing only works in builds installed from Play. So this is built
and tested on Play's testing track during Phase 12, and ships in the
production build, before the campaign.

**Recommended, waiting for an OK: RevenueCat for billing.**
- With three plans, upgrades, downgrades, grace periods, account holds
  and refunds, there are many cases to handle. RevenueCat turns them into
  one webhook.
- Our own table stays the source of truth for the database rule. So
  creating a Room never waits on RevenueCat, and it could be replaced
  later.
- **Cost (flagged per CLAUDE.md).** Checked 2026-11-25 from third-party
  summaries, not RevenueCat's own page:
  - Free, with every feature, while revenue stays at or under $2,500 a
    month. That's counted before Google's cut.
  - Above that, 1%. Sources disagree on whether it's 1% of all revenue,
    or only of the part above $2,500.
  - Check RevenueCat's pricing page at sign-up.
- Purchases are linked to the Supabase user ID, never the email.
- **The alternative:** Google's API directly, with Pub/Sub notifications.
  It's $0, but more code and more to secure.

**Proposed, to confirm:**
- People who inherit a Room don't need a plan to own it. Only creating
  needs one. Otherwise ownership would keep sliding down to people who
  never paid.
  - The catch: someone could pay for one month, create 20 Rooms, and
    cancel. Their admins would then own those Rooms for free. They still
    couldn't create new ones.
- "The plan ended" means after Google's grace period, or at the end of
  the paid time after a cancellation.
  - Warn the owner a few days before.
  - Tell the new owner.
  - Log the handover in `moderation_actions`.
- The old owner stays in the Room as an admin.
- If nobody else is in the Room, it stays with the old owner. Account
  deletion deletes such a Room, but here the person is still around.
- Downgrading (say from 20 to 5) keeps every Room. Only creating new
  ones is blocked until they're under the new limit.
- Rooms created during testing, before billing exists, keep their
  owners. The rule starts with the production release.

**Also needed before the campaign:**
- Higher sign-up email limits: 30 an hour in `config.toml`, and
  Resend's 100 a day.
- Supabase Pro.
- A moderation plan for the flood of new people.

**What would make us revisit it:**
- Few people create Rooms after launch.
- The groups the campaign attracts won't pay to start their Room.

---

## 2026-11-24 — Clips decide whether testing fits the free tier: R2 stays before the APK, and clips get compressed and cached

No code. This came from a session on the business side with Thenuja:
what testing will cost, and whether it runs out of storage before the
Play Store.

**Context.** The first testers are likely to be a group that shares
anime clips and edits every day. Each estimate below assumes about 20
testers over about 6 weeks (the private APK, then Play's 14-day closed
test). The numbers are estimates, not measurements.

| Free limit | Use during testing | Runs out? |
|---|---|---|
| Database, 500 MB | a few tens of MB (a message row is about 130 bytes) | No |
| Files, 1 GB | holds about 2,500 photos, but only about 80 clips | Likely, if clips are shared |
| Downloads, 5 GB a month | each clip view is about 12 MB | Very likely: about 400 clip views in a month |

**Why clips, not photos.**
- Photos are shrunk before upload (JPEG at quality 0.7,
  `lib/mediaUtils.ts`) and cached on the phone by file path.
- Clips are uploaded as recorded, up to 25 MB, with no compression
  (`lib/media.ts`).
- Clips are played with no disk cache, so every view and every loop
  downloads them again. That was the open item in the 2026-09-17 entry.
- Stories are deleted after 24 hours, so they don't add up.

**Decision.**
1. **R2 stays before the APK** (Phase 11 slice 6, order unchanged). It
   gives 10 GB of files and charges nothing for downloads.
2. **Compress clips before upload and cache them when played, before
   the first APK.** This is a new item at the top of the APK Beta Phase.
   It goes after R2, because R2 changes the URLs a cache has to
   recognise.
3. **Fallback:** if the APK has to go out before R2 is done, pay for
   Supabase Pro ($25 a month, 100 GB of files) during testing.

**Considered instead: give the APK out before R2, and pay for Pro
during testing.** It would get the app to testers sooner, which was the
suggestion at first. It was turned down for two reasons:
- With a group that shares clips, Pro would be needed for certain, not
  just possibly.
- R2 is still needed before the public launch. So it adds a bill without
  removing any work.

**Not decided:**
- which compression library to use
- the target resolution and bitrate
- how much space the clip cache may take on a phone

The library is a new native dependency, so it's flagged and planned
first (CLAUDE.md).

**What would make us revisit it:**
- Testers' real clip sizes are far from 12 MB.
- The testers turn out not to share clips.
- Supabase or Cloudflare change their free limits.

---

## 2026-11-11 — Phase 11 slice 4: real email through Resend

Config (`config.toml`), plus a layout fix on Explore that the empty
hosted project showed up. Every step, as run, is in `docs/hosting.md`
(steps 4, 5, 7, 8).

**Done:**
- **Resend** verified `chasien.com` (region Tokyo). Four records at
  Namecheap: the DKIM `TXT`, two `CNAME`s for Resend's sending setup
  (`send`, `rsend`) and DMARC `p=none`. Resend's page asked for those
  `CNAME`s, not the `TXT` SPF and `MX` the runbook expected; the runbook
  now lists what was added.
- **Receiving off.** Resend offered to receive mail too, with an `MX` at
  the root. That would have taken chasien.com's mail away from
  Namecheap's forwarding, and Chasien receives no email.
- **Auth sends through Resend** (custom SMTP, port 465) from
  `Chasien <noreply@chasien.com>`. The SMTP block is in
  `[remotes.production]`, not `[auth.email.smtp]`, so the local stack
  keeps Mailpit; its password is `env(RESEND_API_KEY)`, read from the
  gitignored `supabase/.env.hosted` at push time. With custom SMTP, the
  push refused in slice 3 went through: the code templates, the 6-digit
  code (production had 8), the site URL, MFA and SMS off.
- **`request-room-verification`** has the same six `SMTP_*` secrets.
- **The app's dev session points at the hosted project** through
  `mobile/.env.development.local` (gitignored), which Expo loads ahead of
  `.env.local`; deleting it goes back to the local stack.

**Caught by the diff:** rate limits *are* pushed by `config push`, which
slice 3 had written down as dashboard-only. Once custom SMTP is on, the
emails-per-hour limit counts, and the local file's value is **2**:
production would have refused real sign-ups after the second email in an
hour. `[remotes.production.auth.rate_limit]` sets 30 (Resend caps a day
at 100 itself). The other limits already matched production.

**Verified:** Thenuja signed up from the A14 against the hosted project
with a real Gmail address. "Your Chasien code" arrived from
`noreply@chasien.com`; the code confirmed the account and opened the app
(Explore, empty, as a new backend should be). Read-only afterwards: one
user, confirmed, handle `thenu`. `config diff` after the push: no
differences. **Not yet:** a domain-verification email sent for real
through the function (slice 5).

**Along the way:**
- Public resolvers kept a cached "not found" for the new names for a
  while after Namecheap's nameserver had them (Google's cleared first).
  Two typing slips (the DMARC value in the DKIM row, `resend` for
  `rsend`) were caught by comparing row by row with Resend's page.
- The phone's Wi-Fi was off, so the app showed "No connection" on the
  login screen until it was online: the slice 9 strip doing its job.
- **Explore was broken on an empty backend.** The screen's base color is
  the banner's (so it reaches behind the status bar), and the page below
  was only as tall as its content. With no Rooms, the page ended halfway
  down and the banner color showed behind the FAB and tab bar: a light
  band in Dark mode, a dark one in Light. The local seed always had a
  long list, which hid it. `discover.tsx` now lets the scroll content and
  the page grow to the bottom (`flexGrow: 1`). Checked on the A14 against
  the hosted project in both modes; not yet with a long list (the local
  stack was down).
- `noreply@chasien.com` has no inbox. A reply reaches someone only if a
  Namecheap forwarding rule covers that address.

**Left:** the app admin (hosting.md, step 6), then slice 5: Phase 2's
auth checks against the hosted project, a domain-verification email, a
push, the keep-alive and backups.

---

## 2026-11-11 — Phase 11 slice 3: the hosted project, most of the way

No code apart from `config.toml`. Every step, as run, is in
`docs/hosting.md`; this records the decisions and surprises.

**The project:** `bihcnyzempsvwhklegkl`, **Singapore**
(`ap-southeast-1`), free plan. Mumbai was the plan; Singapore is what was
created, and it's the next closest for Sri Lanka and India. A first
project landed in Sydney by mistake and was deleted while empty, since a
region can't be changed later.

**Done, and checked:**
- Linked. The hosted stack isn't the local one: Postgres 17.11 (local
  17.6), PostgREST **v14.18** (local v16.1, older), Storage v1.89 (local
  v1.70), Auth v2.197. Worth remembering when slice 5 runs the app
  against it.
- **All 90 migrations pushed, no seed.** The push stopped at
  `20260815002723`: the two old push-webhook migrations use
  `supabase_functions`, which only exists once the **Database Webhooks**
  integration is installed. Installed from the dashboard, then the push
  resumed. Afterwards, read-only: 90 recorded, both push triggers on
  `push_row_to_edge_function`, four cron jobs active, five private buckets
  with their limits, no users.
- `supabase db advisors --remote`: no errors. Four SECURITY INVOKER
  functions have no fixed `search_path` (the definer-only rule in the
  security re-check doesn't cover them); a small follow-up migration.
- **Vault** holds the functions' URL and the **legacy anon key** (a JWT):
  the project also has `sb_publishable_` keys, which the functions'
  gateway JWT check wouldn't take.
- **The nine Edge Functions deployed** (`--use-api`, no Docker), only
  `verify-room-email` without the JWT check. Over HTTPS: no key gets 401;
  a bad verification link gets the plain-text answer.
- `PUBLIC_FUNCTIONS_URL` set.

**Refused: the Auth settings.** `config push` was rejected: "Email
template modification is not available for free tier projects using the
default email provider." On the free plan, custom templates need a custom
SMTP provider, and the push is all-or-nothing, so even the code length
stayed at the project's default of **8** (the app's code screen takes 6).
So slice 4 (Resend) comes before the Auth push, and nobody signs up on
the hosted project until then: they'd get Supabase's default link email.

**Found on the way, about the CLI (3.1.0):**
- It detects an AI agent from the environment (`AI_AGENT`, `CLAUDECODE`)
  and then never prompts; `supabase login` refuses outright. It worked
  from a terminal window opened with those cleared and `--agent no`.
- Hosted commands need `--remote` (the default is the local stack), and a
  hosted write from an agent needs `--yes`, which the CLI says to ask the
  person for first. Thenuja approved the writes in this slice. Read-only
  SQL uses `--read-only` and needs no consent.
- `link` rewrote the local image pins in `supabase/.temp/` to the hosted
  versions; they were backed up and restored, or the next local start
  would have downloaded new images.
- A `config push` of the file as it stood would have copied local-only
  values to production (a 1-second gap between emails, a `127.0.0.1` site
  URL, the local pooler's sizes, vector storage on). `config.toml` now
  has a `[remotes.production]` block that keeps production's values; the
  diff before the (refused) push showed only the intended changes.
- One check printed four characters of the new-style secret key after its
  `sb_secret_` prefix. Not enough to use; noted in case of rotation.

**Next:** slice 4, Resend (Thenuja: the account, the DNS records at
Namecheap), then the Auth push and the app admin.

---

## 2026-11-10 — Phase 11 slice 2: signing up and resetting a password by code

App and Auth config, no migration. Thenuja chose codes over links when
Phase 11 was planned (entry below).

**Before** (control run): the confirmation email held one link, to
`http://127.0.0.1:54321/auth/v1/verify?…&redirect_to=http://127.0.0.1:3000`.
On a tester's phone that goes nowhere, and hosted it would have needed a
redirect URL pointing at a web page or a deep link. There was no password
reset at all: someone who forgot their password was locked out for good.

**What changed:**
- **The emails** (`supabase/templates/confirmation.html`, `recovery.html`,
  wired in `config.toml`) carry the 6-digit code (`{{ .Token }}`) and no
  link. `otp_length` and `otp_expiry` were already 6 and an hour.
- **`app/confirm-email.tsx`**, "Check your email": the code, Confirm, a
  "Send a new code" countdown, "Wrong address? Sign up again". Signup goes
  straight there. A correct code signs the person in, and it's an auth
  route in AuthGate, so being signed in on it is what takes them to Home.
- **Login:** an account never confirmed gets "This account isn't
  confirmed yet" and an "Enter your code" button, which sends a fresh code
  first (the one from signup may be long expired) and shows a failure to
  send right there, rather than on a screen that says a code went out.
  "Too soon" means one is already on its way and is let through.
- **`app/forgot-password.tsx`**, "Forgot password?" on login: the email,
  then the code with the new password. A correct code signs the person
  in, so the screen is a *public* route in AuthGate, or the new session
  would bounce it to Home before the password was set. If setting the
  password fails after the code was accepted, the code isn't asked for
  again. The screen says "if there's an account for …", because Auth
  answers the same either way and the screen shouldn't tell anyone more.
- **`lib/auth-codes.ts`**: the four Auth calls, and sentences for the
  error codes they fail with (Auth's own "Token has expired or is invalid"
  isn't written for people).
- **`supabase/tests/phase11_slice2_live.js`**, 14 checks over the real
  API, now part of `run.js --live` (537 checks).

**Along the way:** the first version of the code screen sent the fresh
code from an effect on arrival. Lint refuses setting state in an effect,
and the obvious workaround, an `eslint-disable`, makes the React Compiler
skip the whole screen. So the countdown simply starts running on arrival,
and the resend moved to login, which knows whether it worked.

**Verified:**
- Over the API (and saved as the suite above): both emails hold a code and
  no link; logging in unconfirmed is refused; a wrong code gets
  `otp_expired`; the right one signs in; no code works twice; a reset
  request for an unknown address answers like a real one; after a reset
  the old password is refused and the new one works.
- On the A14: signing up a new account landed on the code screen; a wrong
  code gave "That code is wrong or has expired"; the real code from
  Mailpit opened Home. "Forgot password?" sent a code; code and new
  password opened Home, and afterwards the old password was refused and
  the new one accepted. Logging in to an account never confirmed showed
  "Enter your code", which sent a fresh code that confirmed it. A cut-off
  placeholder on the reset screen was shortened.
- The test accounts and emails were deleted, the phone signed back in as
  mara; the data is at the baseline. Typecheck, lint and the compiler
  check (122 components) pass.

**Left:** the email-address-change email is still a link; the app has no
screen for changing an address. Hosted, these templates and Auth settings
go up with `supabase config push` (slice 3).

---

## 2026-11-10 — Phase 11 planned, and slice 1: a backend that doesn't know which stack it's on

**Decided with Thenuja for Phase 11:**
- **Auth emails carry a 6-digit code, not a link.** No redirect URL to
  point anywhere, no confirmation page to host on `chasien.com`, and it
  works when the email is opened on another device.
- **One hosted project**, production, no staging. Two free projects would
  each pause on their own and every migration would be pushed twice.
- **Mumbai (`ap-south-1`).** The testers will be in Sri Lanka and India.
- **Minimum password length stays 6.** (8 was recommended.)
- **No signup captcha** for the private beta; revisit before the public
  Play release. **Resend** for email. **R2 last**, once hosting works:
  Supabase Storage's 5 GB of egress a month is enough for a dozen
  testers, and the move is large.

**Slice 1, the cause.** Four jobs call Edge Functions from inside the
database: the push webhooks for messages and notifications, and the
hourly story cleanup and daily unused-media cleanup. Each had the local
stack's address written into its migration (`http://edge_runtime:8081`,
the edge runtime container on Docker's network) with the demo anon key.
Pushed to a hosted project as they were, they'd have called nothing:
no pushes, no cleanup, and no error anywhere a person would see.

**What changed** (`20261110100000_jobs_find_their_functions_through_vault.sql`):
- `call_edge_function(name, body, timeout)` reads `edge_functions_url`
  and `edge_functions_key` from **Vault** and calls the function with
  pg_net. SECURITY DEFINER, since Vault is readable only by its owner and
  the triggers run as whoever inserted the row; no grant, so not an
  endpoint. With Vault unset it logs a warning and returns, so an insert
  is never stopped by it.
- `push_row_to_edge_function()` replaces Database Webhooks for the two
  push triggers, and sends only the row's id: the functions read nothing
  else since Phase 10's slice 1, so a message's text no longer sits in
  pg_net's queue.
- The two cleanup jobs are rescheduled to call it, with 30 seconds
  instead of pg_net's default 5 (a hosted function can start cold).
- The key is the **anon key**. It's public anyway, and enough: the push
  functions claim the row before sending, and the cleanups take no input.
  So nothing secret is involved, only per-project configuration.
- `seed.sql` sets the local values. The hosted ones are set by hand
  (`docs/hosting.md`, step 3).

**Also for hosting:**
- `request-room-verification` can log in to a real mail provider:
  `SMTP_USER`, `SMTP_PASS`, and `SMTP_SECURE` for TLS from the first byte
  on port 465. Hosted Edge Functions can't open port 587 (or 25), so
  STARTTLS there isn't an option. A login never falls back to sending in
  the clear (`requireTLS`). Mailpit still gets neither.
- `verify-room-email` answers in **plain text**. Hosted Supabase serves an
  Edge Function's HTML as plain text on its default domain, so the page
  would have arrived as its own source. Text also can't be injected into;
  the Room's name, which anyone chooses, went into the HTML unescaped.
- Two checks in the security re-check: no trigger uses
  `supabase_functions.http_request`, and no scheduled job's command holds
  an address, a key or `edge_runtime` (523 checks now).
- `docs/hosting.md`, the runbook every hosted step is written into.
  Secrets go in a gitignored `supabase/.env.hosted`, never in the chat.

**Verified** against the local stack:
- Control: the two new checks failed against the database as it was,
  naming exactly the four jobs.
- After: a test notification for mara went trigger → pg_net →
  `notify-activity` (200), which claimed the row and handed four pushes to
  Expo. A test message reached `notify-new-message` (200, nobody else in
  the Room to push to). Both cleanups, called the way their jobs call
  them, answered 200 and removed nothing. With the Vault secrets deleted
  inside a rolled-back transaction, an insert still succeeded with only
  the warning. `verify-room-email` answers `text/plain`.
- `node supabase/tests/run.js --live`: 523 of 523, including a real
  domain-verification email through Mailpit whose link joined the Room.
  The test rows were deleted; the data is at the baseline.

**Not verified:** the SMTP login and TLS path, because Mailpit has
neither. It's tested against Resend in slice 4. Whether the hosted
project issues an anon key in the JWT form the gateway's check needs, or
only the newer `sb_publishable_` keys, is checked when it exists.

---

## 2026-11-10 — Phase 10 slice 10: Phase 9's screens, and Phase 10 closed

App only, six screens. Decided with Thenuja: keep "Delete my account"
disabled until the Rooms preview loads; make mara an app admin for the
test only; leave the uncapped lists and uncached evidence images as they
are and say so.

**Before** (control runs on the A14, gateway stopped):
- **Blocked accounts, Moderation log:** loading placeholders that never
  stopped, no retry.
- **Reports:** "No connection…" over a placeholder that never stopped;
  the error never cleared.
- **Delete an account (admin):** "App admins only", shown to an admin,
  because a failed admin check counted as "not an admin".
- **Delete account (your own):** the "Rooms you own" spinner never
  stopped, the error sat down by the Delete button, and typing a
  password was enough to delete without having seen the preview.
- **Verify to join:** a spinner that never stopped; its error was never
  rendered.

**What changed:** the slice 9 pattern on all six (`LoadError` with Try
again, a stale error cleared after a successful load,
`useOnReconnect()`); the admin check keeps its own error, so a network
failure is never shown as "not an admin" (the server enforces admin-only
either way); the Rooms preview fails in its own section and "Delete my
account" waits for it; and "Use a different email" on "Check your inbox"
reopens the form with the sent address filled in, plus Cancel. The
server already replaces a person's link for a Room on every send, so no
backend change: the link to the mistyped address stops working.

**Verified on the A14:** each screen opened with the gateway stopped
shows "Couldn't load this" with "No connection…" and Try again, and Try
again loads it. In a throwaway domain-verified Room, a link sent to
wrong@example.com, then corrected to mara@example.com: Mailpit had both,
the first link answered "This verification link is invalid", the second
joined the Room. The test Room, its emails, the counters and mara's admin
row were removed; the data is at the baseline. Typecheck, lint and the
compiler check (119 components) pass.

**Found, and left:** verify-email took 27 seconds offline to show its
error, because the database client retries a failed GET three times with
back-off. Turning that off client-wide (`db: { retry: false }`) was
considered and not done: the same retries rescue a single dropped
request on a working connection.

**Phase 10 is done.** Ten slices, 2026-09-23 to 2026-11-10; the write-up
is `docs/phase/phase10.md`. Next is Phase 11.

---

## 2026-11-10 — Phase 10 slice 9: online-only, but honest about it

Decided with Thenuja: no offline queue; sign-out is refused while
offline; sign-out ends this phone's session only; requests time out at
20 seconds, uploads at 5 minutes. App only, no migration.

**Before** (control runs on the A14 against the local stack):
- **No connection, cold start** (airplane mode, Supabase tunnel
  removed): "Failed to load your Rooms." in red over loading
  placeholders that never stopped. No retry, nothing saying the phone
  was offline. When the connection came back the rooms reloaded, but
  the red line stayed.
- **A send on a connection that accepts and never answers** (the
  tunnel pointed at a local server that does exactly that): the send
  button spun for over a minute with the text gone from the box, and
  nothing was said. There was no timeout anywhere.
- **A send on a refused connection** failed at once with "Could not
  send that message." The text came back; the reply target didn't.
- From reading the code: a failed voice note or photo was lost, the
  chat thread spun forever on a failed load without showing its error,
  a reconnected chat never fetched what arrived while offline, and
  sign-out left the phone's push token registered and ended the
  account's sessions on every device.

**What changed:**
- **Timeouts** (`lib/supabase.ts`, the one client): 20 seconds, 5
  minutes for an upload. A timeout rejects as an abort named
  `AbortError` with the message "Network request timed out".
- **Wording** (`isNetworkError()` in `lib/errors.ts`): `errorMessage()`
  says "No connection. Check your internet and try again." for a
  dropped, refused or timed-out request, on every screen.
- **"Couldn't load this" + Try again** (`components/LoadError.tsx`) where
  a first load failed, on Home, Explore, Search, Notifications, Chats,
  a chat thread, a Room's feed and its chats, a post, a profile, its
  friends and Rooms, and Room settings; the story and clips viewers get
  the same in their own dark style. A stale error line clears after a
  successful load.
- **Reload on reconnect** (`useOnReconnect()` in `lib/network.tsx`, from
  `expo-network`): open screens reload when the phone gets its
  connection back, because Realtime reconnects by itself but replays
  nothing. A chat thread fetches only its messages, so it stays on
  screen. Not on Room settings (it would overwrite unsaved edits), the
  story and clips viewers (they'd jump back to the start), or a
  profile that had loaded fine.
- **The "No connection" strip** (`components/OfflineBanner.tsx`), under
  the status bar while the phone has no internet.
- **Nothing made is lost**: a failed text send restores the reply
  target too; a failed photo or voice note is kept and the error line
  offers Send again.
- **Sign-out** (`unregisterThisDevice()` in `lib/push.ts`, then
  `signOut({ scope: 'local' })` in `lib/auth-context.tsx`): the token
  registration now remembers this phone's token; sign-out deletes that
  row while there's still a session to do it with, using the DELETE
  RLS already allows on your own rows, and refuses with "You're
  offline. Connect to sign out, so this phone stops getting this
  account's notifications." when it can't. Any other failure doesn't
  keep anyone signed in.

**Found while checking, and fixed before it shipped:**
- **The global `fetch` is Expo's own** (SDK 57), not React Native's. A
  refused connection says "fetch failed: java.net.ConnectException:
  …", not "Network request failed", so the first version of
  `isNetworkError()` missed every real failure. Seen by logging the
  error Home actually got.
- **The database client retries a failed GET three times** with
  back-off, unless it was aborted. A timeout reported as an ordinary
  network error would have kept a screen waiting about 87 seconds;
  named `AbortError`, it's one try.
- **A floating "No connection" pill covered headers** (the chat
  thread's title on the A14). It became a strip the app makes room for.
  The first strip left an empty band, because a screen's
  `SafeAreaView` keeps its full status-bar padding wherever it sits; so
  the app moves down by the strip's height only and the strip is drawn
  in the gap that opens under the status bar.
- **A chat whose first load had failed didn't recover on reconnect**,
  because reconnecting only refetched messages. Now it runs the whole
  load.
- **The React Compiler skipped the chat thread** after the send
  helpers were split out, because two handlers called functions
  defined below them. Reordered; 119 components compile, none skipped.

**Verified on the A14**, against the local stack:
- Offline cold start: the strip, and Home's "Couldn't load this" with
  "No connection…" and Try again.
- A message inserted while the phone was offline (Wi-Fi off, tunnel
  removed) appeared in the open chat within seconds of reconnecting,
  without reopening it, while the thread stayed on screen.
- A send while the gateway container was paused (open connections
  hang, the way a dead network does): still spinning at 6 seconds, and
  by 26 "No connection…" with the text and "Replying to Robin" both
  back. The request never reached the database.
- A voice note sent while the gateway was stopped: the error with Send
  again; once it was back, Send again delivered the same recording.
- Cold start with every new connection hanging: "No connection…" after
  62 seconds, still signed in, and Try again loaded Home once the
  connection was back. The 62 is the access token having expired:
  Supabase's auth retries the refresh for about 30 seconds before the
  20-second data request starts. Not worked around.
- Sign-out with the gateway stopped: refused with the offline sentence;
  the token row and both sessions untouched. Online: the login screen,
  this phone's token row gone, and one of the account's two sessions
  ended, the other kept.
- Signing in again (as a seed account, since the test account's
  password isn't known) registered this phone's token at once, to the
  new account.
- Typecheck, lint and the compiler check pass. The test messages and
  the voice note's file were deleted; the data is at the baseline.

**Known and left:**
- A request can time out after the server has already acted on it, so
  sending again could make a duplicate. Inherent to a timeout.
- The strip reports the phone's internet, not the backend. Locally the
  dev client reaches Supabase over USB, so with the phone's Wi-Fi off
  the strip shows while everything works.
- Phase 9's screens (blocked, moderation, admin, account deletion) are
  slice 10's.

**What would make us revisit it:** an offline queue, if testers lose
work to it in practice; an Expo SDK that changes `fetch` again (check
`isNetworkError()` against what a refused request really says).

---

## 2026-11-09 — Phase 10 slice 8: error screens, and Sentry switched off until there's a key

Decided with Thenuja: build crash reporting now with no Sentry account,
and add slice 9's connectivity module to the same dev-client rebuild.

**Before.** There was no error boundary anywhere. Control run on the A14,
a `throw` in Explore: Metro's red screen in development, and behind it
a blank app, with no way out but closing it. A release build shows only
the blank.

**Two error screens** (`components/ErrorScreen.tsx`, used twice in
`app/_layout.tsx`):
- **Per screen**, through the Stack's `unstable_screenErrorBoundary`.
  The crashed screen is replaced inside the app, in the app's theme,
  with Try again and Go back (Go to Home when nothing is behind it, and
  neither on Home itself). The `unstable_` prefix is expo-router's;
  typecheck catches a rename on an upgrade.
- **For the whole app**, `ErrorBoundary` exported from `_layout.tsx`.
  expo-router wraps the whole root layout in it, so it's drawn outside
  every provider: `useTheme()` throws there. It takes Light or Dark from
  the phone, not from Settings, which is the one deliberate exception
  to "always `useTheme()`", and hides the splash screen itself in case
  the crash came before the app could. Try again only.

**Crash reporting** (`lib/crash-reporting.ts`, `@sentry/react-native`
7.11.0, the version Expo 57 pins):
- Starts only when `EXPO_PUBLIC_SENTRY_DSN` is set, and sends only from
  release builds, so development crashes (already on Metro's screen)
  don't use up the free plan's 5,000 errors a month.
- The two error screens report what they catch. Sentry doesn't see a
  crash expo-router's boundaries catch. Uncaught errors, unhandled
  promise rejections and native crashes are Sentry's own.
- A report carries a stack trace and device facts, and nothing a Room
  member wrote: no user, no IP (`sendDefaultPii: false`; the SDK tells
  the server never to infer one), no screenshot, no view hierarchy, no
  replay, no tracing, no sessions, no console text, no touch
  breadcrumbs (labelled with accessibility labels, which carry a chat
  row's last message), and no query strings on request URLs (Supabase
  filters carry ids, handles, search text and tokens).
- **Left for the APK Beta Phase**, because they need the account and a
  token at build time: the config plugin, `metro.config.js` and
  source-map upload. `npx expo install` added the config plugin to
  `app.json` on its own; it was taken back out.

**Found while checking, and changed before it shipped:**
- **Sessions.** With Sentry on, every app start and every move to the
  background sent a "session" with Sentry's install id. That's usage
  tracking, not crash reporting. `enableAutoSessionTracking: false`.
- **Android's breadcrumbs skip `beforeBreadcrumb`.** Battery level,
  power saving, and network type with signal strength and whether a
  VPN was on, all arrived in a JS crash report. They are now filtered
  in `beforeSend` as well; app foreground/background is kept.
- **No network breadcrumbs are recorded at all** in this app, although
  the SDK's setting for them is on. The stripping is kept as a guard
  and was tested with an injected breadcrumb.

**Kept, deliberately:** Sentry's own install id. It's random, made by
Sentry on first launch, and tied to neither the account nor the
hardware. Android's side adds it to native crash reports, where this
code can't remove it. The Data safety form already needs "Device or
other IDs" for push tokens, so it costs no new declaration.

**Verified** on the A14 against the local stack:
- A crash on Explore opened from Home: the error screen; Go back
  returns to a working Home; Try again brings Explore back once the
  crash stops.
- A crash on Home from a cold start: Try again only.
- A crash in `AuthGate`, outside every screen: the whole-app screen, in
  the phone's Dark and Light modes with matching status-bar icons; Try
  again brings the app back.
- No key set: Sentry never starts. Android's side logs `auto-init read:
  false` and nothing else.
- With a temporary DSN pointing at a stand-in server on the laptop
  (through `adb reverse`), and sending allowed in development for the
  test only:
  - the screen crash arrived tagged `boundary: screen`, and an
    unhandled rejection arrived through Sentry's own handler
  - a console line marked SECRET never left the phone
  - an injected request breadcrumb arrived as `/rest/v1/rooms`, without
    `?slug=eq.secret-room`
  - no session envelopes; no battery or network events
- A test detail worth knowing: React retries a failed render once
  before an error boundary takes over, so a crash that happens only on
  the first render never shows the error screen. The tests used a crash
  that lasts a few seconds.
- Typecheck, lint and the compiler check (114 components, 0 skipped)
  pass. Every temporary change was removed, the phone's Sentry cache
  cleared, and the phone's dark mode put back.

**Also installed:** `expo-network` (~57.0.3) for slice 9, unused until
then, so slice 9 needs no rebuild of its own. Chosen over
`@react-native-community/netinfo` as the Expo module next to the other
`expo-*` ones; either would do.

**Privacy policy and Play's Data safety form:** they have to say crash
logs and diagnostics go to Sentry. Recorded in `store-compliance.md`
for when the policy is written (Phase 12).

**What would make us revisit it:** an expo-router upgrade that renames
`unstable_screenErrorBoundary`, or a Sentry upgrade that starts
recording network breadcrumbs (check what a report holds again).

---

## 2026-11-09 — CI failed at `npm ci` again: the lock file lost `@emnapi` a second time

One file, `mobile/package-lock.json`. Found the first time Phase 10 was
pushed: CI stopped at `npm ci`, before lint or typecheck ran.

**Cause.** The same one as 2026-09-22. Adding `expo-navigation-bar` on
2026-10-02 (`d0745f4`) ran `npm install` with this laptop's npm 11.6.2,
which rewrites the lock without `@emnapi/core` and `@emnapi/runtime`.
Nothing noticed for five weeks because the branch was never pushed, so
CI never ran on it.

**Fix.** The lock regenerated with `npx npm@11.21.2 install
--package-lock-only`. Compared with the last lock CI accepted
(`origin/main`), the only difference is `expo-navigation-bar`'s entry;
the rest of the change is npm moving `"peer": true` flags, with no
version changed. A clean `npm ci` passes with it; the old lock fails it
with CI's own "Missing: @emnapi/core@1.11.3 from lock file". Lint,
typecheck and the compiler check pass.

**Not done:** upgrading npm on this laptop, which is what would stop a
third time. Until then, any `npm install` here needs the same
regeneration afterwards.
*(Done the same day: this laptop's npm is 11.21.2 now, and an
`npm install --package-lock-only` with it leaves the lock unchanged,
`@emnapi` entries included.)*

---

## 2026-11-09 — `chasien.app` replaced with `chasien.com`

Two files, decided with Thenuja. Closes the Phase 11 item
"`chasien.app` is in two places and isn't ours", found 2026-10-08.

**Cause.** The mock's URL preview used `chasien.app` as a placeholder.
It was copied into the app and into `request-room-verification` before
the project had a domain, and nothing replaced it once `chasien.com`
was bought.

**Decision.**
- `request-room-verification` sends from `Chasien <noreply@chasien.com>`.
  A real provider sends only from a domain it has verified, so the
  default has to be ours. `SMTP_FROM` overrides it, for a provider that
  wants a sending subdomain.
- The Create Room form previews the Room's address as
  `chasien.com/c/<slug>`. The `/c/` is the app's own route for a Room
  (`app/c/[communityId]`), so if Room links are built, the address shown
  today is the one that would work. Considered: `chasien.com/<slug>`
  (shorter, but a second format to support or change later) and
  dropping the line (it shows the slug, which has to be unique, before
  the Room is made). Nothing serves that address yet.
- The contact address stays `info.chasien@gmail.com` for now. Moving it
  to `chasien.com` needs a real inbox behind it first (Namecheap's free
  forwarding would do).

**Not part of this:** the function still can't log in to a real mail
provider (no username or password, TLS off). That stays a Phase 11
item, done when the provider is chosen, since Mailpit can't test it.

**Verified** against the local stack and the A14. Control run first:
an email sent through the function came from `noreply@chasien.app`.
After the change it came from `noreply@chasien.com`, but only once the
edge runtime container was restarted (running-locally.md, gotcha 13).
On the A14, typing "Chess Club" in New Room shows
`chasien.com/c/chess-club`. Typecheck, lint and
`node supabase/tests/run.js --live` (521 of 521) pass, and the data is
back to the baseline.

---

## 2026-10-08 — Release path: a private APK for a few testers, then Google Play; no public APK, Apple set aside

No code. A session on what the project costs and where it goes next,
decided with Thenuja.

**Decision.**
- A **private APK** goes to a few testers by hand, as soon as Phase 11
  is done.
- Then **Google Play**: pay the $25, move those testers into the closed
  test, and release from there.
- **No public APK link.** The public half of the APK Beta Phase is
  dropped.
- **Apple is set aside.** Not scheduled; its items are kept at the end
  of Phase 12.

**Why no public APK.** The 2026-09-21 entry put a public download link
ahead of Play because it cost nothing. That stopped being true. Google's
developer verification refuses to install a sideloaded app from an
unverified developer. A free account covers 20 authorised devices; past
that it's $25, and a Play Console account counts. It has been enforced
since 2026-09-30 in Brazil, Indonesia, Singapore and Thailand, with more
countries from 2027. At the same price, Play updates the app itself,
shows no "Install unknown apps" or Play Protect warning, and leaves one
signing key to think about. Thenuja asked the question that settled it:
if both cost $25, why not Play.

**Why the private APK stays.** Play can't be first. A new personal
account has to run a closed test with 12 testers opted in for 14 days
before it gets production access, and Google verifies the account and
reviews the app on the way. An APK sent by hand is free and immediate,
and it's where the hosted backend's first bugs should show, before
Google or strangers see the app. The same testers then fill the closed
test.

**What it removes from the roadmap:** the download page (GitHub
Releases, install steps, checksum) and the in-app "new version
available" prompt. Hosting the privacy policy, the guidelines and the
account-deletion page moves to Phase 12: Play needs them and a private
test doesn't.

**What it costs,** as checked today:
- Nothing until the closed test. `chasien.com` is already owned
  (Namecheap), so real email is DNS records, not a purchase.
- $25 once, at the closed test.
- $25 a month for Supabase Pro, when a free ceiling is reached.
- Apple's $99 a year, if iOS is picked up.

**Free-tier numbers checked.** Several were marked "check" in these
docs. Supabase: 500 MB database, 1 GB files, 5 GB egress a month, 200
Realtime connections, paused after a week idle. Resend: 3,000 emails a
month and 100 a day. Brevo: 300 a day. EAS: 15 Android builds a month,
and over-the-air updates to 1,000 monthly users. Sentry: 5,000 errors a
month. R2: 10 GB, free egress. They came from pricing pages and
summaries of them on the day, not from an account, so check again at
sign-up.

**Found while mapping this, not acted on:**
- **Egress is the first ceiling, and these docs didn't name it.** 5 GB
  a month is 200 views of one 25 MB clip. It's why the R2 move has to
  come before the app is public. Added to `architecture.md`.
- **By the numbers, one account can still fill the file store in a
  day.** Slice 6 limits a person to 50 uploads in 24 hours and a video
  to 25 MB: 1.25 GB, against about 1 GB. This is arithmetic from the
  documented limits, not something run. To look at with the R2 move,
  where the ceiling is 10 GB.
- **`chasien.app` is in two places and isn't ours.**
  `request-room-verification` sends from `noreply@chasien.app`, and
  `create-community.tsx` previews a Room's address under it. Both are
  Phase 11 items now.
- **`request-room-verification` can't log in to a real mail provider.**
  It reads a host and a port, no username or password, with TLS off.
  Right for Mailpit. A Phase 11 item now.
- **Ten commits exist only on this laptop.** GitHub's `main` ends at a
  2026-09-22 commit, so Phase 10 so far has no copy anywhere else. The
  release keystore is in the same position.
- **No revenue plan exists anywhere in these docs.** Not decided today.
  The first Supabase Pro bill is the deadline for one.

**Not decided:** the email provider (Resend recommended, now that the
domain is known to be owned), and whether the contact address moves
from `info.chasien@gmail.com` to one at `chasien.com`.

**What would make us revisit it:** testers who can't be reached through
Play, or Google changing the closed-test rule or the verification fee.

---

## 2026-10-08 — "Resend email" did nothing after leaving the verify-email screen

One file, `mobile/src/app/c/[communityId]/verify-email.tsx`. Found on
the Galaxy A14 during slice 7's phone check, listed under slice 10, and
fixed ahead of it at Thenuja's request. The fix and its phone check were
done on 2026-10-02; the session ended before the write-up.

**What was wrong.** The screen has two states: a form with an address
input, and "Check your inbox" with a Resend button. Both buttons called
one handler, and the handler read the address from the input's state. In
the second state there is no input. Straight after the first send that
state still held what had been typed, so Resend worked. But the "check
your inbox" state is also restored from the database when the screen is
opened again, and then the input's state is empty: the handler's
`!email.trim()` guard returned, silently. The button the screen tells
you to come back to was the one that didn't work when you came back.

**The fix.** Resend sends to the address the link already went to
(`status.email`); the form still sends what's typed.

**Also in it:** a successful resend now says "Sent again. Check your
inbox." The first send changes the whole screen; a resend changed
nothing on it, so a working Resend and a dead one looked the same. That
was half of why the bug went unseen.

**Verified on the Galaxy A14** (2026-10-02), in a throwaway
domain-verified Room:
- Before the fix (slice 7's run): Resend after returning to the screen
  did nothing, and Mailpit still held one email.
- After: sent from the form (1 email), left the screen, reopened it,
  tapped Resend. 2 emails, and "Sent again. Check your inbox." on
  screen.
- Two taps inside one clock minute: the first sent, the second showed
  "You're doing that too often. Wait a moment and try again." and sent
  nothing. That's slice 6's limit reaching this screen as intended.
- Typecheck, lint and the React Compiler check pass (111 components, 0
  skipped).

**Verified over the API** (2026-10-08, the phone not connected): what
Resend does, as a seed account. Two requests for the same address: the
first email's link answers "This verification link is invalid." and the
resent one "You're verified!", with an approved membership. A resend
replaces the token, so only the newest link works. Nothing in the
function changed; this is to have it on record.

**Not checked on the phone:** opening a *resent* link there and seeing
the Room open. The link itself was opened over the API, and the Room
opening after a verified link was seen on the phone in slice 7.

**Noticed, not fixed** (now under slice 10): a mistyped address can't be
corrected. Once a link has been sent the screen only ever shows "Check
your inbox" for that address. It needs a "use a different address"
control, which is a small addition, not part of this bug.

**Seen in passing:** the rate-limit counters left by the interrupted
test on 2026-10-02 were gone by 2026-10-08, removed by the hourly purge
job. Its first run outside a test.

---

## 2026-10-02 — Phase 10, slice 7: the security re-check, as something that can be run again

Migration `20261002150000_closed_by_default_the_rest.sql`, and five new
files in `supabase/tests/`: `security_invariants.js`,
`security_isolation_suite.js`, `security_edge_live.js`, `run.js`, and a
helper added to `sqlsuite.js`. No app change.

**What it is.** `node supabase/tests/run.js --live`: 521 checks against
the local stack, one summary, the row counts before and after. Three
kinds:
- **23 rules read from the catalogs** (`security_invariants.js`). No
  data, no throwaway Rooms. Each asks whether anything in the schema
  breaks a rule and names what does: a table without RLS, a function
  that's an endpoint and isn't on the list, a server-set column a client
  may write, a write grant with no policy or a policy with no grant, a
  text column with no limit, a writable table with no rate limit, a
  public bucket, a default that opens new objects.
- **An isolation matrix, 156 checks** (`security_isolation_suite.js`).
  One Room with one of everything, each of its 16 tables read as a
  member, an outsider, a removed member, a pending requester, a member
  the author has blocked, and signed out.
- **Every Edge Function action by someone who may not, 54 checks**
  (`security_edge_live.js`), then that nothing changed.
- Plus the suites written with slices 2 to 6, which were already
  there.

**Why rules, and not only more test cases.** Every hole this phase
closed was a default nobody chose: functions open to all, tables granted
whole, policies left behind by a feature that moved. A test case checks
the thing someone thought of. A rule over the catalogs checks the thing
nobody did: the next function, the next column. Run before this
migration, it failed 8 of its rules.

**The worst finding of the phase came out of writing one rule.** "The
tables only the server writes grant clients nothing" flagged
`room_email_verifications`, because clients can read it. They need to:
the app shows "we sent a link to x". But the policy was "a user can see
their own verification requests", on every column, and one of the
columns is the token. The token is the whole proof that someone received
an email. So:
1. ask for a link to be sent to any address at the Room's domain;
2. read the token out of your own row over the API;
3. open the link.

Done as a seed account against the real API, with the address
`the-dean@example.com`: "You're verified!", an approved membership, the
email never looked at. A domain-verified Room could be joined by anyone
with an account. The 2026-09-16 audit had closed *writing* your own
verification row; reading the secret out of it stayed open for
sixteen days. Fixed with a column grant: SELECT on everything but the
token. `security_invariants.js` now has a list of secret columns no
client may read.

**The rest of what the rules found,** all in the same migration:
- **New tables and sequences were open by default,** as functions were
  before slice 2. Supabase's default privileges give a table made by a
  migration to `anon` (read) and `authenticated` (read and write, every
  column). That is where the blanket grants of slices 3 and 4 came
  from. Withdrawn.
- **`anon` held SELECT on 24 tables and the inbox view.** No policy ever
  let it read a row. Revoked: signed out, a table is now refused, not
  empty.
- **50 unusable grants** to `authenticated` (TRUNCATE, REFERENCES,
  TRIGGER). Revoked.
- **Two policies named no role,** so applied to signed-out callers too.
  Narrowed to `authenticated`.
- **Three policies had no grant:** "authors can edit their own" on
  posts, comments and messages. Nothing can edit today. Dropped, by
  slice 3's reasoning: a policy with no grant is one stray `grant` away
  from silent editing. When editing ships it brings policy, grant and
  `edited_at` trigger together.
- **Hiding a post and voting had no rate limit.** 60 a minute each.
- **Fifteen text columns had no length**: removal and moderation
  reasons, stored file paths, a Room's accent colour, the address a
  verification email goes to. Limited; an accent colour must be a
  six-digit hex colour.

**Checked and found sound** (worth recording, since it was a doubt):
- **A blocked member can't read a blocking author's post through its
  attachments.** The policies on `post_media`, `polls`, `poll_options`,
  `events`, `post_tags` and `post_likes` don't mention blocks; they say
  "readable wherever the post is". That holds, because the subquery on
  `posts` inside each is itself filtered by `posts`' policy, which does.
  Ten tables, all zero rows for the blocked member.
- **The helper rule from slice 2:** every one of the 38 policy calls
  still passes `auth.uid()`.
- **All 34 wrong-role attempts on Edge Functions are refused,** with a
  status and a sentence, and change nothing. The functions run as the
  service role, so those checks are only in their own code.

**Two things the tests got wrong before the code did:**
- An accepted friendship is readable by anyone signed in. The matrix
  first called that a leak. It's by design: profiles list friends. A
  *pending* request is its two people's only, and that's what it checks
  now.
- "No key" has to mean no `apikey` header either. With the anon key and
  no session, the three functions the database calls run, as they're
  built to: they act only on rows they read themselves.

**One flaky check, and what it showed.** The email limit's check failed
once in the full run: its two requests fell either side of a minute
boundary and both were accepted. That is the fixed-window behaviour
slice 6 chose, seen in the wild. The check now asks until one is
refused.

**Verified:**
- `run.js --live`: 521 of 521, row counts identical before and after.
- The token attack repeated after the migration: reading the token is
  refused (403), no membership.
- On the Galaxy A14: the app's verify-email flow, start to finish. The
  email was requested from the phone, the screen was left and reopened
  and still said where the link went (the read the app is allowed), the
  emailed link opened with no key, and the Room opened in the app.

**Found on the phone, not fixed:** on that screen, "Resend email" does
nothing once you've left and come back. The handler takes the address
from the input's state, which is empty after a reload, and returns
early. A dead control. Listed under slice 10.

**Not covered by the re-check:** Realtime (that a subscriber only
receives rows RLS lets them read) is exercised by hand on the phone, not
by a script. Storage rules are covered for post media only.

**Environment:** Metro's background task reached its two-hour limit
during the slice and was not restarted; the phone was unplugged shortly
after. Both were only needed for the phone check, which was done.

---

## 2026-10-02 — Phase 10, slice 6: limits, so one account can't fill the database or the file store

Four migrations (`20261002140000_text_length_limits`,
`140100_rate_limits`, `140200_upload_limits`,
`140300_unused_media_cleanup`), a new Edge Function
(`cleanup-unused-media`), a change to `request-room-verification`, and
in the app `constants/limits.ts`, a `maxLength` on 22 inputs and a
60-second clip cap.

**What was wrong.** Nothing was limited. Slice 4's control run had a
200,000-character post accepted. A survey for this slice found a length
rule on four columns in the whole schema, a `maxLength` on two inputs,
no limit on how often anyone could do anything, a verification email
that could be requested without end, and no limit on how many files a
person could upload.

**The plan changed after a question.** The first proposal was size
limits and per-minute or per-hour rates. Thenuja approved the numbers
and asked whether they would actually stop the project running out of
storage. They wouldn't have:
- **Database (500 MB).** App data was 1.7 MB. A normal message row is
  about 130 bytes. But one account at the proposed limit, 30 messages a
  minute of 4,000 characters, writes about 170 MB a day. A rate per
  minute caps speed, not the total.
- **Files (about 1 GB on the free tier).** 38 MB in 28 post files, 1.4
  MB each on average, because video is uploaded as recorded: up to 50 MB
  a file, no compression module in the app, no limit on the number of
  uploads, and an upload doesn't need a post. Deleting a post left its
  files. Twenty maximum-size videos would fill it.

So the slice gained daily caps, an upload cap, a smaller video limit,
cleanup jobs, and a clip length. All numbers agreed with Thenuja, who
also asked for the 60-second clip cap.

**What was built.**
- **Text limits,** as CHECK constraints: post 2,000, comment 1,000,
  message 4,000, bio 160, name 50, Room name 50 and description 300,
  sub-group the same, story caption 200, poll question 150 and option
  60, event title and location 100 and link 500. Each is far above the
  longest value in the data, so they were added validated. The same
  numbers are `maxLength` on the inputs.
- **Rate limits,** per person: messages 30 a minute and 2,000 a day;
  comments 10 a minute and 500 a day; likes 60 a minute; reactions 60 a
  minute; posts and events 10 an hour and 30 a day; stories the same;
  reports 10 an hour; friend requests 20 an hour; Rooms 5 a day.
- **The verification email:** 1 a minute per Room and 5 an hour, in the
  Edge Function, checked before the token is replaced so a refused
  request leaves the earlier link working.
- **Uploads:** 50 files per person in 24 hours, across all buckets.
  Video in posts and stories 25 MB, down from 50.
- **Clips: 60 seconds.** The in-app camera and the OS camera stop there.
  A longer gallery video is dimmed in the grid and says why when tapped;
  the story picker refuses one with the same sentence.
- **Cleanup, on `pg_cron`:** files nothing points at (daily), old
  notifications (90 days, daily), old counters (hourly).

**How the rate limits work, and why this way.**
- **A counter table, not a count of recent rows.** `rate_limit_counters`
  has a row per person, action and window. `hit_rate_limit()` adds one
  and raises past the limit: one indexed upsert whatever the table's
  size. Counting a person's messages in the last minute would need an
  index `messages` doesn't have, on its hottest path, and slow down as
  it grew.
- **Fixed windows** (the minute, hour or day it falls in), not sliding.
  Someone can do a minute's worth either side of a boundary. It's a
  ceiling, not a meter, and a sliding window costs a row per action.
- **A trigger per table,** limiting `auth.uid()`. No user, no limit: the
  service role, cron and seeds pass. A post made inside `create_post()`
  counts against its caller.
- **A refused insert leaves nothing behind.** The increment is in the
  refused statement and rolls back with it, so hammering a limit doesn't
  extend it.
- **One sentence for every limit,** raised as `P0001`, so the app shows
  it. It doesn't say which limit or when to try again: every limit is a
  minute, an hour or a day, and "wait a moment" is true of the ones a
  person meets by accident.

**The upload cap didn't work the first way.** It was written like the
others: a policy function that counted the upload in the counter table.
The upload succeeded and the counter stayed at 0. The Storage service
evaluates the INSERT policy inside a transaction it rolls back (a
permission test), uploads the bytes, then writes the row as its own
role, past RLS. Anything a policy writes is undone. So the function
counts what persists, the person's own rows in `storage.objects` over
the last 24 hours. Two consequences: deleting your uploads gives the
allowance back, which is right for a limit on what's stored; and the
count is an unindexed scan, since the table belongs to the Storage
service and a migration may add policies to it but not indexes. Fine at
free-tier size; to revisit with R2.

**Cleanup: what counts as unused.**
- A file no row points at, once it's 24 hours old.
- A file whose only posts or messages were removed, once the removal is
  7 days old. The proposal said "files of deleted posts" with no delay.
  Seven days is so a report about removed content can still be reviewed
  with its media; the report's text snapshot stays for good.
- `unused_media()` decides and returns paths; the Edge Function removes
  them through the Storage API, because a file can't be deleted by
  deleting its row.

**Verified:**
- **The suite, 61 of 61.** Before the migrations every over-length value
  and the 31st message in a minute were accepted. After: each text limit
  with the limit accepted and one more refused; each rate limit with the
  last allowed and the next refused; a refusal not resetting the count;
  another person and the service role unaffected; the daily cap, by
  setting the day's counter to 1,999; the upload allowance at 49, 50 and
  with older files not counting; the counters and internal functions
  closed to clients; a 91-day-old notification deleted and an 89-day-old
  kept; of five stored files, exactly the two that should be unused
  listed.
- **Slices 2 to 5 again:** 52, 50, 42 and 26, all passing, with rate
  limits now on the tables they write. 231 checks across the five
  suites.
- **16 checks over the live API:** the second verification email
  refused (429, the sentence), the first link still working; a 26 MB
  video refused by the bucket; 50 real uploads accepted and the 51st
  refused, in another bucket too, someone else unaffected, and the
  allowance back after deleting; the 11th comment in a minute refused as
  the app sees it.
- **The cleanup function, for real:** an upload backdated two days was
  removed and one made a minute earlier wasn't. It also removed three
  files already in the local data that nothing pointed at: a 4.1 MB clip
  from a post deleted 17 days before, and two replaced Room pictures. A
  second call found nothing.
- **Typecheck, lint, the React Compiler check** (111 components, 0
  skipped).
- **On the Galaxy A14:**
  - A poll option stopped at 60 characters and the question at 150 with
    80 and 200 typed, and that poll, at both limits, was accepted by the
    server. The bio stopped at 160.
  - With the account's daily message count set to the limit, sending
    showed "You're doing that too often. Wait a moment and try again."
    and kept the typed text.
  - In the Clip tab, a video over 60 seconds was dimmed; tapping it
    showed the reason and didn't select it; tapping one within the limit
    cleared the notice.
  - A recording left running stopped by itself, first seen stopped 64
    seconds after the tap (polled every few seconds).
- Everything created was removed. Counts match the baseline, except
  stored files: 32, was 35, the three unused ones.

**Not checked:**
- The 4,000-character message cap by typing on the phone. `adb` drops
  input at that length, so the cap was checked on shorter fields; the
  message box has the same prop.
- A long video refused in the *story* composer. It uses the phone's own
  photo picker, which wasn't driven. The check is three lines in
  `lib/media.ts`.
- iOS.

**Corrected along the way:** the slice 9 plan said a chat message that
fails to send loses its text. The limit test on the phone showed it
doesn't; the screen restores the draft. What it drops is the message
being replied to. Roadmap fixed.

**Noticed, for slice 7:** a new table is open by default. Supabase's
default privileges gave `rate_limit_counters` to `anon` and
`authenticated` on creation (revoked in the same migration). It's the
default slice 2 withdrew for functions, and where the all-columns grants
of slices 3 and 4 came from.

**For Phase 11:** Auth's own rate limits and a signup captcha are
settings on the hosted project, not code; the two cleanup jobs that call
Edge Functions carry the local URL and key. All in the roadmap.

---

## 2026-10-02 — Phase 10, slice 5: profile details sit behind get_profile()

Migration `20261002130000_profile_details_behind_get_profile.sql`, and
two call sites in the app (`lib/profiles.ts`, `UserPreviewCard.tsx`).
Open since Phase 9's block slice (2026-09-21).

**What was wrong.** `profiles` has one SELECT policy, "readable by any
authenticated user", and RLS filters rows, not columns. That's on
purpose for handles and names: they appear wherever Room members are
shown, including between two people who have blocked each other in a
Room they share. The same policy gave out bio, `banner_url` and
`last_active_at`. The profile screen hides those once there's a block;
the API didn't.

**Reproduced first** (the suite, before the migration): the blocked
account selected the blocker's bio, banner and `last_active_at` from the
table, filtered on bio, and sorted every profile by `last_active_at`,
which is a list of who's online.

**What changed.**
- **The table:** SELECT is granted by column, on id, handle, name,
  `avatar_url` and `created_at`. The policy is unchanged. A hidden column
  can't be selected, filtered on or sorted by. `anon` loses the SELECT
  grant no policy ever let it use.
- **`get_profile(p_user_id)`,** SECURITY DEFINER: one whole profile, with
  bio, banner and last active null when `blocked_pair()` says there's a
  block between the caller and that person, either way. Handle, name and
  avatar always come back. Nobody: zero rows.
- **The app:** `fetchProfile()` calls it. `UserPreviewCard` read the
  table itself and now calls `fetchProfile()`. Nothing else read those
  columns; every embed of `profiles` asks for id, handle and name.

**Why this shape.**
- **Not a second policy.** One that hid whole rows between blocked
  people would hide their names in the Rooms and chats they share, which
  2026-09-21 decided against.
- **Not a second table** for the three columns. It would work, and RLS
  on it could say `not is_blocked_with(id)`. But it's a data migration
  and a second write path, for something two call sites read.
- **Both directions, not just "the blocked can't see the blocker".** It's
  the rule everywhere else (`is_blocked_with`), and the screen already
  behaved that way.
- **A new profile field is hidden by default.** It isn't in the table's
  grant or the function until someone adds it. That's the same posture
  as columns for writes (2026-09-16) and functions (slice 2).
- **A null bio now means "none, or not yours to see".** The function
  doesn't say which, on purpose: `block_status()` is what the screen
  already asks, and a separate "blocked" flag here would be a second
  place that answers it.

**Not closed, on purpose:** the banner *file*. `profile-media` is
readable by any signed-in person who knows a file's path, so someone who
kept the path from before a block could still fetch the image. They can
no longer learn the path. Closing it means changing the storage policy
for profile media, and avatars have to stay readable. Offered to
Thenuja with the plan; left for now.

**Verified:**
- **The slice's suite, 26 of 26** after the migration (16 failed
  before): the table refused for each hidden column, including filter
  and sort; `get_profile()` for an unblocked person, for yourself, for
  nobody; blanks for the blocked and for the blocker, and back again
  after an unblock; signed out refused; own edits and the heartbeat
  still land, a handle change and an edit to someone else's profile
  don't; the feed's join to authors, `search_profiles`, the inbox view
  and a report on a person all still read names; the report's snapshot,
  taken by a trigger, still has the bio.
- **Slices 2, 3 and 4 again:** 52, 50 and 42, all passing, and both live
  scripts.
- **Typecheck, lint, the React Compiler check** (111 components, 0
  skipped).
- **On the Galaxy A14:** own profile and its edit screen load; another
  person's profile shows their bio and "Active now"; the preview card
  from search shows the same. With that person blocking the phone's
  account, a fresh load of their profile shows name and handle, "This
  account isn't available.", and no bio or activity, and search no
  longer finds them.
- Data restored; counts match the baseline.

**Two things the phone check taught:**
- A profile screen that's already open keeps what it loaded. Blocking
  someone doesn't reach into their phone and clear it; the next load is
  what's protected. Seen when the block was inserted with the screen
  open, and it looked like a failure until a fresh load.
- The preview card under a block wasn't seen on the phone, because the
  only way to open it for someone outside your Rooms is search, and
  search rightly doesn't return a person there's a block with. The
  function's answer for that case is covered by the suite.

**Test helper:** `sqlsuite.js`'s `check` now reports an expression that
errors as a FAIL with the error. Before, one missing function in a
before-the-migration run aborted the transaction and took every later
check with it.

---

## 2026-10-02 — Phase 10, slice 4: a post is made by create_post() and nothing else

Migration `20261002120000_posts_only_through_create_post.sql`. No app
change. Closes the oldest open item of the 2026-09-16 audit, "direct
inserts into `polls`/`poll_options`/`post_media`/`events` that skip
`create_post`'s validation".

**What was wrong.** The cause slice 3 found behind `start_dm()`, again.
`create_post()` and `create_event_post()` were SECURITY INVOKER, so their
caller needed INSERT on five tables and policies letting an author attach
to their own post. Those let the author skip the functions.

**Reproduced first,** as a post's author, rolled back (and as
`supabase/tests/phase10_slice4_suite.js`, which failed 25 of its 42
checks before the migration):
- a post with no text, media or poll, inserted directly
- a one-option poll attached to an existing post
- 29 more options added to a poll people could already be voting on
- an event attached to a post that already has a poll
- 40 media items added to an old post, pointing at another Room's file
- media rows deleted from a published post, an edit nobody can see
- people tagged on an old post, by calling `tag_people_in_post()`
- through `create_post()` itself: 60 media items and a 40-option poll.
  The limits of 10 and 4 existed only in the app.

**The choice, and why A.** Put to Thenuja as two options:
- **A, taken:** both functions become SECURITY DEFINER and enforce the
  posting rule themselves; clients lose every direct write on the five
  tables.
- **B:** leave the functions and add guard triggers on the four
  attachment tables.

B keeps RLS as the thing that decides who may post, which is where this
codebase prefers that decision to live. But it needs a trigger per
table that can tell "inside `create_post`" from "afterwards", it leaves
`posts` itself insertable (so an empty post stays possible), and every
future attachment table needs its own guard. A has one place that says
what a post is. Its cost is that a function, not a policy, now decides
who may post, so that check carries the Room invariant and had to be
verified as carefully as a policy would be.

**What changed.**
- **`can_post_in_room(room, user)`**, internal: rank 1 or above, or rank
  0 in a Room with `members_can_post`. It reads `room_rank()`. This is
  the dropped `posts` INSERT policy, as a function.
- **Both functions** check it first, set the author to `auth.uid()`, and
  refuse everyone else with one sentence, "You can't post in this Room.",
  whether the caller isn't a member, is pending, is in a moderators-only
  Room, or named a Room that doesn't exist. No difference to probe.
- **Limits on the server:** at most 10 media, 2 to 4 options.
- **A media path must be `{room}/{caller}/{one file name}`.** That's what
  the upload produces and what the storage policy lets that person
  upload, so a post can only point at media its author uploaded for that
  Room. All 28 existing media rows already fit.
- **No client writes** on `posts` (insert), `post_media`, `polls`,
  `poll_options`, `events`. Six write policies dropped.
- **`tag_people_in_post()` is no longer callable over the API.** It was
  granted only because `create_post()` called it as the caller.

**Decisions inside it.**
- **The path check doesn't look the file up in storage.** It could
  (`storage.objects`), and would then prove the upload exists. But media
  is due to move to R2 behind `lib/media.ts`'s seam, and a check tied to
  Supabase Storage's own table would break on that day. The shape check
  survives the move. A path to a file that was never uploaded shows as a
  broken image on the author's own post, which harms nobody else.
- **The message is people-facing now.** The RLS refusal it replaces came
  back as a permission error, which `errorMessage()` hides behind the
  screen's fallback. This one is raised without an errcode, so the app
  shows it.
- **`vote_poll()` stays INVOKER.** Its rule, one choice unless the poll
  allows several, is also a trigger on `poll_votes`. Skipping the
  function skips nothing.
- **Text length is not here.** Nothing limits it anywhere; a
  200,000-character post was accepted in the control run. That needs
  numbers, and they're a product decision. Moved into slice 6.

**Verified** against the local stack:
- **The slice's suite: 42 of 42** after the migration. Every kind of
  post still made (plain, poll, media with framing and location and
  tags, event); the limits, each refused for its own reason, and the
  boundary values (10 and 4) accepted; ten ways of writing around the
  functions refused with "permission denied"; who may post, as a member,
  an outsider, a pending requester, a member of a moderators-only Room, a
  mod, the owner, a removed member and a signed-out caller; reads
  unchanged, members read and an outsider reads none.
- **Slice 2's and slice 3's suites again:** 52 of 52 and 50 of 50. Their
  live scripts: 17 of 17 and 21 of 21.
- **On the Galaxy A14,** from the app's own composer, as a plain member
  of a throwaway Room: a post with a gallery video (902 KB uploaded, the
  real path accepted), a poll, and an event. Then, with the composer
  open, the Room was switched to moderators-only and a poll sent: the
  screen showed "You can't post in this Room." and nothing was created.
- Signed-in callers can execute 24 functions now (was 25).
- Everything created was removed, the uploaded file included; counts
  match the baseline.

**The stack was down at the start of this slice** (the machine had
restarted). Docker Desktop started, the containers came back by
themselves except the edge runtime, as `running-locally.md` says, and
the data was intact at 82 migrations.

---

## 2026-10-02 — Phase 10, slice 3: the tables the column lockdown missed, and a way around start_dm()

Migration `20261002110000_remaining_blanket_grants.sql`. No app change.
The roadmap called this a tidy-up (client-written timestamps, stale
grants on a view). Surveying every table for it found two things that
weren't tidying.

**What was wrong.** The 2026-09-16 lockdown replaced the blanket grant
with column lists for the tables the app writes by column. Ten objects
stayed on the old grant, every column insertable and updatable.
- **A DM with anyone.** `start_dm()` enforces "you must be friends" and
  "not blocked". It was SECURITY INVOKER, so its caller needed INSERT on
  `conversations` and a policy allowing a DM they're part of. The same
  grant and policy let them insert the row without the function.
- **Sub-groups written directly.** Three policies from 2026-09-05 let a
  Room admin insert, update and delete sub-group rows. The app goes
  through the room-membership Edge Function, which validates them; the
  direct path skipped that, and the grant covered `member_count` and
  `created_at`.
- **Client-written timestamps** on likes, reactions, hidden posts and
  push tokens, open since the 2026-09-16 audit.
- **Grants nothing could use:** writes on `room_memberships` (no policy,
  by design) and on the `my_inbox` view, and DELETE on six tables with no
  DELETE policy.

**Reproduced first** (`supabase/tests/phase10_slice3_suite.js`, run
before the migration: 24 of its 50 checks failed):
- A non-friend inserted the DM and sent a message into it. With a block
  in place the message was refused, but the empty DM still appeared in
  the other person's chat list.
- A Room owner inserted a sub-group with `member_count` 9999 and a 2020
  `created_at`, then updated and deleted one.
- A like, a reaction and a hidden post dated 2020; a push token inserted
  directly and re-dated.
- DELETE on a post, a message, a comment, a profile: each "succeeded"
  and deleted nothing.

**What changed.**
- `start_dm()` is SECURITY DEFINER, body unchanged. The DM insert policy
  is dropped.
- `conversations` has no client INSERT, UPDATE or DELETE, and its three
  sub-group write policies are dropped. DMs come from `start_dm()`,
  sub-groups from the Edge Function.
- `post_likes`, `message_reactions`, `hidden_posts`: INSERT on the
  columns the app sends, no UPDATE. `push_tokens`: no INSERT or UPDATE;
  `register_push_token()` writes it.
- `room_memberships` and `my_inbox`: no write grants. DELETE revoked on
  comments, messages, posts, profiles and chat participants.

**Why this shape.**
- **The rule this slice turned up:** a function that enforces something
  can't be SECURITY INVOKER over a table its caller may also write,
  because the permission it runs on is the permission to skip it.
  2026-09-16 chose INVOKER for `create_post()` and `vote_poll()` on
  purpose ("atomicity without adding trust"), and for those the argument
  holds only as far as RLS and constraints carry every rule. `vote_poll`
  was already backed by a trigger for that reason. `create_post` is
  slice 4.
- **Policies dropped, not left behind a revoked grant.** A policy with
  no grant under it does nothing, but it reads as if a path exists, and
  one stray `grant` would bring the path back.
- **Refused outright rather than filtered to nothing.** RLS turns an
  UPDATE or DELETE with no matching policy into a statement that
  succeeds on zero rows. That's safe, and silent: nothing distinguishes
  "you may not" from "there was nothing to change". Without the grant
  it's "permission denied".
- **`polls`, `poll_options` and `events` left alone** for slice 4. They
  have the same problem and the same cause as `conversations` had, and
  the fix depends on what `create_post()` becomes.

**Verified** against the local stack:
- **The slice's suite: 50 of 50** after the migration, in one rolled-back
  transaction as real accounts. It covers the DM rules (non-friend,
  pending request, friends, the same DM from both sides, an outsider,
  after a block), sub-groups (owner refused, service role allowed),
  timestamps, the dead grants, and then every direct write in
  `mobile/src/lib`, inventoried by script: comment, unlike, untag, vote
  and retract, chat message, remove reaction, mark read, notifications,
  profile edit and heartbeat, report, story, unfriend, unblock, Room
  settings. One check was wrong, not the fix: a write to `my_inbox` is
  refused for being a non-updatable view before its grants are looked
  at, so the check reads the grants instead.
- **Slice 2's suite again, 52 of 52,** and its live script, 17 of 17.
- **21 checks over the live API:** the direct DM insert refused (403),
  `start_dm` refusing non-friends with its own message, a friendship
  made and a DM opened, used, read by the friend and by nobody else; a
  Room, a sub-group refused when inserted or patched directly and
  created, renamed, joined and deleted through the Edge Function; a
  dated like refused and a plain one dated by the server.
- **On the Galaxy A14:** a like, a hidden post and a chat reaction, each
  from the app, each landing with a server timestamp.
- Everything created was removed; counts match the baseline.

**Not checked on the phone:** push-token registration after this
migration. The phone was offline (Wi-Fi off), so the app couldn't fetch
a token to register. The suite calls `register_push_token()` as a
signed-in account and it passes.

**Noticed, for slice 9:** signing out doesn't remove the device's push
token, so a signed-out phone keeps getting the old account's pushes
until someone else signs in on it.

---

## 2026-10-02 — Phase 10, slice 2: functions are closed unless granted, and the helpers answer only about the caller

Migration `20261002100000_functions_closed_by_default.sql`. No app
change. Not on the roadmap's Phase 10 list: found while surveying the
database to plan the phase, the same day. The plan itself (nine slices,
security first) is at the top of Phase 10 in `roadmap.md`.

**What was wrong, two causes.**
- **Every function was an open endpoint unless a migration had closed
  it.** Postgres grants EXECUTE on a new function to PUBLIC. Supabase's
  default privileges add `anon` and `authenticated` by name. PostgREST
  serves every function in `public` at `/rpc/<name>`. So 43 of the 66
  functions could be called signed out, with only the anon key that ships
  in the app, and 55 signed in. Most check `auth.uid()` and refuse.
  `notify_mentions(p_text, p_room_id, p_actor_id, p_data)` didn't: it's
  SECURITY DEFINER, takes the "from" account as a parameter, and was only
  ever meant for the two mention triggers. Called directly it wrote a
  mention from anyone, to any member of any Room, with any payload, and
  the webhook would have pushed it. The same hole as slice 1, through a
  different door.
- **The membership helpers answered about anyone.** `is_room_member()`
  and its four siblings exist for RLS, and a policy runs as the person
  querying, so `authenticated` must be able to execute them. That makes
  them endpoints too, and they took any user id. The member list that RLS
  hides from non-members could be rebuilt one question at a time.

**Reproduced first.**
- Signed out (the `anon` role, inside a rolled-back transaction): a
  mention "from" one seed account to another account, in a Room the first
  isn't in. The row was written.
- Signed in as an outsider, over the API: `room_memberships` for a Room
  they aren't in returned zero rows, and `is_room_member()` and
  `is_room_owner()` returned true about its owner.

**What changed.**
- **Closed, then opened by name.** EXECUTE is revoked from PUBLIC, `anon`
  and `authenticated` on every function, then granted back: one to `anon`
  (`text_is_allowed`, which signup calls before an account exists), 25 to
  `authenticated` (the 18 the app calls, six helpers RLS evaluates, and
  `tag_people_in_post`, which `create_post` calls as the caller). The
  service role keeps all 66.
- **New functions start closed.** The default privileges are withdrawn.
  A function added later is callable by nobody over the API until its
  migration grants it. The same rule 2026-09-16 set for columns.
- **The five helpers return false for anyone but the caller**
  (`and user_id = auth.uid()` inside each `exists`). All 38 helper calls
  in RLS policies, public and storage, already pass `auth.uid()`, so no
  policy's result changes.
- **Four functions that must ask about other people use `room_rank()`**:
  `notify_mentions`, `notify_on_join_request`, `tag_people_in_post`,
  `can_remove_content`. It already existed for this, and isn't an
  endpoint.

**Why this shape.**
- **Not "add an `auth.uid()` check to `notify_mentions`".** That fixes
  one function and leaves the cause: the next definer function written
  for a trigger would be open the same way. Closing by default makes the
  safe state the one you get by doing nothing.
- **Not moving the helpers to a schema PostgREST doesn't expose.** It
  would close the endpoints too, and the policies would follow (they
  reference functions by identity, not by name). But the protection would
  then live in an API setting, the list of exposed schemas, which is set
  separately on the hosted project, and one wrong entry there would
  reopen all five without any migration changing. The caller-only rule is
  inside the functions, so it holds whatever the API exposes. It changed
  nine function bodies and none of the 38 policies.
- **`notify_on_join_request` moved off `is_room_moderator()` a day after
  moving onto it** (2026-10-01). The reason for that fix holds: ask a
  helper, don't name roles. It's a different helper because this trigger
  runs as the service role, where there is no caller to be asked about.
- **`toggle_message_pin()` is closed although it checks roles itself.**
  No screen calls it. The rule is "what the app calls", not "what looks
  safe". One grant when message pinning ships.
- **`text_is_allowed()` stays open to signed-out callers**, so anyone can
  test whether a word is on the blocked list. That's the price of
  checking a name at signup; the list was never secret from someone
  willing to try posting.

**Verified** against the local stack, as real accounts:
- **Privileges read back:** signed-out callers can execute 1 function
  (was 43), signed-in 25 (was 55). A function created after the migration
  has no grant for either.
- **The two attacks, over the real API:** the forged mention is refused
  signed out (401) and signed in (403), "permission denied for function
  notify_mentions". The outsider asking about the owner now gets false.
  `room_rank` and `toggle_message_pin` are refused.
- **52 checks in one rolled-back transaction**, each run the way
  PostgREST runs a request (role and JWT claims for one account): a Room
  created by a signed-in person; a join request written as the service
  role notifying exactly owner, admin and mod; the helpers truthful about
  the caller and false about others, for a member, a mod, an admin, an
  owner and an outsider; a post with mentions, tags and a poll (the
  outsider mentioned and tagged in it gets nothing); like, comment, vote,
  event post; removal and pinning decided by rank, each refusal read for
  its reason; group chat, stories, a DM, friends, blocking, reports,
  push-token registration. All pass. Nothing left behind, nothing pushed.
- **17 checks over the live API** for what a transaction can't cover: a
  real signup (the profile trigger runs as the auth service), a join and
  an approval through the `room-membership` Edge Function, a self-promotion
  refused, a post with a mention by the new member, an outsider reading
  zero posts, a member signing a Room's file and an outsider refused by
  the storage policy, and the account deleting itself through
  `delete-account` (the service-role RPCs). All pass.
- **On the Galaxy A14:** Home, a Room feed, Activity, Explore and the chat
  list load. With a chat open, a message sent by a seed account over the
  API appeared within four seconds without touching the phone (Realtime
  evaluates the same policies), and a reply typed on the phone landed.
- Everything created was removed; every count matches the baseline.

Both scripts are kept in `supabase/tests/`, the first checks in this repo
that outlive the session that wrote them. Slice 7 builds the full sweep on
them.

**Noticed, not changed:**
- `toggle_post_pin()` refuses with "Only an owner or mod can pin a post."
  An admin can pin; the message predates the admin role.
- `conversations` still has every column in its INSERT and UPDATE grants.
  Added to slice 3.

---

## 2026-10-02 — The three bugs from the unchecked-items pass, fixed

The entry below found them; this is the fixes, in the order they were
done. One config line, one new dependency (`expo-navigation-bar`, free,
part of the Expo SDK), and small changes to five client files.

**1. The emailed verification link (401).** `supabase/config.toml` now
has `[functions.verify-room-email]` with `verify_jwt = false`.
- **Why config and not code:** the gateway refused the request before
  the function ran, so nothing inside the function could have fixed it.
  The function was always written to be public; this is the missing
  declaration. The same section is read by `supabase functions deploy`,
  so the hosted project gets it too.
- **Only this function.** The other seven keep the JWT check. The
  emailed token stays the credential, and the function still re-checks
  the address against the Room's required domain (2026-09-16).
- A `config.toml` change needs the stack stopped and started
  (`running-locally.md`, gotcha #11).

**2. System bars follow the app's mode, not the phone's.** Three parts,
because Android has three things to tell:
- **Status bar:** `<StatusBar style={mode === 'light' ? 'dark' : 'light'} />`
  in the root layout. Nothing set it before, so Android's default (light
  icons) applied everywhere.
- **Navigation bar, main window:** `<NavigationBar>` from
  `expo-navigation-bar`, same style, same place. React Native sets this
  bar once, when the activity is created, from the *phone's* theme, and
  has no API to change it afterwards. React Native Screens has no option
  for it in this version (4.26) either. So this needed a native module
  and a dev-client rebuild.
- **Navigation bar, sheets and dialogs:** `Appearance.setColorScheme()`
  with the stored mode, in `ThemeProvider`. A `<Modal>` is its own
  window, and React Native styles that window's bar from the OS-level
  colour scheme. The module alone left every sheet in a Dark app on a
  light bar; the scheme alone left the main window on one. Each was
  tried by itself on the phone before both went in.
- **Not `style="auto"`.** It follows the phone's theme, which is the bug.
- The clips and story viewers, dark in both modes, mount their own pair
  with `style="light"`. The story viewer had neither before.
- `setColorScheme` is skipped on web: react-native-web's `Appearance`
  doesn't have it.

**3. Theme swatches in New Room.** `create-community.tsx` keeps the
selected *position* (`accentIndex`) instead of the selected colour, and
derives the colour from it. Two swatches share a hex in Dark mode, so
comparing colours lit both. It also means a mode change while the form is
open can't leave a colour from the other palette selected.

**Considered and left for the APK Beta Phase:** the push notification
icon and channels. The only monochrome icon in the repo is the Expo
template's, and a channel's importance can't be changed once it exists
on someone's phone, so both wait for real branding and a decision. Now a
sub-item in `roadmap.md`, with a second one under Phase 11 for
`PUBLIC_FUNCTIONS_URL` (the emailed link defaults to `127.0.0.1`).

**Verified on the Galaxy A14, local stack:**
- **Link, before:** `verify-room-email`, `room-membership` and
  `notify-new-message` all answered 401 with no key.
- **Link, after:** `verify-room-email` reaches its own code (a bad token
  gets its "invalid link" page); the other two still answer 401.
- **Link, end to end:** a throwaway domain-verified Room, the address
  typed into the app's Verify screen, the link from the email opened in
  Chrome on the phone with nothing added. "You're verified!", an
  approved membership, "Already verified" on a second open, and the app
  then opens the Room.
- **Bars,** read from screenshots (bar background, and whether the
  icons are lighter or darker than it):

  | Case | Status bar | Navigation bar |
  |---|---|---|
  | App Dark, phone Light: Home, Settings, a sheet, cold start | light icons | dark, light buttons |
  | App Light, phone Light: Home, Settings, a sheet, cold start | dark icons | light, dark buttons |
  | App Light, phone Dark: Settings, a sheet, cold start | dark icons | light, dark buttons |
  | App Dark, phone Dark | light icons | dark, light buttons |
  | Clips viewer and story viewer, app Light | light icons | dark, light buttons |
  | Back on the feed after each viewer, app Light | dark icons | light, dark buttons |

  Before the fix: App Light had white icons on white, and App Dark on a
  Light phone had a light navigation bar, on the main screen and under
  every sheet. The two viewer rows were taken before `setColorScheme`
  went in and not repeated after; that call doesn't touch what they
  mount.
- **Swatches,** Dark mode: opens with only swatch 1 selected; tapping 5
  selects only 5; tapping 1, only 1; tapping 3, only 3. Before, 1 and 5
  lit together.
- Typecheck, lint and the React Compiler check pass (111 components, 0
  skipped). `npm ci --dry-run` accepts the lockfile.
- Test Rooms, files, the verification row and the test emails removed;
  every count matches the baseline (15 Rooms, 25 memberships, 66
  notifications, 33 posts, 7 messages, 0 stories, 35 stored files).

**Not checked:** iOS (no device; `Appearance.setColorScheme` and both
components exist there, the navigation bar one as a no-op) and the web
build.

**Found while rebuilding:** `npx expo run:android`, started from a
script, hung on its own `adb start-server` and left adb unresponsive,
twice. The build was done with `gradlew.bat app:assembleDebug` and
`adb install -r` instead (9 minutes). Gotcha #12 in
`running-locally.md`.

---

## 2026-10-02 — Everything this log still listed as unchecked, checked on the A14

No code changed. Three earlier entries ended with things that weren't
exercised; this is the pass over all of them, on the Galaxy A14 against
the local stack. It found three bugs, listed at the end, none fixed yet.

**What was open:**
- 2026-10-01: the ADMIN badge in light mode.
- 2026-09-17 (React Compiler, batch 2): create-community, create-story,
  the sub-group creator, verify-email, post detail and profile edit.
- 2026-09-17 (batch 1): the clips viewer's `loadOlder`.
- 2026-09-23 (Phase 10 slice 1): a chat push arriving on a real device
  after `notify-new-message` was rewritten.

**Verified:**
- **ADMIN badge, light mode.** Same check as dark mode: a member made an
  admin in the local database, ADMIN beside their post, role put back, no
  badge. Readable in both themes.
- **Post detail.** Opened from a notification; like and unlike; a comment
  added, then deleted through the confirm sheet.
- **Profile edit.** A bio saved, survived a reload, showed on the profile,
  and was cleared again.
- **Create-community.** A Room created from the form; the hardware back
  button on a half-filled form asks before discarding.
- **Sub-group creator.** An empty name is refused with the message shown;
  a request-to-join sub-group was created.
- **Create-story.** A gallery photo with a caption: the file landed in
  `story-media` (39,640 bytes after compression), the ring appeared, the
  viewer played it and closed itself.
- **Verify-email.** An address at the wrong domain is refused with the
  server's message. One at the right domain shows "Check your inbox",
  writes the row and sends the email (Mailpit). The link in that email is
  bug 1 below.
- **Clips `loadOlder`.** 45 clips in a throwaway Room (one small video,
  45 posts pointing at it), opened on the newest. Swiped to the last one
  and back up: every clip once, in order, across both page boundaries
  (25 to 24, 5 to 4), and swiping past the oldest stays on it.
- **Chat push.** A seed account sent a message through the public API
  into a channel the phone's account is in, with the app in the
  background.
  - The row was claimed (`pushed_at` set about a second after the
    insert) and Expo answered `ok`.
  - The notification arrived: the sender's name as the title, the message
    as the body.
  - Tapping it opened that chat in that Room.
  - Calling the function again for the same message, with forged wording
    in the body, sent nothing ("already pushed, or no such message").
- Everything created for this was removed, files included, and every
  count matches the baseline (15 Rooms, 25 memberships, 66 notifications,
  20 conversations, 30 participants, 33 posts, 7 messages, 0 stories, 35
  stored files, 6 comments, 7 likes).

**Found, not fixed:**
1. **The emailed verification link answers 401.** Opening it returns
   `UNAUTHORIZED_NO_AUTH_HEADER`: the gateway wants a JWT before the
   function runs. `verify-room-email` is meant to be public (its own
   comment says so; the token is the credential), but nothing ever told
   Supabase that. `config.toml` has no `[functions.verify-room-email]`
   section with `verify_jwt = false`, and never had. With the anon key
   added by hand the function works: "You're verified!", an approved
   membership, "Already verified" the second time, and the app opens the
   Room. So domain-verified Rooms can't be joined from a real email
   today. The 2026-09-16 check of this function got "You're verified!",
   so either it sent a key with the request or the edge runtime of the
   time didn't ask for one; which isn't recorded.
2. **In light mode the status bar is white on white.** Nothing sets the
   status bar's icon colour. The generated Android theme leaves it at
   light icons, which suits dark mode only by luck. The clips viewer is
   the one screen that sets it. The navigation bar has the opposite
   problem: it follows the *phone's* theme, not the app's, so it stays
   light under a dark app on a light-mode phone.
3. **New Room, dark mode: two theme swatches look selected.** Swatch 1
   (`neutral[900]`) and swatch 5 (`accent.DEFAULT`) are the same hex in
   dark mode, and "selected" compares the colour, not the position. The
   `key` was already changed to the index for this reason; the selection
   wasn't.

**Noticed, for the APK Beta Phase** (with yesterday's default icon):
pushes land in FCM's fallback channel, because the app creates no
notification channel and the payload names none. It's the channel a user
sees in Android's settings as "Miscellaneous".

**Environment notes:** the phone's Wi-Fi was off, so it was switched on
for the push check and off again after. Metro, started as a background
task, was stopped by the task's 30-minute limit mid-session; the app
kept running on the bundle it had, and Metro was started again.

---

## 2026-10-01 — Two places the admin role never reached, and stale docs

Found by reading the whole codebase at the start of a session, not by a
report. Migration `20261001100000_join_requests_notify_admins.sql`, a
change to `PostCard.tsx`, and a refresh of `README.md`,
`architecture.md` and `running-locally.md`.

**Admins weren't told about join requests.** `notify_on_join_request()`
was written on 2026-09-02 with the roles typed out: `('owner', 'mod')`.
The admin role arrived on 2026-09-05. That work widened
`is_room_moderator()`, so every policy calling the helper picked admins
up, but this trigger doesn't call it and was left as it was. So an admin
could approve a request (the Edge Function's `requireModerator` allows
it) without ever getting the notification or the push.

**The fix asks the helper instead of naming roles.** The recipients are
now `is_room_moderator(rm.room_id, rm.user_id)`, so the people told about
a request are the people who can answer it, and the next role change
can't leave this behind. Adding `'admin'` to the list would have fixed
today's bug and kept the cause. Every migration and Edge Function was
searched for the same pattern; this was the only one. Requests already
pending aren't notified again.

**An admin's posts had no badge.** `PostCard` decided the badge with
`authorRole === 'owner' || authorRole === 'mod'` and labelled it OWNER or
MOD. `FeedPost.authorRole` gained `'admin'` on 2026-09-21, but this check
didn't. It's a lookup now (`ROLE_BADGE`: OWNER, ADMIN, MOD), so a role
without an entry shows nothing, rather than a wrong label. Every other
role check in the client already included admin.

**The docs had drifted.** `README.md` still said "pre-implementation" and
listed `mobile/` and `supabase/` as planned. The top of `architecture.md`
still had three roles, three visibility modes, R2 as the media store, CI
running tests, and a "Not yet decided" list of things decided long ago.
`running-locally.md` had the repo's old path. All now describe what
exists. None of the admin role, sub-groups, friends or domain
verification (2026-09-03 to 2026-09-08) has an entry in this log; their
migrations' own comments are the record.

**Found while starting the stack: the repo had moved, and Docker hadn't
noticed.** Every Edge Function answered 503 ("failed to determine
entrypoint"). The containers were created when the repo lived at
`Desktop\chasien`, and the edge runtime was still bind-mounted to
`Desktop\chasien\supabase\functions`. Docker had recreated that path as
an empty folder, so nothing failed loudly. `supabase stop` then
`supabase start -x vector` from the new location recreated the containers
with the right mount. The database is a named volume, so it came back
whole: 79 migrations, and the row and file counts matched the ones taken
before stopping (a dump was taken first as well). Now gotcha #10 in
`running-locally.md`.

**Verified:**
- **The trigger, before and after,** with one script: a throwaway
  request-to-join Room with an owner, an admin, an admin who muted the
  Room, a mod and a member, built from seed accounts inside a transaction
  that is rolled back. The request is inserted as the service role, the
  way the Edge Function does it.
  - Before: owner and mod notified, admin not. The bug, reproduced.
  - After: owner, admin and mod each get one; the muted admin and the
    member get none.
  - Each notification names the requester as actor and target.
  - Nothing left behind either time: no test Room, notifications still
    66, memberships still 25, and the push queue empty, so nothing was
    sent.
- **The badge, on the Galaxy A14** (dark mode): one Uchihas member was
  made an admin directly in the local database, the feed showed ADMIN
  beside their post and OWNER beside the owner's, the role was put back,
  and the feed showed no badge for them. No admin rows remain.
- **End to end on the Galaxy A14, with the phone online.** A throwaway
  request-to-join Room owned by a seed account, with the phone's own
  account as its *admin*. A second account signed in with the anon key
  and asked to join through the real `room-membership` Edge Function.
  - The owner and the admin each got a `join_request` notification, and
    both rows were claimed for push.
  - Expo answered `ok` for the admin's device; the owner has no device
    ("no registered devices").
  - The push arrived on the phone with the app in the background:
    "Outside Tester wants to join Push test room".
  - Tapping it opened Activity with the request and Accept / Skip.
  - Accept, as the admin, approved it: the requester became an approved
    member, the member count and General chat went to 3, and the
    notification was cleared.
  - The Room was deleted afterwards, and every count matched the
    baseline (15 Rooms, 25 memberships, 66 notifications, 20
    conversations, 30 participants, 7 moderation rows).
- Typecheck, lint and the React Compiler check pass (111 components, 0
  skipped).

**Not checked:** the badge in light mode. It reuses the existing badge
style, which is unchanged.

**Noticed, for the APK Beta Phase:** the push shows Expo's default
notification icon, because `app.json` sets none for `expo-notifications`.

---

## 2026-09-23 — Phase 10, slice 1: a push is built from the row, not the request

Migration `20260923100000_push_claimed_from_the_row.sql`, and both push
Edge Functions rewritten. First item of Phase 10, and the one that blocks
Phase 11: this had to be closed before the backend is hosted.

**The hole** (found 2026-09-22): `notify-activity` and `notify-new-message`
took the notification or message from the request body, and the only gate
was a valid JWT — which the anon key inside every build is. So anyone
could have pushed made-up notifications to any account, or sent their own
wording to every member of a chat. Proven locally with the anon key alone.

**Considered: a shared secret.** The database's webhook would send a
secret the functions check, kept in Vault on one side and the functions'
secrets on the other. Rejected: it has to be kept in step in two places,
in both the local and hosted setups, and anyone who obtained it could
still inject content.

**Chosen: make a forged call pointless.**
- The functions ignore the body apart from the row's id.
- They read the row themselves with the service role, so the push is
  built from what's actually in the database.
- They claim the row first, in one statement:
  `update … set pushed_at = now() where id = $1 and pushed_at is null`,
  returning the row. Whoever claims it is the one that sends.

So a forged call can at most ask for a push that the database was about to
send anyway, and only in the moment before the real call claims the row.
Afterwards it does nothing. The same claim makes a double push impossible,
which nothing prevented before, and an unknown id and an already-pushed
one give the same answer, so ids can't be probed.

**`pushed_at` is server-only.** It's absent from every column grant
(20260916150000), so a client can't claim a row itself to silence
someone's push. Checked: an ordinary client's update is refused with
"permission denied".

**If Expo itself is unreachable,** the claim is given back, so a retry can
still send. A push lost silently would be worse than one sent twice, and
the claim makes twice impossible anyway.

**The hourly story-cleanup job is left as it is.** `pg_cron` calls it with
the anon key too, but it takes no input and only deletes stories that have
already expired, so a caller gains nothing. Noted rather than changed.

**Verified** (10 checks with the anon key alone, on throwaway accounts,
where the real recipient has no push token and the account a forged body
names has a made-up one, so a successful forgery would show as "sent"):
- a real notification still reaches the function, which claims the row
- a replay of an already-pushed row sends nothing
- an unknown id sends nothing, with the same answer as a replay
- a body with no id is refused
- a forged body naming a different recipient can't redirect the push: the
  recipient comes from the database
- the same for a chat message pointed at another conversation
- both rows end up claimed, so a second call sends nothing
- a signed-in client can't set `pushed_at` itself

Separately, the full send path was exercised with a throwaway holding a
made-up Expo token: the function ran end to end and Expo answered that the
token isn't registered, which is the expected answer for a made-up one.
Delivery to a real device is the unchanged part of the path, and is worth
one check on the phone when it's next connected.

---

## 2026-09-22 — Phase 9, slice 6: deleting an account, for real

Migration `20260922120000_account_deletion.sql`, a new `delete-account`
Edge Function, `lib/account.ts`, a Settings → Delete account screen, and an
admin "Delete an account" screen. That completes Phase 9.

**Decided with the user:**
- everything the person posted is deleted
- each Room they own passes to the next role down
- a DM with them disappears for the other person too
- reports and the moderation log are kept
- emailed requests are handled within 30 days

**What was already there.** The foreign keys to `profiles` either CASCADE
(likes, reactions, votes, memberships, friendships, blocks, notifications,
push tokens, and whole DM conversations) or SET NULL (posts, comments,
messages and stories, which is where the app's "Deleted user" fallback
comes from). A trigger, `promote_next_owner_on_owner_departure`, already
handed an owner's Room to the next admin, mod or member when their
membership row went. So deleting the Auth user alone would already have
kept all their content, and left a Room with nobody else in it behind,
ownerless.

**The deletion, in order:**
1. **List the files** (`account_storage_paths()`). Every upload path is
   `{scope}/{uploader}/…`, so this is their uploads, their profile
   pictures, everything in a Room about to be deleted, and everything in
   their DMs, the other person's files included.
2. **`delete_account_data()`, one transaction.** A Room nobody else is in
   is deleted. Otherwise their owner membership is deleted, the trigger
   hands the Room over, and the handover is logged in that Room's
   moderation log. Then their posts, comments, messages and stories are
   deleted, taking other people's comments and replies on them along, as
   deleting a post always does.
3. **Delete the Auth user,** which cascades the rest.
4. **Remove the files.** Last, so a failure part-way never leaves content
   pointing at files that are already gone. A retry after a failed Auth
   step is safe, because step 2 then finds nothing left to do.

**One rule for who takes over.** `room_successor()` holds the ordering the
trigger used (admin, then mod, then member, longest-standing first). The
trigger now calls it, and so does the preview the person sees ("Uchihas:
goes to @realthenuja"), so the preview can't disagree with what happens.
It also gained a tie-break by user id: two people who joined at the same
moment used to be picked arbitrarily.

**The password has to be fresh.** Deleting your own account requires the
password entered in the last 5 minutes, not just a signed-in session, so
an unlocked phone or a stolen token isn't enough. The check reads the
token's `amr` claim, which records when the password was entered. Checked
before relying on it: a token refresh gives a new `iat` but keeps the
`amr` timestamp. The app signs in again with the password just before
calling.

**Emailed requests** (Google Play wants deletion possible without the
app). An app admin looks the account up by email (`find_account_by_email()`,
service role only, because emails live in `auth.users`) and deletes it the
same way. Admins can't delete another admin's account, the same rule as
suspending, and their own account goes through Settings like anyone
else's. The public page is the guidelines' new "Deleting your account"
section; hosting it at a URL is part of the APK Beta Phase's download
page.

**Found along the way:**
- **New Edge Functions need the stack recreated.** The local edge runtime
  only serves a new function once the containers are recreated. This time
  `supabase stop` / `supabase start -x vector` took under a minute with no
  downloads, thanks to the image pins from 2026-09-21. A `pg_dump` taken
  first confirmed every count was identical afterwards.
- **The first test run failed part-way** (a trigger already adds both
  people to a new DM) and left three test files behind, because the
  cleanup couldn't find files whose owner was already gone. They were
  removed, and the test cleanup now finds each throwaway's files with
  `account_storage_paths()` before deleting anything.

**Verified:**
- **52 direct-API checks, on throwaway accounts.**
  - The world under test: a leaver who owns a Room with an admin, a mod
    and a member (who joined in the opposite order), a Room with two
    members, and a Room they're alone in; who is a member of a fourth;
    and who has posts, comments, replies, chat messages, a story, a like,
    a friendship, a DM, files in every bucket, and reports both ways.
  - Checked: the preview; every refusal (no session, a non-admin, an
    admin deleting another admin or themselves, and all four internal
    functions not callable); the deletion; everything that should be gone
    (content, files, DM, push token, the lone Room); and everything that
    should stay (other people's content and files, a surviving Room's
    picture, the handovers in the moderation log, reports without the
    reporter's name, and the member count).
  - The admin path: finding an account by email (any case, stray spaces)
    and deleting it.
- **4 checks on the password rule**, after actually waiting 5 minutes 20
  seconds: a stale password is refused, a token refresh doesn't get round
  it, the account survives, and entering the password again works.
- **16 UI checks in the app (Expo web).** The Settings row; the screen's
  deleted/kept/Rooms sections; the button waiting for a password; the
  confirmation; a wrong password refused; deletion landing on login with
  "Your account has been deleted."; the Room handed on; the admin screen
  finding and deleting an account; a non-admin kept out; and the
  guidelines section.
- **On the Galaxy A14,** view only: the screen reads correctly in dark
  mode, shows "Uchihas: goes to @realthenuja", and clears the navigation
  bar. Nothing was deleted.

Every row, file and moderation-log count matched before and after each
run. Push was paused for each run and confirmed back on.

---

## 2026-09-22 — Phase 9, slice 5: community guidelines and a published contact address

Apple 1.2 asks UGC apps for terms users accept, with no tolerance for
objectionable content or abusive users, and for published contact
information. Google Play's listing needs a contact email too.

**The contact address is `info.chasien@gmail.com`,** a dedicated inbox
the user created for the app, chosen over their personal address so that
address stays private. It's one constant, `SUPPORT_EMAIL` in
`constants/contact.ts`. It appears in:
- Settings → More info and support → Contact us, which opens a new email
  with the subject "Chasien support" (or shows the address if there's no
  mail app)
- the guidelines' Contact section
- the message a suspended account now sees at login

**The guidelines screen** (`app/guidelines.tsx`) states the zero-tolerance
line, what isn't allowed, how Rooms and moderators fit in, how to report
and block, and what happens to people who break the rules. It only
describes what the app actually does. It doesn't promise a response time,
and it doesn't say a whole Room can be taken down, because that isn't
built. The text is kept as data at the top of the file, so the download
page can reuse it.

**Reachable before an account exists.** AuthGate now has `PUBLIC_ROUTES`
(`/guidelines`), readable signed in or out. Signup links to it with a
separate "Read the community guidelines" link under the checkbox rather
than making words inside the checkbox label a link. The whole row is one
checkbox to a screen reader, and on web a tap on a nested link would tick
the box as well.

**Suspended accounts now learn they're suspended.** Login used to map
every error except "email not confirmed" to "Wrong email or password.", so
someone suspended through the Reports screen had no idea why they
couldn't sign in, or where to appeal. Supabase Auth returns the code
`user_banned`, confirmed on a probe account. Login now shows "This account
has been suspended. To appeal, email info.chasien@gmail.com." The probe
also showed that Supabase returns `user_banned` even with a *wrong*
password. So anyone can learn from the API that an email belongs to a
suspended account, whatever this screen shows. That's Supabase's
behaviour, and it's accepted here: it reveals the suspension, not the
account's content.

**Placement:** the two rows went at the top of Settings' existing "More
info and support" section, not into a new "Help & safety" section as first
planned, because two support sections side by side read as a duplicate.
The guidelines text uses `neutral[700]`, not the `[400]` used for short
captions elsewhere. `[400]` is about 2:1 contrast on white, too faint for
several screens of reading; `[700]` is about 9:1 in both themes.

**Verified:** 13 UI checks in the app (Expo web):
- the guidelines open from signup while signed out, and the link doesn't
  tick the checkbox
- a direct visit to `/guidelines` isn't bounced to login, signed in or out
- both email links open `mailto:info.chasien@gmail.com?subject=Chasien%20support`
  (captured, so no mail client opened)
- a suspended throwaway account sees the appeal message, while a wrong
  password still gets "Wrong email or password."
- Settings shows both rows, and back navigation returns where it should

Typecheck, lint and the React Compiler check pass (109 components, 0
skipped). On the Galaxy A14, in dark mode:
- the guidelines read clearly, and the last line clears the navigation
  bar when scrolled to the end
- the two new Settings rows are in place
- tapping the address opened Gmail's compose screen, addressed to
  info.chasien@gmail.com with the subject "Chasien support" (closed
  without sending)

---

## 2026-09-22 — Phase 9, slice 4: a content filter, and database messages reach the screen

Migration `20260922110000_content_filter.sql`, the new `lib/errors.ts`, a
signup pre-check, and `errorMessage()` in 28 screens and components.

**The filter (Apple 1.2: "a method for filtering objectionable material
from being posted").** Matching text is *refused*, not masked, and the list
is severe terms only: slurs and child-sexual-abuse terms. Both were chosen
with the user. Ordinary swearing stays allowed, because everyone is 16+ and
reports cover the rest.
- **Enforcement is a trigger on every column people type into,** so it
  holds whatever the write path: the app, `create_post` and
  `create_event_post`, or the room-membership Edge Function, which creates
  sub-groups with the service role. `update of <columns>` keeps removals,
  pins and counters from running it. An edit only checks the columns that
  changed, so re-saving a form with an old, now-refused field left as it
  was still works.
- **Matching:** text is normalized first. That covers case, accents,
  zero-width characters, look-alike Cyrillic/Greek letters, leetspeak,
  and letters split by spaces or dots. Then it's matched as whole words.
  Each term's regex keeps doubled letters doubled, which is what lets
  "nigger" match without matching "Niger".
- **Words that are also ordinary words are deliberately left off** (chink,
  fag, dyke, coon, kaffir, and others; the migration lists them), because
  refusing "a chink in the armour" or "kaffir lime" would be worse than
  leaving them to reports.
- **Not filtered:** report details, since a reporter may need to quote
  what they're reporting. Existing content isn't rescanned; none of the
  local data matches.
- **Signup:** Supabase Auth replaces a trigger's error with "Database error
  saving new user", so signup first calls `text_is_allowed()` on the handle
  and name. Anyone can call it, which means anyone can test words against
  the list. That's accepted, because lists like this are public anyway.
- **Found in testing:** `unaccent()` turns a soft hyphen into a real `-`,
  which then split the word, so invisible characters are now stripped
  *before* unaccent. Separately, the tool that wrote the migration had
  decoded its unicode escape sequences into the invisible characters
  themselves. Postgres read them the same way, but they were restored to
  escapes so the code is readable.

**The bigger bug: no database error message had ever reached a screen.**
supabase-js returns a failed query's error as a plain object parsed from
the response, not an `Error`. The `PostgrestError` class is only used with
`throwOnError()`. `lib/` rethrows that object, and every screen checked `e
instanceof Error ? e.message : fallback`, so all 85 places showed their
generic fallback for every database error. That includes the messages
Slices 1–3 wrote on purpose, and create-community's "name already taken"
branch, which could never have worked. The UI checks in those slices
tested outcomes, not wording, so nothing caught it until the filter's
message needed to show.

**The fix is `errorMessage(e, fallback)` in `lib/errors.ts`.** It shows a
message when we wrote it: a thrown `Error`, or a database error with
SQLSTATE `P0001`, which is what `raise exception` without a custom code
produces. Anything else keeps the screen's fallback, so permission, RLS
and constraint wording never reaches people. The filter therefore raises
with the default code, and create-community now checks `errorCode(e) ===
'23505'`. The convention is: SQL written for people raises without an
errcode.

**Verified:**
- **29 direct-API checks,** signed in as real users.
  - Every surface refuses with the filter's own code and message: post
    text, location, poll question and option, event title, location and
    link, comment, message, story caption, Room create and edit, bio,
    name, and a sub-group created through the Edge Function.
  - Clean text still goes through, a bad signup creates no account, and
    the list and helper functions aren't reachable.
  - 21 evasion spellings are caught and 36 innocent phrases pass.
- **15 UI checks in the app.**
  - Comment, chat, event, bio, Room and signup each show the real message.
  - The text stays in the box to edit, and the database is confirmed
    unchanged.
- **The migration file** was re-run from scratch in a rolled-back
  transaction, because two functions had been re-applied by hand while
  fixing the issues above.
- **Push was paused** for each run, and row counts matched before and
  after.

---

## 2026-09-22 — CI was failing at `npm ci` for two weeks

Every `mobile-ci` run from 2026-09-07 to 2026-09-22 failed at `npm ci`,
so lint, typecheck and the React Compiler check never ran on GitHub in
that time.

**Cause:** `@napi-rs/wasm-runtime` (a WebAssembly-only optional
dependency) has two peer dependencies, `@emnapi/core` and
`@emnapi/runtime`. The npm on this machine (11.6.2) leaves them out of
`package-lock.json`, but npm 10 and current npm 11 both require them, and
`npm ci` refuses the lock file ("Missing: @emnapi/core@1.11.3 from lock
file"). Reproduced exactly: npm 10 on Windows, and Node 24.21 / npm 11.19
on Linux (CI's setup), both fail on the old lock file. A Node 24 switch
alone didn't fix it, which is how the first theory (an npm 10 vs 11
difference) was ruled out.

**Why it kept coming back:** the fix on 2026-09-01 regenerated the lock
with npm 10, and the next `npm install` here with npm 11.6.2 stripped the
entries again. Tested: 11.6.2 removes them from a correct lock file.

**Fix:** the lock was regenerated with npm 11.19. It adds exactly those
two entries and changes 40 others' `peer` flags only, with no version
changes. It was verified with `npm ci` under npm 10, 11.6.2 and 11.19 (Linux). CI
now also runs Node 24, the same major as local development. It only
stays fixed if the npm used locally is current, because 11.6.2 will
strip the entries again on the next install.

---

## 2026-09-22 — Push notifications: high priority, and why none arrived

**Why none arrived:** the phone was offline. Wi-Fi was off and mobile
data had no connection, while the app itself kept working over the USB
cable (`adb reverse`), which needs no internet. Push always comes from
Google's servers, so everything up to the phone checked out:
- the notification row was written
- the webhook reached `notify-activity` (HTTP 200)
- Expo accepted the push, and its receipt was `ok`

Google held the pushes and delivered them as soon as Wi-Fi came back. So
when push seems broken while developing, check the phone's own network
first (`adb shell dumpsys connectivity`).

**The real bug: pushes were sent at normal priority.** Neither function
set `priority`, and Expo's default on Android is FCM "normal", which Doze
holds while the phone is locked and idle. Measured on the Galaxy A14 with
the phone forced into deep idle:
- a normal push was still undelivered after 60 seconds, and arrived only
  once the phone left idle
- a high one arrived within 5 seconds

Both functions now send `priority: 'high'`. Re-tested end to end through
both of them in deep idle, and both delivered within 5 seconds. FCM
expects high priority to be used only for visible notifications, which is
all these ever send.

**Found on the way: the functions trust any caller.** They take the
notification or message from the request body, and the only check is a
valid JWT, which the app's public anon key already is. With the anon key
and no sign-in, `notify-activity` went as far as looking up push tokens
for a user chosen in the request. So once the backend is hosted, anyone
could push made-up notifications to anyone, and through
`notify-new-message` send their own text to a whole chat. This doesn't
matter locally, since nobody else can reach this machine. It's on
Phase 10's security list, and must be fixed before Phase 11 hosts the
backend.

---

## 2026-09-22 — Phase 9, slice 3: reports reach an app admin, with evidence the server keeps

Migrations `20260921120000_report_enum_values.sql` and
`20260921120100_reports.sql`, a new `moderate` Edge Function,
`lib/reports.ts`, one shared `ReportSheet`, and an app-admin Reports screen
(`/admin/reports`). Report is offered on:
- posts (the post menu and post detail)
- comments
- chat messages (on long-press) and the DM header
- stories
- profiles
- Room Settings

**Who reviews: an app admin, not the Room's mods.** The Room's owner may
be the person reported, and Apple 1.2 asks the *developer* to act on
reports. `app_admins` is a new table clients can't read or write at all.
The only way to become an admin is SQL or Studio with the service role;
there is deliberately no path in the app. It uses the same two-function
pattern as blocks: `is_app_admin(user)` answers about anyone, so it isn't
callable over the API, while `current_user_is_app_admin()` only answers
about the caller.

**Push plus an in-app screen, not email (chosen with the user).** The
roadmap had sketched a webhook that emails an abuse inbox. Instead, each
report writes a `report_filed` notification to every app admin through the
existing pipeline (notifications → webhook → notify-activity → Expo
Push), and tapping it opens the Reports screen. That needs no new service
and no email provider. The notification has no actor, for two reasons: a
push never names the reporter, and Slice 1's block-suppression trigger
can't swallow a report because the admin had blocked the reporter
(tested). Its `data` goes into the push payload, so it carries ids and the
reason only, never the reported content.

**The evidence is the server's.** A BEFORE INSERT SECURITY DEFINER
trigger captures `content_snapshot` when a report is filed:
- the text or caption, and the storage paths of any media
- the responsible account and its handle (for a Room, its owner)
- the Room's id and name

Names are copied in rather than looked up at review time, because an
admin usually isn't a member (so can't read an invite-only Room's name)
and an author may delete their account before review. Clients still can't
supply a snapshot or a status (the 2026-09-16 column grants), and the
trigger forces `status = 'open'` as a second line of defence.

**You can only report what you can see.** Target validation still runs as
the reporter (SECURITY INVOKER). Another Room's post, or an invite-only
Room you're not in, "does not exist". The snapshot trigger actually fires
*before* validation, because Postgres runs triggers in name order. That is
safe only because the snapshot never raises an error about the target's
contents: when validation then refuses, the insert is aborted and the
snapshot is thrown away. The migration's comment claimed the opposite
order and was corrected while writing this entry; it now warns against
adding such an error.

**What a report is:**
- A fixed list of reasons (spam, harassment, hate, sexual, violence,
  self-harm, illegal, other), so the queue can be sorted.
- Optional details, up to 1000 characters.
- One *open* report per person per thing. Once it's been reviewed, they
  can report it again.
- Reporters can't delete their reports.
- The one seed report moved to `other`, with its text moved to `details`.

**Acting on a report:**
- **Remove** uses Slice 2's removal functions. `can_remove_content()`
  gains one clause, that an app admin may remove anything. `remove_message()`
  lets an app admin remove a DM message, the one exception to "a DM has no
  moderators". A removal is still logged against its Room, so that Room's
  mods see it too.
- **Suspend** goes through the new `moderate` Edge Function, because it
  needs Supabase Auth's admin API. The function records the suspension in
  `account_suspensions`, then bans the auth user, which stops sign-in and
  token refresh. The row is written first and the ban second, and the row
  is removed again if the ban fails. The other order could leave someone
  banned with no record an admin could see, and so no way to lift the ban
  from the app. Admins can't suspend themselves or each other.
- **Dismiss**, through `resolve_report()`. A report can't be reopened.
- **Unsuspend** is on the screen's Suspended tab, and is logged as
  `unban_user`.

Suspensions are a table only admins can read, not a column on `profiles`,
because every signed-in user can read profiles.

**Seeing reported media.** Storage policies only let a Room's members read
its media, and the admin usually isn't one. `moderate` signs the media for
10 minutes, but only paths from that report's own snapshot, never paths
from the request, so it can't be used to sign arbitrary files.

**A bug testing caught: the signed URL pointed inside Docker.** The
function's `SUPABASE_URL` is whatever address it reaches the gateway by,
and locally that's `http://kong:8000`, which no phone or browser can
resolve. It now returns only the path and token, and the app prefixes its
own Supabase URL. On the hosted project the two addresses would agree, so
this only ever broke locally, but the fix is correct in both.

**Verified:**
- **42 direct-API checks on the database:**
  - every way to forge a report: supplying a snapshot, a pre-dismissed
    status, an unknown reason, over-long details, a duplicate
  - reporting in another Room, an invite-only Room, or yourself, each
    refused for the right reason
  - who is notified, and what the notification carries
  - an admin who blocked the reporter still gets the report
  - who can read reports and suspensions; that nobody can make themselves
    an admin; resolving
  - an admin removing a post in a Room they're not in, and a DM message,
    while DMs stay author-only for everyone else
- **22 checks on `moderate`.** Suspension was only ever tried on a
  throwaway account, so a crash couldn't leave a real account locked out.
  The checks cover refusing no session, a non-admin, yourself and another
  admin; the ban really stopping sign-in and refresh; the report being
  marked actioned; logging; unsuspending; and a real uploaded image being
  signed, served from the app's own URL, and refused to non-admins.
- **34 UI checks in the app** (Expo web, a member and an admin): all six
  report surfaces, "Also block", the duplicate-report message, the
  non-admin guard, notification → Reports screen, remove, dismiss, the
  "media no longer stored" state, suspend and its confirmation, the
  Suspended tab and unsuspend, and the Resolved tab.
- **Screenshots were reviewed by eye.** The report sheet's Done button had
  shrunk to the size of its label, and every text check had passed
  straight over it. The React Compiler check caught a `?.` inside a `try`
  in ReportSheet.

**Cleanup.** Each UI run backed up the rows "Also block" deletes and
restored them afterwards. The push triggers were paused and confirmed back
on. The final count check found six `new_story` notifications left by two
small one-off test scripts; they were removed. None of their recipients
has a push token, so nothing reached a device. Counts match the baseline.

**Known limits:**
- An access token the suspended person already holds keeps working until
  it expires, up to an hour. The suspend confirmation says so.
- Suspending doesn't remove the person's other content. The admin removes
  what was reported, and anything else stays until removed item by item
  (or until account deletion, Slice 6).
- The hourly cleanup deletes an expired story's media, including media a
  report points to. The caption and handle survive in the snapshot.
  Keeping evidence copies would need its own bucket and retention rules.
- A Room report can be dismissed, or the Room's owner suspended. A whole
  Room can't be taken down yet.
- Locally, the seed report was filed before the snapshot trigger existed,
  so it shows "Author unknown". A fresh `db reset` captures it properly.
- No app admin exists yet. One is added with
  `insert into app_admins (user_id) values ('<uuid>')`, locally now and on
  the hosted project in Phase 11.

---

## 2026-09-21 — Phase 9, slice 2: moderation tools, one rank rule for every removal

Migrations `20260921110000_moderation_enum_values.sql` and
`20260921110100_moderation_tools.sql`, and `lib/moderation.ts`. The UI adds
Remove on posts, comments, chat messages and stories, Delete for authors on
their own comments and messages, Mute/Unmute in Room chats, and a
Moderation log in Room Settings.

**What was actually there before:** a Room's *owner* could remove other
people's posts, and that was all. Admins and mods couldn't remove
anything. And nobody, **not even authors**, could remove a comment or a
chat message: the UPDATE policies for it exist, but the 2026-09-16 column
lockdown granted them no columns, so they had quietly been dead since.
Chat mute existed in the room-membership Edge Function, rank check and
logging included, but nothing in the app could reach it.

**One rule, `can_remove_content()`:** an author can always remove their
own content; otherwise the actor must be an owner/admin/mod who
*strictly outranks* the author in that Room. That's the rule the Edge
Function already used for kicking and muting (`callerOutranksTarget`), so
a mod can't remove an admin's post any more than they could kick that
admin. `delete_post` was rewritten onto it, and `remove_comment`,
`remove_message` and `remove_story` are new. A DM has no moderators, so
there only the author can remove a message. `room_rank()` and
`can_remove_content()` aren't callable over the API, because they'd be a
way to read other people's roles.

**Stories are removed by expiring them now**, not deleted. RLS already
hides expired stories, and the hourly `cleanup-expired-stories` job
deletes the row *and its media*. A plain DELETE, which is what the
authors' existing policy did, would have left the file orphaned in
storage.

**A bug found on the way:** the old `delete_post` logged with
`if auth.uid() <> v_author_id`. When the author had been deleted, that
comparison is `null`, so the moderation log silently skipped exactly those
removals. It's `is distinct from` now, and a test covers it.

**Offering vs deciding.** Posts come with their author's role, so the menu
only offers Remove when the viewer outranks the author, and post detail
fetches the author's role to do the same. Comments, messages and stories
don't carry roles, so any mod is offered Remove on someone else's, and in
the rare outranked case the server refuses with its own message. The
server is the authority either way.

**Also:**
- `FeedPost.authorRole` was typed `'owner' | 'mod' | 'member'`, missing
  `'admin'` since admins were added.
- CommentsSheet's `onCommentAdded` became `onCommentCountChange(postId,
  delta)` so a removal can subtract.
- Long-press on a message is still an instant ❤️ unless the viewer has
  more to do with that message (their own, or one they moderate), in which
  case it opens a sheet whose first row is Like.
- A muted person's composer now says "A moderator has muted you in this
  chat". Before, their send failed with a raw row-level-security error.
- The story viewer pauses its auto-advance while a menu is open.

**Verified:**
- **41 direct-API checks** on a full role ladder in Grit Club (owner,
  admin, mod, member, plus an outsider). Every refusal's *reason* was
  printed and checked, not just the fact it failed. After Slice 1, a
  refusal for the wrong reason is exactly what a bare pass/fail hides.
  That's how a misleading message turned up: a DM refusal said "members
  below your role", but DMs have no roles. It now says you can only remove
  your own messages in a DM.
- **28 UI checks** in the app (Expo web, a mod's session and a member's
  session). They cover removing a post, and a mod *not* being offered
  Remove on the owner's post; removing a comment; removing a message;
  muting and unmuting, with the member's composer switching; removing a
  story; and the Moderation log reading back every action.
- The React Compiler check caught two skips introduced along the way, a
  hoisted `goHome()` reference and a `??` inside a `try`, both in
  story.tsx, and both fixed before commit.

**Push was paused for every test run.** Mara still holds three Android
push tokens from earlier device testing, so test inserts could have
pushed to the owner's phone. The triggers were switched back on after
every run and confirmed enabled.

**Cleanup:** roles and mute flags were restored and confirmed identical.
One more piece of residue turned up, from *yesterday's* verification: a
`role_change` log row from making Tobi a mod through the app, whose role
was then reverted directly in SQL. That row was removed. Older log rows,
from before this work, were left alone. Those same older rows showed "a
deleted user's post" because the old `delete_post` never recorded
`target_user_id`, so the log now says "a post" when it has no name.

**Known limit:** a removed chat message disappears for the remover, the
author and mods straight away, but other people already viewing that chat
keep seeing it until they reopen it. Realtime respects RLS, so once the
message is removed they don't receive its update at all. A broadcast on
the chat's channel (the one typing indicators use) would fix this; it's
left for a later pass. A mute has the same lag for the muted person's own
open chat.

---

## 2026-09-21 — Phase 9, slice 1: blocking, enforced by the server

The first of Phase 9's six slices (block → moderation tools → reports →
content filter → guidelines & contact → account deletion). Migration
`20260921100000_block_enforcement.sql`, `lib/blocks.ts`, and Block/Unblock
in the post menu, post detail, profiles, DMs, and a new Settings → Blocked
screen.

**Why it lives in RLS, not the client:** the anon key ships inside every
build, so a block that only hid things in the UI would protect nobody. The
blocked person could read the blocker's posts straight from the REST API.
The blocker not seeing the blocked person is a convenience; the blocked
person not seeing the blocker is the actual safety feature, and that side
runs on a client the blocked person controls.

**What it does:**
- Posts, comments, stories and likes are hidden both ways, in the SELECT
  policies themselves. Each policy keeps its old expression exactly and adds
  one `not is_blocked_with(author)` clause, with the Room membership check
  still first.
- The INSERT policies on comments and post_likes check the post through a
  subquery on `posts`. That subquery is itself subject to posts' RLS, so
  once a post is hidden, commenting on it or liking it fails too, with no
  extra rule. Verified, not assumed.
- DMs are cut off both ways (no new DM, no messages or reactions in an
  existing one), and friend requests are refused. These are triggers rather
  than edits to the messages and reactions policies, so their
  muted/banned/approved rules weren't touched.
- One BEFORE INSERT trigger on `notifications` drops anything between the
  two people. That covers every existing notification trigger at once, and
  because push fires from that insert, it stops push too.
- `block_user()` does it all atomically: the block, ending the friendship
  or pending request, removing tags between them, and clearing
  notifications they already have about each other. Direct inserts into
  `blocks` are revoked, which also closes one of Phase 10's
  client-written-timestamp items.

**Two helpers, on purpose.** `blocked_pair(a, b)` answers about any two
users, so if it were callable over the API anyone could probe whether two
*other* people had blocked each other. It isn't callable. RLS uses
`is_blocked_with(other)`, which only answers about the caller, and the
screens use `block_status()` the same way.

**Chosen with the user:** Room group-chat messages are *not* hidden by the
server. They collapse to "Message from someone you blocked" on the
blocker's device only, because hiding them server-side leaves gaps and
replies pointing at messages nobody can see. Profiles also stay readable,
since names appear everywhere a Room lists its members; the profile
*screen* shows "This account isn't available" or "You blocked @x" instead.

**Known limit:** because profiles stay readable, a blocked person can still
fetch the blocker's name, bio and `last_active_at` from the API. The screens
hide bio, friend count and "Active now" between blocked people. Hiding
presence at the data level would mean column-level rules on `profiles`.
That goes to Phase 10's security pass rather than being folded in here.

**Also:** a mod who blocks a member no longer sees that member's posts in
their own Room. Other mods still do, and Phase 9's report review works
above the Room level, so moderation isn't blinded by one mod's block.

**Verified:**
- **47 direct-API checks**, signed in as the real accounts (Mara blocks
  Tobi, Nadia is the bystander, `outsider_test` covers isolation). They
  cover both directions for posts, comments, stories and likes; refusals
  for comments, likes, DM messages, reactions, `start_dm` and friend
  requests; search; `block_status`; that `blocked_pair` can't be called;
  that the `blocks` table can't be written or seen by the blocked side;
  notification suppression, with the bystander still notified; unblock
  restoring everything; and a **re-run of the Room isolation checks**
  (outsider reads zero posts, comments, stories and likes; members still
  read their other Rooms normally).
- **One check passed for the wrong reason at first.** The friend-request
  refusal came back "permission denied for table friendships", which was
  the column grant rejecting the `status` field the test had inserted, not
  the block. It was re-run with only the granted columns, alongside a
  control request between two unblocked users that has to succeed, and was
  then refused by the block trigger itself.
- **21 UI checks in the real app** (Expo web, headless Chromium, Mara and
  Tobi in separate sessions): blocking from a post's menu, the group-chat
  collapse, both sides of a blocked DM, both sides of a blocked profile,
  the Blocked list and Unblock, and blocking and unblocking from a profile.
  The screenshots caught what the text checks couldn't: the profile's
  Unblock button had collapsed into a clipped oval (it borrowed a style
  sized by `flex: 1` inside another row), and "Active now" was still
  showing between blocked people. Both are fixed and re-checked.
- The **A14 wasn't used for this slice**, because it's signed in to the
  owner's own account and signing them out to test would have disturbed
  real use. The repo's conventions accept Expo web for UI verification, and
  the new sheet is the same component shape as `PostOptionsMenu`, which is
  proven on Android.

**A mistake worth recording:** the first API run called `block_user()` on
two accounts with real history, and it deleted 15 genuine Mara↔Tobi
notifications from earlier device testing. That's correct behaviour for a
block, but it hit real data, and `seed.sql` creates no notifications, so
they couldn't be restored. The UI run after it backed up every table a
block touches, took the backups before starting, and restored surgically:
only the rows the test created were removed and only backed-up rows the
test deleted were re-inserted, because the app was in use on the phone at
the same time. Counts ended exactly where they started. Every later slice
does the same.

---

## 2026-09-21 — The road to release: an APK Beta Phase, and Phases 9-12 re-audited

**Decision:** the release goal is now **a downloadable Android APK first,
then Google Play, then the App Store**. A new **APK Beta Phase** sits
between Phase 11 (hosted backend) and Phase 12 (store submission). It's
inserted by name rather than renumbered, the way Bones was (2026-09-02),
so no existing "Phase 9-13" reference changes meaning.

**Why an APK before the stores:** it costs nothing. EAS's free tier (or a
local Gradle build), GitHub Releases for hosting and GitHub Pages for the
download page are all free. It gets the app onto real phones without
waiting on review. And its testers go straight into the Google Play
closed test that new personal developer accounts have to run before
production access, which is the longest lead time in Phase 12. The Play
Store costs $25 once; Apple costs $99 a year and is needed even to put a
test build on a real iPhone.

**Why it has to come after Phase 11:** the dev client installed on the
A14 contains no app code; it loads everything from Metro on this laptop.
And every build so far bakes in `http://localhost:54321`, which on anyone
else's phone points at their own phone. A shareable build needs the
hosted backend.

**Why the public link also waits for Phase 9 and Phase 10's security
pass:** the anon key ships inside the APK, so anyone can call the API
directly. RLS is the whole boundary, and a public link means strangers.
The phase is split so that a *private* build for known testers can ship
as soon as Phase 11 is done, if that's wanted sooner.

**What the re-audit changed:**
- *Phase 9 had real gaps against Apple 1.2.* It had report, block,
  abuse contact and account deletion. It was missing a filter on
  objectionable content before it's posted (one of the four things 1.2
  lists), terms that users agree to, a platform-level way to act on
  reports (removal from one Room isn't enough when the Room owner is the
  one reported), and Google's requirement that account deletion also be
  requestable from the web. Reports and blocks now also cover chat
  messages, stories and whole Rooms. The phase now opens with what's
  already built: the three tables and their policies, owner post
  deletion, member removal, and sub-group mute and ban.
- *Password reset moved from Phase 12 to Phase 11.* Phase 12 had bundled
  it with OAuth, "unblocked by the Apple Developer Program". But the
  2026-08-13 entry cut it because it needs a deep-link screen, not
  because of Apple. It depends on real email, which is Phase 11, and
  without it a beta user who forgets their password is locked out.
- *Phase 11 gained what a real deployment needs:* deploying the Edge
  Functions and their secrets, checking the webhooks and `pg_cron` job,
  pointing Auth's redirect URLs away from `localhost`, and planning for
  the free tier pausing an inactive project. It also gained an explicit
  "never seed production" warning, since every seed account uses
  `password123`. The SendGrid suggestion was replaced, because its free
  plan may no longer exist.
- *The privacy policy moved ahead of the first public download.* The
  app collects emails, photos, voice notes and push tokens before any
  store is involved.
- *Phase 12 gained the store gates it was missing:* the Play closed test,
  content rating, Apple's review demo account, and an AAB build. OAuth is
  now marked optional: Sign in with Apple is only required when another
  third-party login exists, and email and password need none.

**Found while auditing, not yet fixed:** `android/app/build.gradle`
signs release builds with the **debug keystore**. That's harmless for dev
builds, but whichever key signs the first public APK has to sign every
update after it. So the APK Beta Phase starts by picking one key for
good, and deciding how it relates to Play App Signing.

**Store-policy details** (the tester count and duration, SendGrid, and
Google's developer verification for sideloaded apps) were written from
knowledge that may be out of date, and are marked "check" where they
appear. `store-compliance.md` gained items 7-12 and a section on
sideloading.

---

## 2026-09-20 — The last five: hook suppressions, and 0 skipped components

Second half of batch 2, and the end of this work: **102 components, 0
skips**, `BASELINE` in the CI check now empty. These five were split out
because, unlike the rest, they change behaviour rather than structure.

**The media-signing effect, three times over** (`chats/index.tsx`,
`chats/[chatId].tsx`, `UserPreviewCard.tsx`). Each reads `mediaUrls` to
filter out already-signed paths while deliberately omitting it from its
deps, under an `exhaustive-deps` suppression — and any react-hooks
suppression makes the compiler skip the whole component.

The obvious fix is wrong. Adding `mediaUrls` to the deps *looks* safe,
since the effect early-returns once nothing is unsigned — but
`signBucketUrls` documents that paths which fail to sign are **absent**
from the returned map rather than throwing. One broken path would leave
itself unsigned forever, re-triggering the effect on every pass: an
infinite render loop, and a worse bug than the one being fixed. Instead
each now tracks already-requested paths in a ref. Reading a ref inside an
effect is fine — only during render it isn't — so the dep list is honest
(`[messages]` / `[items]` / `[posts]`) with nothing suppressed.

**The story viewer** needed two changes. Its `progressAnim` was
`useRef(new Animated.Value(0)).current`, read during render for the
progress bar's `scaleX` — Skeleton's problem from batch 1, same fix
(`useState(() => …)`), and it removes a second suppression on the JSX too.
Its auto-advance effect depended on `[currentStoryId]` alone because
`next` takes a new identity every time the story index moves, so depending
on it would restart the very timer that had just advanced the story. `next`
is now read through a ref, and the real dependencies — the displayed
story's id and kind — are listed properly.

**`ZoomSlider` was the one that didn't have a tidy fix.** Its
`PanResponder.create()` handle has to exist during render for the
`panHandlers` spread. Held in a ref, reading `.current` is a render-time
ref read; moved into `useState`'s initializer, the compiler still refuses
it ("Passing a ref to a function may read its value during render") —
correctly, in the sense that `useState`'s initializer *does* run during
render, even though the refs it captures are only touched at gesture time.
Rather than contrive something to satisfy the check, the component now
uses the View's own `onStartShouldSetResponder`/`onResponderGrant`/
`onResponderMove` props, which need no handle built during render and
where ref access is plainly allowed. `PanResponder` is gone from the file,
along with the ref that mirrored `value` and its effect — `value` is read
directly at grant time now, so it can't go stale.

**One more `try` surfaced** in story.tsx once its suppression was gone, and
got the same treatment as the rest of batch 2.

**The CI check earned itself immediately**: after the three signing fixes
it failed, reporting that those files compile now and must leave
`BASELINE`. That's the reverse direction of the ratchet working on its
first real use, not a hypothetical.

**Verified on the A14**, all against the live local stack, and the story
and chat-image cases needed real media created first since the seed data
had neither:
- shared a photo story (which also exercised create-story's rewrite from
  the previous entry), then opened the viewer: the progress bar was part
  filled at ~2.5s of its 5s duration, and it auto-advanced and returned
  home at the end — the `nextRef` behaviour preserved exactly;
- sent a chat photo: it rendered in the thread *and* as the inbox
  thumbnail, which is the signing effect in both rewritten files;
- dragged the zoom slider: 1.0x → 1.8x, so grab, drag and value tracking
  all survive the PanResponder removal.

All of it removed afterwards, storage objects included — those need the
Storage API, since direct `DELETE` on `storage.objects` is blocked by a
trigger. Back to the seed baseline (31 posts, 4 messages, 0 stories, 81
notifications, 23 memberships).

**Not directly exercised:** `UserPreviewCard`'s signing effect, which
would need a profile whose recent posts have media. It's the same shape as
the two that were verified, and the component itself renders.

---

## 2026-09-20 — The rest of the app compiles, and CI now enforces it

Batch 2 of the React Compiler work, split in two. This entry is the first
half: every remaining `try`-shaped skip, plus the CI check. The hook
suppressions and the one ref-during-render are deliberately held back to
their own commit, since those change behaviour rather than just structure.

**Where it started:** 18 files still had at least one skipped component,
83 compiled. Now 97 compile and 5 files remain, all of them in the second
half's scope.

**The fixes were mostly one transform.** Batch 1 found the rules
piecemeal; applied together they collapse into a single rewrite that
handles `finally`, conditionals inside a `try`, `throw` inside a `try`,
and `try` without a `catch` all at once — move the body into a nested
`async` function and attach `.catch()`/`.finally()` to the returned
promise. Where a `try` body had no conditionals and its `catch` already
handled everything, the smaller edit (drop the `finally`, put the cleanup
after the `try/catch`) was used instead.

**Three things the mechanical version of that would have broken:**

1. *Early `return`s inside a `try` with a `finally`.* `notifications.tsx`'s
   request-response handler and `u/[userId]/edit.tsx`'s loader both return
   early on missing data, and the `finally` still cleared their busy state.
   Moving the cleanup after the `try/catch` would have left those rows
   spinning forever. Promise `.finally()` keeps the original semantics,
   because an early return still resolves.
2. *`create-post.tsx`'s rollbacks.* Its submit had two inner `try/catch`
   blocks whose `catch` deletes already-uploaded media and re-`throw`s, so
   a failed post doesn't strand objects in storage. `throw` inside a `try`
   is one of the things the compiler refuses, so those became
   `.catch(async (e) => { ...cleanup...; throw e; })` — a throw from inside
   a nested function, which is allowed, and still rejects onward.
3. *`?.`/`??` inside a `try`.* Hoisted to a `const` above it, as batch 1
   did in CommentsSheet.

**Plain `if` statements inside a `try` are fine** — only *value* blocks
(`?:`, `&&`, `??`, `?.`) are rejected. Confirmed by a handler that has an
`if` inside its `try` and was never reported.

**One skip wasn't a `try` at all.** With settings.tsx's four `finally`s
gone, it still failed: `[PruneHoistedContexts] Rewrite hoisted function
references`, pointing at `handleLeave`. It's a `function` declaration used
by JSX in the non-moderator early return above it — a hoisted reference
the compiler won't rewrite. Moved up beside `handleToggleMute`, which was
already declared above that early return for the same reason. Pre-existing,
and only visible once the errors in front of it were gone; the compiler
reports one per component, so this work is necessarily iterative.

**CI check (`npm run check:compiler`,
`mobile/scripts/check-react-compiler.js`).** Runs the compiler over `src`
and fails on a skipped component. This is the part that makes the rest
stick — lint and typecheck both pass on a skipped component, which is how
26 files drifted unnoticed. It carries a `BASELINE` of the 5 files still
skipped, and is a ratchet in both directions: a file that skips and isn't
listed fails, and a listed file that *stopped* skipping also fails, so the
list can't rot. Both failure paths were exercised by hand before commit,
not assumed.

**Verified on the A14** against the live local stack, since a green
typecheck proves nothing here by construction:
- Discover: requested to join a request-to-join Room — button went
  Request → Requested, spinner cleared, and the `pending` row landed via
  the Edge Function;
- create-post: posted a poll — composer, media grid and zoom slider all
  mounted, post landed, feed showed it "just now";
- Room settings: rendered both moderator and member sections, made a
  member a Mod (role changed in UI and DB, no stuck spinner), Leave Room
  row present — i.e. the moved `handleLeave` is wired in both branches;
- profile and chat thread: loaded, and a sent message persisted with a
  null `reply_to_id`, confirming the hoisted `replyToId`.

All test data removed afterwards — including four notifications the test
poll and join request fanned out, since deleting a post does *not* cascade
its notifications. Counts back to the seed baseline (31 posts, 4 messages,
81 notifications).

**Not exercised:** create-community, create-story, the sub-group creator,
verify-email, post detail and profile edit. Each got the same transform
already exercised on the four screens above, and all pass the compiler
check; they're worth a pass the next time they're touched for real.

---

## 2026-09-17 — React Compiler actually compiles the feed (batch 1 of 2)

**Problem:** `reactCompiler: true` is on and much of the code assumes its
memoization, but running `babel-plugin-react-compiler` over `src` with a
logger showed it skipping every component in 26 of 85 files. Nothing
reports this: Metro still logs "React Compiler enabled", and lint and
typecheck pass. On the feed, that meant every state change re-rendered
every mounted post card. Profiled on the A14 (dev bundle): one like
re-rendered 10 cards (5 visible, twice each), 295 ms of card renders, with
a 323 ms feed-list commit.

**What the compiler can't handle (1.0.0), and the rewrites used:**
- *`try … finally`, or `try` without `catch`.* Where the `catch` handles
  every error, the cleanup moves after the try/catch. Otherwise it becomes
  `promise.finally(...)`.
- *Conditionals inside a `try` block* (`?:`, `&&` in an `if`, `??`, `?.`).
  These are fine inside `catch`, nested functions, and promise `.then`/
  `.catch`. Either the value is computed before the `try`, or the body
  moves into a nested async function. Found only once the `finally` was
  gone, because the compiler reports the first problem per component.
- *Any `eslint-disable` of a react-hooks rule* skips the whole component.
- *Reanimated `sharedValue.value = …`* counts as mutating a hook value; use
  `.set()` and `.get()`.
- *Reading `useRef(...).current` during render* (for an `Animated.Value`);
  use `useState(() => new Animated.Value(0))`.

**Two more fixes before a like re-rendered one card:**
1. FlatList wraps `renderItem` in a new function on every render unless
   `strictMode` is set. The prop is real (documented in FlatList.js) but
   missing from RN's TypeScript types, so it's declared in
   `src/types/react-native.d.ts`.
2. The compiler memoizes an inline `renderItem={…}` together with the whole
   `<FlatList>` element, which depends on `posts`, so it still got a new
   identity per like. It's now a separate `renderPost` variable; its
   handlers are memoized on `userId` alone.

**Changed (8 files):** feed screen, PostCard, PostMediaCarousel, PollCard,
CommentsSheet, clips viewer, Skeleton, PostFab. All compile now, 18 files
still have skips, and behaviour is unchanged.

**Measured on the A14:**

| One like (dev bundle, React Profiler) | Before | After |
|---|---|---|
| Post cards re-rendered | 10 | 1 |
| Card render time | 295 ms | 46 ms |
| Feed list commit | 323 ms | 64 ms |

Plain scrolling is unchanged (production bundle, 20-fling script: 12.9% /
12.6% janky before, 13.2% / 12.6% after, median 26 ms). Scrolling alone
doesn't re-render the feed; the win is on state changes (likes, votes,
load more, refresh, realtime updates).

**Verified on the device**, with 12 temporary posts and two temporary
Rooms, all deleted afterwards (notification count back to 81):
- skeleton while loading, load more past page 20, pull to refresh;
- like/unlike, poll vote and vote back (restored exactly);
- pin, unpin, comment (the card's count updates), hide, delete with its
  confirmation;
- the post button opens New Post;
- clips viewer loading and its "clip isn't available" error;
- joining a public Room, accepting an invite.

Not exercised: the clips viewer's `loadOlder`. Its query counts only posts
with a video, so it needs more than 20 clips in a Room; its rewrite is the
same as the feed's load-more, which was exercised.

**Next (batch 2):** the other 18 files (create/post composer, chat,
settings, profile, notifications, search, Explore, verify-email, story
viewer, MediaGridPicker, UserPreviewCard), then a CI check that runs the
compiler and fails on any skipped component. The lint rules only catch part
of this (`react-hooks/todo` flags the try/finally cases, not the
suppression or mutation skips).

---

## 2026-09-17 — Images cache by storage path, not by signed URL

**Problem:** the 2026-09-15 image pass set `cachePolicy="memory-disk"` on
every remote image, but the cache almost never hit. expo-image caches by
URL, and every signed URL carries a fresh token, so each feed load, refresh
and page gave the same photo a new URL. Measured from Kong's access log:
11 photos downloaded 155 times over a day, and one scroll through the Grit
Club feed downloaded its 9 photos 21 times, every visit.

**Decision:** `cachedImageSource(uri)` in `lib/mediaUtils.ts` returns an
expo-image source with `cacheKey` set to the bucket and path parsed out of
the signed URL (`/storage/v1/object/sign/<bucket>/<path>`). Every
`<Image>` that can show a signed URL uses it: feed carousel, avatars,
chat bubbles, inbox thumbnails, story viewer, profile, Explore, Room
settings, profile edit, and the user preview card. Local picker and camera
files pass through unchanged.

**Why it's safe:**
- *Same bytes:* every upload path in the app (posts, stories, chat, profile,
  Room media) ends in a fresh `randomId()`, so a path never points at
  different bytes. A replaced avatar gets a new path, not new contents.
- *Access:* signing still gates it. The app can't show an image without
  first getting a signed URL, which needs membership. The only change is
  what's reused on the device after that.
- *Storage move:* the helper sits next to `signBucketUrls`, because it
  depends on Supabase Storage's URL shape. The R2 migration changes both.

**Verified on the A14** (Kong log, fresh app launch, same scroll through
the feed each time): 21 photo downloads per visit before. After: 9 on the
first visit (the old cache entries were keyed by URL), then 0 and 0. The
feed still signs 5 times per visit, and photos, Explore banners and icons
render from cache. Typecheck and lint are clean, and the React Compiler
compiles the same 71 functions as before.

**Not covered:** clips. Video requests stayed at 35 per visit; expo-video
has its own cache (`useCaching`), which belongs with moving feed clips to
poster images. Right-sized image variants remain the open third of the
09-15 checklist item.

---

## 2026-09-17 — Tab bar: no live blur on Android

**Problem:** scrolling felt laggy, feed scrolling especially. A performance
investigation on the Galaxy A14 measured frame times with
`dumpsys gfxinfo` over a fixed script of 20 flings on the Grit Club feed,
turning suspects off one at a time. It ran on a production JS bundle
(`expo start --no-dev --minify`) as well as the dev bundle: the jank was the
same in both, so it's real, not dev-mode overhead.

**Cause:** the floating tab bar's frosted glass on Android was Dimezis
BlurView (`blurMethod="dimezisBlurViewSdk31Plus"`) with each screen's
content wrapped in a `BlurTargetView` as its blur target. That captures and
re-blurs the content behind the bar on every frame it moves, which is
every frame of a scroll. It was the largest single cost found; the
`BlurTargetView` wrapper on its own cost nothing measurable.

**Decision:** on Android the bar is a plain view with the theme's surface
colour at 97% plus the existing highlight gradient, and no blur. At 94%,
unblurred text scrolling underneath visibly competed with the icons. iOS
keeps its system blur, which is native and cheap. The `BlurTargetView`
wrappers and the `blurTarget` prop on eight screens are gone, since nothing
uses them on either platform now.

**Measured (production JS bundle, same script):**

| | Janky frames | Median | 90th pct | 99th pct |
|---|---|---|---|---|
| Live blur (before) | 16.6% | 34 ms | 69 ms | 400 ms |
| Static glass (after, two runs) | 12.2% / 12.6% | 26 ms | 46 / 48 ms | 400 / 250 ms |

Checked visually in light and dark mode over photos and over list text.

**Still open from the same investigation, in expected order of impact:**
video players mounted in feed clip cards (the remaining 99th-percentile
spikes, plus a "shared object that was already released" error during fast
scrolls); images never cache-hit because signed URLs change on every load
(11 photos downloaded 155 times); the React Compiler silently skipping
29 of 61 files (`try…finally`, `eslint-disable` of react-hooks rules,
Reanimated `.value` writes), so any feed state change re-renders every post
card (~100 ms per like in the production bundle); and a nested horizontal
FlatList per post card even for one photo. Note that the dev client's native
side is a debug build, so absolute frame times are pessimistic; the simplest
list in the app measures ~21 ms median on this phone. Compare relatively.

**Revisit if:** a cheaper blur becomes available on Android, e.g. a static
blurred snapshot, or blur only while not scrolling.

---

## 2026-09-17 — Comments/Likes sheets: no delayed dark "shadow" when closing

**Problem (device report):** after swiping a sheet closed, a dark shadow
followed it down the screen, a beat late.

**Two causes, both measured on the A14:**
1. *The delay.* The open sheet's post id lived in the feed screen's state
   (`commentsPostId`/`likesPostId`), so closing re-rendered the whole feed
   before the sheet could go away. Timed: release → `onClose` 2 ms, then
   540–925 ms for the feed's render and commit (React Profiler: the post list
   alone 266 ms on close, 329 ms on open, for no visible change). Opening
   waited the same way.
2. *The shadow.* The sheet relied on `<Modal animationType="slide">`, which
   animates the Modal's whole window. The dim backdrop fills that window, so
   once the Modal finally dismissed, the backdrop slid down the screen behind
   a sheet that had already been dragged away. A frame-by-frame screen
   recording showed exactly that band.

**Fix:**
- `BottomSheet` animates itself (`animationType="none"`): the sheet slides
  up on open and off on close on the UI thread, the backdrop's opacity
  follows the sheet's position (so it also lightens while dragging), and
  `onClose` fires only after the sheet is off screen. Backdrop tap and the
  back button use the same animated close.
- `CommentsSheet` and `LikesSheet` own which post is showing and expose
  `open(postId)` through a ref (the `forwardRef` + `useImperativeHandle`
  pattern `MediaGridPicker` already uses). The feed and the clips viewer
  call the handle, so opening and closing re-render only the sheet.

**Verified on the A14:** a new frame-by-frame recording shows the backdrop
fading with the drag and the sheet gone about 100 ms after release, with no
band. The profiler shows the post list not re-rendering on open or close
(one unrelated 3 ms update, down from 266–329 ms). Every earlier sheet check
still passes: list scroll vs drag, closing from the list top and from the
handle, spring-back, backdrop tap, back button, emoji/Reply taps, both
sheets at 68.0% height, and the Comments sheet inside the clips viewer.

---

## 2026-09-17 — Comments/Likes sheets: swipe down closes on the first try, drag on the UI thread

**Problems (device report):** swiping down didn't close the sheets, the drag
felt laggy, and Likes was taller than Comments.

**Why swipe-down did nothing:** the drag was a PanResponder on the handle
that only asked for the touch once the finger moved
(`onMoveShouldSetPanResponder`). React Native offers a touch when the finger
lands, starting from the deepest view and working up the *component* tree,
and a view above the sheet claimed it first. From then on, move events only
ask that view's ancestors, so the handle never got the drag. Logged on the
A14: the handle received every touch event, but its move handler was never
called. Swiping down on the list was never wired to close the sheet at all.

**Fix — `BottomSheet` rebuilt on react-native-gesture-handler + Reanimated:**
- The sheet's position is a shared value moved on the UI thread, so it
  follows the finger instead of trailing the JS thread.
- Handle/title: any downward drag moves the sheet.
- List: a downward drag moves the sheet only while the list is at its top
  (manual activation, decided within 4 points — before Android's scroll view
  starts dragging). Otherwise the gesture fails and the list scrolls; taps on
  buttons and inputs inside are unaffected. Lists report their offset through
  `BottomSheetFlatList`.
- Close past 110 points or on a flick; otherwise spring back.
- An RN `<Modal>` is its own window on Android, so the sheet has its own
  `GestureHandlerRootView` — the reason the old comment gave for avoiding
  RNGH, which turned out to be a one-line wrapper.
- Both sheets now use 68% of the screen (the default), so the post stays
  visible above.

**Verified on the A14** with 25 temporary comments (deleted afterwards):
swiping up scrolls the list without moving the sheet; swiping down while
scrolled scrolls back without closing; one swipe down at the top closes; one
swipe down on the handle closes; a short slow drag springs back to exactly
its position; emoji and Reply taps still work; Likes opens at the same height
and closes with one swipe on its list.

---

## 2026-09-17 — Clip taps that did nothing, and a clips viewer that ran out of memory

Both found on the Galaxy A14; neither showed up in typecheck, lint or a
synthetic `adb input tap`.

**Tapping a clip in the feed did nothing.** Since the feed turned native
controls off on clips, Android's `VideoView` (expo-video) takes any touch
that lands on it and re-sends it to JS in its *own* coordinates instead of
the screen's (logged: `pageX/pageY` equal to `locationX/locationY`). A real
finger always moves a pixel or two, so the carousel's Pressable saw the touch
leave its on-screen rect and cancelled the press. A synthetic tap has no
movement, which is why it worked. **Fix:** the clip's video container is
`pointerEvents="none"` when controls are off, so touches reach the Pressable
through React Native's normal path (`PostMediaCarousel`). The full-screen
viewer never had this: its tap layer sits above the video.

**The clips viewer crashed with `OutOfMemoryError`** within ~7 s: Java heap
went ~60 MB → the A14's 256 MB limit, even when paused, and Kong's log showed
both clips re-downloaded about once a second. Cause: `loop = true` with
expo-video's Android defaults (20 s forward buffer, byte cap sized for long
videos). Looping makes the next repeats part of the forward buffer, so a
~5 s clip queued several copies of itself, each a fresh download held in
memory. Confirmed by turning looping off (heap flat, one download each).
**Fix:** one shared `VIDEO_BUFFER_OPTIONS` (`lib/mediaUtils.ts`: 5 s ahead,
16 MB cap) on every player — clips viewer, feed carousel, clip editor, story
composer preview. Re-verified: 60 s+ in the viewer, heap flat at ~84 MB,
swiping between clips stable, no crash.

**Still open (cost, not a crash):** each repeat of a looping clip is still
downloaded again from storage (~12 MB per loop for the test clip), which
eats free-tier egress. Candidates: expo-video's `useCaching` (disk LRU, so
repeats read from disk) or looping via `playToEnd` + seek with caching.

---

## 2026-09-17 — Clips fill their feed card, framed by the author; the Clip tab gets the New Post screen

**Problem (device report):** clips looked small in the feed, with bars on
both sides. The feed draws media at full card width, capped at 60% of the
screen height; a portrait phone video (9:16) is far taller than that cap, so
`contain` shrank it to fit.

**Decision:** a clip now fills its card, cropped to one of the three post
shapes (square / portrait 3:4 / landscape), and the author picks the shape
and drags/pinches what shows — the same photo editor, in clip mode. Tapping
the clip still opens the full-screen viewer, which plays the whole, uncropped
video. The Clip tab's review is now the same New Post screen as the Post tab
(a shared `ReviewDetails`: caption, Tag people, Add location; back arrow,
Share pinned at the bottom, no tab switcher).

**Why framing is stored, not rendered:** a photo's edit is baked into the
uploaded JPEG, but the phone has no way to re-encode video (and adding a
native video-processing library would be a large dependency for this). So a
clip uploads as-is and its framing is metadata on `post_media`
(`20260917100000_clip_framing.sql`: `crop_shape`, `crop_zoom`,
`crop_focus_x/_y`, all-or-none, range-checked), applied at display time by
one function, `framedVideoLayout()`, used by the composer preview, the feed
and the post screen. Rotate/flip are left out: phone video is already
upright and nothing could apply them to the file.

**Why `video_aspect` is stored too:** expo-video reports a track's raw
encoded size and ignores the rotation flag, and phones commonly record
portrait as a rotated landscape stream — so after upload nothing on the
client can tell a portrait clip from a landscape one. The composer knows:
expo-media-library's gallery size is rotation-corrected, and a recording from
the in-app camera is portrait because the app is locked to portrait (its long
side is taken as the height). A clip with no stored aspect (everything posted
before this) falls back to a centre crop with `cover` — no bars either way.

**Security:** `post_media` still had `grants.sql`'s table-wide INSERT/UPDATE
(it was on the Phase 10 list). Adding columns closed it: INSERT on exactly
what `create_post()` writes, no UPDATE (there's no UPDATE policy and nothing
edits media rows). `create_post()` gains `p_media_framing jsonb` (an array
aligned with `p_media_paths`), dropped and recreated so there's still exactly
one signature. A bad value fails the whole post.

**Verified against the local stack:** framing and aspect round-trip through
the feed's embed; refused values (unknown shape, zoom outside 1–4, focus
outside 0–1, partial framing, aspect outside 0.2–5, non-numbers) leave no
post behind; older callers without the new parameter still work; a
non-author member reads the framing while a non-member and anon get zero
rows; no UPDATE and no non-granted columns on `post_media`. The layout math
was property-checked: the video always covers the card without distortion,
and an exact-ratio card shows exactly the editor's crop.

**Revisit if:** a video-processing library becomes worth its size (then bake
the crop into the file like photos, and drop display-time framing), or clips
need poster thumbnails.

---

## 2026-09-16 — Feed posts stop opening a page; comments and likes as sheets; a full-screen clips viewer

**Decision** (Instagram's model, from screenshots):
- Tapping a feed post no longer opens the post screen. The comment icon opens
  a **Comments sheet**; the like *count* (not the heart) opens a **Likes
  sheet**; tapping a **clip** opens a **full-screen clips viewer**.
- The post screen stays, but only as the landing for notifications and
  profile thumbnails. **Pin/Unpin moved into the post's ⋯ menu** — it had
  lived only on the post screen, so moderators would otherwise have lost it
  from the feed entirely.

**Comments sheet:** newest top-level comments first, replies (one level, as
before) under their parent oldest-first; Reply; an emoji bar that adds to
the draft; a "Join the conversation…" composer that stays above the keyboard.
Deliberately not drawn as dead controls: hearts on comments (needs a
`comment_likes` table), photo/GIF comments (storage + RLS, and a GIPHY/Tenor
key), translation (paid API) — candidates for later.

**Likes sheet:** search + likers most-recent-first. Instagram's Follow
becomes the app's friend action per person — Add friend / Requested (tap
cancels) / Accept / Friends (no action, so a list tap can't unfriend) —
optimistic with rollback, statuses loaded in one query
(`fetchFriendshipStatuses`). No backend change: members can already read a
post's likes.

**Shared sheet shell (`BottomSheet`):** rounded, grab handle, title, close
by backdrop tap, back button, or dragging the header down. The drag is a
PanResponder on the header only — RNGH gestures inside an RN `<Modal>` on
Android would need their own root view per modal, and the list needs its own
vertical scrolling. The drag value lives in state, not a ref, because the
React Compiler lint rejects reading `ref.current` during render.

**Clips:** a clip is a post whose only media is one video (what the Clip tab
creates); a video inside a photo carousel stays inline. In the feed a clip
shows no native controls (they swallow taps) plus a play badge. The viewer
(`c/[communityId]/clips`) pages vertically one clip per screen, starting on
the tapped clip with the Room's newer clips above and older below, loading
more older ones at the end; autoplay + loop for the visible clip, tap to
pause, overlay with author, caption, location, like and comments (the same
sheet). Only the visible clip and its neighbours get a video player — the
rest are black placeholders — for memory on the Galaxy A14.
- Query: `fetchRoomClips()` reuses the feed's keyset paging (now a shared
  `fetchPostsPage`, which also runs `fetchRoomFeed`), adding a second,
  aliased `clip_media:post_media!inner(url)` embed filtered to `.mp4`. That
  narrows the page to posts with a video while POST_SELECT's own
  `post_media` keeps every item, which is how `isClipPost` tells a clip from
  a carousel. `nextCursor` is the last *row* read, not the last clip, so
  paging never stalls on a page with no clips. No backend change.
- Later, when worth it: view counts, poster thumbnails (clips show black
  until the first frame), preloading, compression.

**Verification:** lint + typecheck pass. Through the app's own supabase-js
client (10/10): the double-embed query is accepted, returns only video posts
with full media lists, `isClipPost` keeps single videos and drops a
carousel, paging works both directions, likers come back with profiles, the
friendship-statuses query runs, and an outsider gets zero clips and zero
likers. Regressions after the paging refactor: feed paging 3/3, full feed
query, backend smoke 30/30. Not yet checked on the A14: sheet feel and
dragging, keyboard, clip tap in the feed, scroll/autoplay/memory in the
viewer.


## 2026-09-16 — Room feed pages by cursor, not offset

**Context:** Flagged while fixing the duplicate-photo warning: the Room feed
loaded 20 posts at a time with `range(page × 20, …)`, ordered by `created_at`
alone.

**Reproduced on the local stack** (25 seeded posts in `testing`, through the
public API with the app's query):
- A post arriving between page 1 and page 2 pushed page 1's last post onto
  page 2 — **the same post twice**, React's duplicate-key warning.
- A post removed from page 1 before page 2 (hide, delete) pulled a row back —
  **one post never shown at all**. Worse than the duplicate, since it's
  silent; not previously known.
- Two posts with the same `created_at` at a page boundary have no defined
  order under offset paging, so they can also repeat or vanish.

**Fix:** keyset pagination. `fetchRoomFeed(roomId, userId, after?)` orders by
`(created_at, id)` and continues strictly after the last post already in the
list (`created_at < x or (created_at = x and id < y)`); the feed screen passes
its current last post as the cursor, so rows removed from the list since
don't matter. `id` is the tiebreaker. The cursor keeps `created_at` as the
exact string the API returned — converting through `Date` would drop the
microseconds and break the equality branch. Values are double-quoted in the
`.or()` filter because a timestamp's `:`/`+` are PostgREST syntax otherwise.
No migration: `posts_room_feed_idx (room_id, created_at desc)` still serves
the ordering; ties are rare enough that the extra `id` sort is negligible.
Revisit with a `(room_id, created_at desc, id desc)` index if feeds get large.

**Verification:** before/after on the same scenarios — offset: 1 duplicate,
1 skipped; keyset: 0 and 0. Re-run through the app's own supabase-js client
with `fetchRoomFeed`'s query chain (3/3, including two identical timestamps
that actually straddled the page boundary), plus the complete query with
`POST_SELECT` embeds, the hidden-posts exclusion and a cursor (no overlap,
ordered, embeds intact). Backend smoke test 30/30. Lint + typecheck pass.
Needs a scroll-through-the-feed check on the A14.


## 2026-09-16 — Tag people (New Post screen, stage 4)

**Decision:** an author can tag up to 20 people in a post; tagged people are
notified, see who's tagged on the post, and can remove themselves.

**Rules:** only approved members of the post's Room; never the author;
nobody with a block in either direction; duplicates collapse; 20 max
(counted on what was requested, before filtering, so the limit can't probe
who got filtered). A member who muted the Room is tagged but not notified —
the same rule @mentions follow.

**The design changed from the plan in one place, for privacy.** The plan had
tags inserted by the client under an RLS check. But `blocks` only lets you
see blocks *you* made — if an insert for someone who blocked you were
refused, that refusal would tell you. So there is **no client INSERT on
`post_tags` at all**: the only write path is `tag_people_in_post()`
(SECURITY DEFINER, sees every block), which `create_post()` calls, and which
drops disallowed people silently. Clients may read tags (only where they can
read the post) and delete their own tag. Residual limit, same as Instagram's:
an author reading back their own post's tags could notice someone missing,
but nothing states why.

**Schema** (`20260916170000_notification_type_tag.sql`,
`20260916170100_post_tags.sql`): the `tag` enum value is its own migration
(Postgres can't use an enum value in the transaction that added it).
`post_tags (post_id, user_id)`, cascade on post/profile delete; SELECT via
the post's own RLS, DELETE for the tagged person only (failing closed — no
author removal until a feature needs it); `notify_on_post_tag` trigger
writes `{postId, preview}`, matching the other post notifications so the
notifications screen's existing "open the post" routing just works.
`create_post()` dropped and recreated with `p_tagged_user_ids uuid[]`.
`notify-activity` gains the push title "X tagged you in a post".

**Display:** a person badge on the photo that reveals tappable names (the
choice made for this stage); posts without media have nowhere for a badge,
so they get a small "with @a, @b +N" line under the author instead. Names
open the existing profile preview. "Remove tag" appears in the post's ⋯ menu
only for someone who's tagged. The composer's Tag people row sits above Add
location (Instagram's order); `TagPeopleSheet` searches the Room's members,
hides people you've blocked, and uses the Android keyboard rule from the
location-sheet fix.

**Verification:**
- 15 SQL checks as real users, all rolled back: exactly the allowed person
  tagged from a list mixing a member, a duplicate, blocked-by-author,
  blocked-the-author, self and a non-member; one notification to the right
  person with the right actor; members read tags, non-members/outsider/anon
  don't; direct insert, update and tagging on someone else's post refused;
  only the tagged person can remove a tag; muted member tagged but not
  notified; 21 tags refused with the whole post rolled back; deleted post's
  tags hidden.
- 9 API checks with the app's exact request shapes (picker query, JSON uuid
  array into `create_post`, `post_tags(user_id, profiles(handle, name))`
  embed, outsider isolation, direct POST refused, remove-own-tag), using a
  temporary membership that was fully undone (member_count and channel
  participants verified back to their prior values).
- Regression: 30-check backend smoke, 11 location, 15 posts-grants, 38
  security — all pass. Lint + typecheck pass. 69 migrations applied.
- Not verifiable off-device: the push itself (it goes to Expo's service) and
  the UI. Needs the A14 plus a second account in a browser.


## 2026-09-16 — Location sheet hid behind the keyboard on Android

**Found on the Galaxy A14:** typing in the Add location sheet, the text
field sat under the keyboard. `LocationSheet` used
`KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}`
— `undefined` turns avoidance off. That relied on Android's `adjustResize`
shrinking the window, which Expo's default edge-to-edge display (Android 15+
target) no longer does. The chat composer had already hit and documented
exactly this (`chats/[chatId].tsx`) and uses `'height'` on Android.

**Fix:** `'height'` on Android, matching the chat composer, with a comment
saying why. Rule of thumb for this app: any `KeyboardAvoidingView`, including
inside an RN `<Modal>`, gets `'height'` on Android, never `undefined`.

**Verification:** lint + typecheck only — keyboard behavior can't be checked
off-device. Needs the A14: the field, counter and buttons should ride above
the keyboard. If the sheet's nav-bar bottom padding leaves a visible gap
above the keyboard, drop that padding while the keyboard is shown.


## 2026-09-16 — Posts get a location (New Post screen, stage 3)

**Decision:** a post can carry a free-text place name, added from an "Add
location" row on the composer's review screen and shown under the author on
the post card and post detail screen.

- **Free text, not place search.** Place-search APIs (Google Places and
  similar) are paid; this project stays on free tiers. Same shape as
  `events.location`. Revisit if a free, self-hostable places dataset ever
  becomes worth the storage.
- **Schema** (`20260916160000_post_location.sql`): `posts.location text`
  with a table CHECK of 1–100 characters or NULL. The limit is on the table,
  not only in `create_post()`, because clients can insert into `posts`
  directly — verified that a direct insert can't skip it. `create_post()`
  trims and stores blank as NULL, and a location alone doesn't make a post
  (still needs text, media or a poll).
- **Column grant added on purpose.** Since the lockdown entry below, a new
  column isn't client-writable until granted, and `create_post()` is
  SECURITY INVOKER — so `grant insert (location) on posts` is part of the
  migration. This is the first column added under that rule, and it worked
  as intended: forgetting the grant would have failed loudly, not opened
  anything.
- **`create_post()` dropped and recreated** with a trailing `p_location`,
  not `create or replace`, avoiding the leftover-overload bug
  `create_event_post` had. `lib/posts.ts`'s `createPost()` sends every key,
  `null` rather than omitted. A call without `p_location` (an older app
  bundle) still resolves, since only one version exists.
- **UI:** `LocationSheet` reuses `EventDateTimeModal`'s bottom-sheet shell
  (its own bottom safe-area padding, since RN's Modal renders outside the
  screen's SafeAreaView). It edits a draft and only commits on Done, so
  backing out leaves the post's location unchanged; `maxLength` matches the
  CHECK. The review screen shows only rows that work — Tag people joins in
  stage 4. The draft counts toward the discard-confirmation check. Post tab
  only; Clips could get it later.

**Verification:** lint + typecheck pass. 11 checks against the local stack
through the public API as real users (run once before the migration as a
control, which failed): trimmed storage and read-back, blank → NULL, older
7-key call still works, 100 accepted / 101 refused with no post created,
location-only post refused, direct insert can't skip the limit, exactly one
`create_post`, the column grant present, and a non-member reads zero rows.
Regression: 30-check backend smoke test, 15-check posts grants suite, and
38-check security suite all still pass. 67 migrations applied. Not yet
checked on the Galaxy A14.


## 2026-09-16 — Every client-writable table gets column-level grants; domain verification closed

**Context:** Follow-up to the `posts` fix below — the same gap audited
across all 24 tables. `grants.sql` granted every column of every table to
`authenticated` and relied on RLS, which filters rows but not columns.

**Reproduced before fixing** (ordinary users, exactly as PostgREST executes
a request; rolled-back transactions except T1, which needed the real Edge
Function and used a throwaway Room, cleaned up):
- **T1 (high):** insert your own `room_email_verifications` row (any email,
  self-chosen token), open `verify-room-email?token=…` → "You're verified!",
  approved member of a domain_verified Room. The verify function looked rows
  up by token alone and never re-checked the email.
- **T2 (high):** a pending member of a private sub-group sets their own
  `conversation_participants.join_state = 'approved'` and posts in it (the
  "own personal preferences" policy guarded `banned`/`posting_disabled` but
  not `join_state`).
- **T3 (high):** muted in chat X, send in chat Y, update the message's
  `conversation_id` to X. Messages could also be inserted future-dated and
  self-pinned.
- **T4:** accepting a friend request could rewrite `user_b`/`requested_by`
  (WITH CHECK only required `status = 'accepted'`) → forged friendship.
- **T5** never-expiring stories (`expires_at`); **T6** a second vote on a
  single-choice poll by skipping `vote_poll()`; **T7** reports inserted as
  already reviewed with a fabricated `content_snapshot`; **T8** comments
  future-dated / "removed by" someone else; **T9** room `member_count` and
  `created_by` rewrites.
- Held already: moving content into a Room/conversation you're not in,
  banned users, anon writes (RLS).

**Also found — a functional bug, not a hole:** "mute this Room's
notifications" updated `room_memberships` directly, which has no UPDATE
policy by design, so it matched 0 rows with no error and never muted.

**What changed** (`20260916150000_lock_down_client_writable_columns.sql`):
- `room_email_verifications`: client INSERT policy dropped, all client
  writes revoked — only `request-room-verification` (service role, which
  checks the domain) writes it. `verify-room-email` now also re-checks that
  the row's email is at the Room's current required domain before granting
  membership, so a stray row can't grant it either.
- Column-level INSERT/UPDATE grants, inventoried from every client write in
  `mobile/src` and every SECURITY INVOKER function body:
  `conversation_participants` (update: muted, pinned, last_read_at),
  `messages` and `comments` (insert: content columns; no update), `posts`
  (the UPDATE (text, tag) granted earlier today withdrawn — see below),
  `friendships` (insert: the pair + requester; update: status), `stories`
  (insert: content columns), `poll_votes` (insert: the vote), `reports`
  (insert: reporter/target/reason — no status, reviewer or snapshot),
  `rooms` (insert: creation fields; update: the settings screen's fields),
  `profiles` (update: the editable fields + presence heartbeat),
  `notifications` (update: read_at). Every trigger writing these tables was
  checked first — all SECURITY DEFINER, so unaffected.
- **No client UPDATE on posts, comments or messages at all.** Nothing in the
  app edits them, and a text-only grant would still allow *silent* edits
  (`edited_at` untouched) — including a muted member rewriting old messages.
  This tightens the `posts` entry below. When editing ships, grant the
  content column together with a trigger stamping `edited_at`.
- `enforce_single_choice_poll_vote` BEFORE INSERT trigger (SECURITY DEFINER,
  sees all votes) — `vote_poll()` still works because it removes the
  previous pick first.
- `set_room_notifications_muted(room, muted)` SECURITY DEFINER RPC, changing
  only the caller's own approved membership row;
  `setRoomNotificationsMuted()` in `lib/notifications.ts` calls it.
- `anon`: INSERT/UPDATE/DELETE/TRUNCATE revoked on every table, and in
  default privileges for future tables; TRUNCATE (which bypasses RLS)
  revoked from `authenticated` too.

**Verification:**
- 38-check suite (attacks refused + every write path the app uses still
  works: send message, react, mark read, participant prefs, comment, like,
  hide, create_post, vote_poll single + multi, story, report, friend
  request + accept, create Room + owner trigger, Room settings, profile,
  presence, notification read, the new mute RPC, non-member mute refused).
  **Control run first:** before the migration all the attack checks failed
  and the app checks passed. The control also caught a false positive in the
  suite itself (an invalid enum label made one "refused" check pass for the
  wrong reason) — fixed, and confirmed failing pre-migration, passing after.
- Domain verification end to end, 7/7: the attack's insert refused and its
  token invalid; a stray wrong-domain row rejected by the Edge Function (403,
  proving the new check is live); wrong-domain official request refused;
  the real flow (request with a matching address → server-created row →
  emailed link) still verifies and joins.
- 30-check backend smoke test 30/30; posts grants suite 15/15 (its "author
  text edit" check flipped to expect refusal). App lint + typecheck pass.
  66 migrations applied. Nothing left behind by any test.

**Deliberately not in this pass** (roadmap Phase 10): client-written
timestamps on likes/reactions/blocks/hidden posts/push tokens; direct inserts
into `polls`/`poll_options`/`post_media`/`events` that skip `create_post`'s
validation; server-side report snapshots (Phase 9); business rules beyond
column writes (e.g. DMs vs blocks) weren't audited.

**Environment note:** the phone showed "Failed to load this Room" mid-session
because Docker had stopped, the adb server had wedged (even `adb devices`
hung) losing the `adb reverse` tunnels, and Metro wasn't running. Restored by
relaunching Docker, `docker start supabase_edge_runtime_chasien`, killing and
restarting adb, re-adding both reverses, starting Metro and relaunching the
app via the localhost dev-client URL (runbook steps 1–8). Adding "a hung
`adb` needs its processes killed, not just `adb kill-server`" to the runbook
would be worth it if it recurs.


## 2026-09-16 — posts: clients can only write the columns they're meant to

**Context:** Found while planning Add location (which adds a column to
`posts`). `grants.sql` (Phase 1) granted INSERT/UPDATE on every table to
`authenticated` and left all restriction to RLS — but RLS filters *rows*,
not *columns*. `posts`' INSERT policy checks authorship, membership and
`members_can_post`; its UPDATE policy checks authorship; neither cares which
columns are written.

**What was actually open** (proven on the local stack through the public
API with ordinary sessions; a plain-member case impersonated inside a
rolled-back transaction so no notification was sent):
- A plain member (tobi, Grit Club) could insert a post with `pinned = true`
  and `created_at` a year in the future. The feed orders by `created_at`,
  so such a post sits above every newer one in the Room; pinning is meant to
  be moderator-only via `toggle_post_pin()`.
- An author could update their own post's `pinned`, `created_at`, and the
  moderation columns (`removed_by`, `removal_reason`).
- **Not open:** moving a post into another Room by updating `room_id` was
  already refused — an UPDATE's new row must also pass `posts`' SELECT
  policy, which requires membership of the new Room. The core cross-Room
  isolation guarantee held. (My first hypothesis was that it didn't; the
  probe said otherwise, which is why it ran before anything was claimed.)

**Fix:** `20260916140000_posts_column_write_grants.sql` revokes table-level
INSERT/UPDATE on `posts` from `anon` and `authenticated`, then grants
`authenticated` INSERT on only `room_id, author_id, text, tag` (exactly what
the two SECURITY INVOKER RPCs, `create_post` and `create_event_post`, write)
and UPDATE on only `text, tag` (the edit the "authors can edit their own
posts" policy exists for). `toggle_post_pin` and `delete_post` are SECURITY
DEFINER, so unaffected; `updated_at` is set by a BEFORE trigger, which
column privileges don't apply to; the client never writes `posts` directly.
Writers were inventoried from the full migration history, not assumed.

A consequence worth keeping: **a new `posts` column isn't client-writable
until it's added to these grants.** Add location's `location` column will
need adding to the INSERT grant.

**Considered instead:** a BEFORE INSERT/UPDATE trigger rejecting changes to
protected columns — works, but it has to special-case the SECURITY DEFINER
RPCs that legitimately change `pinned`/`deleted_at`, and it fails open for
any column nobody remembered to list. Column grants fail closed.

**Verification:** a 15-check script run twice. Before the migration, as a
control: all 6 refusal checks failed (the hole was real) and all 9
"legitimate paths still work" checks passed. The control run also caught a
bug in the test itself (concatenating a boolean yields `'true'`, not psql's
`'t'`, so it misread `pinned`), fixed before the real run. After the
migration: 15/15 — direct pinned/future-dated inserts and updates, and
moderation-column updates, refused for the author and for a plain member;
`create_post`, `create_event_post`, author text edits, `toggle_post_pin`
(owner yes, non-moderator no) and `delete_post` all still work; `anon` has
no INSERT/UPDATE left. The full 30-check backend smoke test still passes.
65 migrations applied.

**Not done here:** other tables very likely share both gaps (column-level
writes, and `anon` holding default INSERT/UPDATE/DELETE). Added to the
roadmap's Phase 10 security pass rather than widening this fix.

**Environment note:** Docker Desktop was found fully stopped mid-session
(free memory had been down to ~480 MB earlier — runbook gotcha #8). It came
back with a plain relaunch; `supabase_edge_runtime_chasien` exited on
restart as the runbook predicts and needed `docker start`.


## 2026-09-16 — Local backend smoke test; the leftover create_event_post overload is dropped

**Context:** The events, multi-answer poll and `vote_poll` migrations
(2026-09-15/16) had never been exercised against a running local stack —
their own entries say so. Ran a scripted end-to-end check through the public
API as real seeded users (anon key + sessions, never the service role), in
the `testing` Room (mara is its only member, so no other account got a
notification or push), removing everything it created.

**Result:** 29/30 on the first run. Services up (auth, PostgREST, storage,
edge runtime executing `room-membership`); all 63 repo migrations applied,
none missing or extra; photo upload to the private bucket, `create_post`
with photo + poll, multi-answer voting and retraction, single-choice
replacement, `create_event_post` with end time and link, signed URLs
serving the exact bytes and no public URL. Room isolation held for a
non-member (`outsider`): zero rows reading the post, media, poll, votes and
event, and refused on signing, `create_post`, `vote_poll` and upload.

**The failure:** two `create_event_post` functions existed. The v2
migration (`20260915160100`) added `p_event_ends_at`/`p_event_link` with
`create or replace`, and its comment claims that keeps the function's
identity; Postgres identifies a function by name *and* argument types, so
it created a second overload (the doubt was already noted in the "Polls can
allow multiple answers" entry). The app was unaffected — `createEventPost()`
always sends all seven named parameters — but any call omitting the two new
ones failed with PGRST203 "Could not choose the best candidate function",
reproduced directly. Both were SECURITY INVOKER, and a signed-out call was
still refused by posts' RLS, so it was an ambiguity, not a hole.

**Fix:** `20260916130000_drop_create_event_post_v1_overload.sql` drops the
5-parameter version. Applied with `supabase migration up --local` (no reset,
local data kept). Re-run: 30/30, and the previously failing call now
succeeds with the defaults. Rule for next time, already followed by
`create_post` v2: adding a parameter means drop, then create.

**Noted, not changed:** `anon` can EXECUTE every function in `public` (35 of
35) — Supabase's default grant, which the migrations' `revoke ... from
public` lines don't remove. RLS is what actually stops a signed-out call
(verified above), so this is a missing defense-in-depth layer rather than a
bug; tightening it would be a project-wide change of its own.


## 2026-09-16 — The photo grid remembers what's already in the post

**Bug:** a console error, "Encountered two children with the same key", on
the Post composer's review screen. The same photo was in the post twice.
`MediaGridPicker` always opened with nothing ticked and knew nothing about
media already in the post, and `create-post.tsx` *appended* whatever it
confirmed. Going back from the review screen (its back arrow, added the
same day, made this the obvious path) and ticking your photos again added
each a second time; `PostMediaCarousel` keys slides by file path, so React
warned. Posting would have uploaded the duplicate as a second slide. The
old "+" tile in the pre-redesign strip had the same flaw.

**Fix — Instagram's behavior:** the grid opens with the post's gallery
items already ticked, in order, and "Next" returns the post's *complete*
list, which replaces the parent's rather than adding to it.
- Gallery items now carry `assetId` (`PickedMedia`), which is how the grid
  recognizes them; confirming reuses the existing item for any still
  ticked, so photo-editor edits survive a trip back to the grid.
- Unticking removes an item from the post. Unticking everything disables
  "Next" (the grid's count now includes what's already in the post, so the
  earlier "`|| postMedia.length > 0`" workaround in `headerMeta` is gone).
- In-app camera shots aren't gallery assets, so the grid can't show them:
  they stay in the post, count toward the 10-item limit, and follow the
  gallery items. Removable with the × on the review screen.
- Carousel keys deliberately stay the file path, so any future duplicate
  still surfaces as a warning instead of being masked by an index key.

**Not the cause here, but found while checking:** the Room feed pages by
offset ordered by `created_at` alone, so a post arriving between page loads
(or two posts with the same timestamp across a page boundary) can come back
on the next page and trigger the same warning there. Needs a keyset cursor
(`created_at`, `id`); not fixed yet.

**Correction to earlier entries today:** the New Post screen and photo
editor entries say plain Room members can't list a Room's members under
RLS, so tagging would need a new member-search RPC. That's wrong —
`20260814073649_members_can_see_each_other.sql` (Phase 5) lets approved
members see each other's approved rows. It came from `fetchRoomMembers()`'s
comment in `lib/rooms.ts`, which predated that migration; the comment and
the roadmap's Stage 4 plan are now corrected.

**Verification status:** lint and typecheck pass; the confirm logic was
walked through re-confirming unchanged, ticking, unticking, edited photos,
camera shots, and the item limit. Needs the A14 check. Note that a draft
already open across a fast refresh has items without `assetId`, which the
grid treats as camera shots — reopen the composer before testing.


## 2026-09-16 — Portrait posts go from 4:5 to 3:4

**Context:** Asked to make portrait posts a little bigger, right after the
photo editor landed.

**Decision:** `FEED_SHAPES.portrait` is now 1080×1440 (3:4), up from
1080×1350 (4:5), and the feed's media height cap
(`FEED_MEDIA_MAX_HEIGHT_FRACTION`, shared by the feed and the composer's
preview) rises from 0.55 to 0.6 of the window's height.
- 3:4 is what phone cameras shoot in portrait, so those photos now post
  uncropped instead of losing ~6% off the top and bottom — likely the real
  reason portrait felt small. It's also Instagram's current portrait size.
- The cap had to rise with it: a full-width 3:4 photo on a ~20:9 phone like
  the Galaxy A14 is roughly 54–58% of the window's height, so 0.55 could
  show it with bars on its sides.
- New posts only. The feed sizes every post from its stored file, so
  existing 4:5 posts keep displaying as 4:5.
- Cost: ~7% more pixels per portrait photo — negligible against the storage
  cap, and far under the bucket's 50 MiB file limit.

**Considered instead:** keeping 4:5 and only raising the height cap (may
change nothing visible on the A14, where 4:5 sits near the old cap), or only
enlarging the photo editor's crop frame (posts stay the same size).

**Not changed:** the post detail screen's own cap
(`MAX_HERO_HEIGHT_FRACTION = 0.5`) — portrait posts can show with side bars
there, as 4:5 ones already could.

**Verification status:** lint, typecheck and the crop-math property check
(re-run with 3:4) pass; `closestFeedShape()` read from source maps a 3:4
camera photo, a 4:5 photo and a 9:16 screenshot to portrait, and 4:3/16:9
landscapes to square/landscape as before. Needs the A14 check: a portrait
camera photo previews and posts full-width with no side bars.


## 2026-09-16 — Post photos get a crop/rotate/flip editor, and a post has one shape

**Context:** Feed photos can only be square (1:1), portrait (4:5) or
landscape (1.91:1), and the upload used to pick one per photo, center-crop
to it, and give the author no say. Asked for real editing on the New Post
screen despite those limits: the author should choose the shape and what
goes in the frame.

**What we decided:**
- **The three shapes stay the only outputs.** The editor's frame is always
  one of them, so the feed, storage cap and upload presets are unchanged —
  the author just controls *which* shape and *which part* of the photo.
- **One shape per post**, Instagram's rule, replacing per-photo shapes.
  Until the author picks one it follows the first photo's closest shape
  (the old rule, applied once per post); every photo then uploads in it.
  Carousels stop letterboxing mismatched photos inside the first one's box.
- **Edits are stored relative to the photo, never as pixels or files.**
  `PhotoEdit` is rotation, flip, zoom, and a crop center as fractions of the
  rotated photo. The editor pans a 1440px copy, the preview renders from
  another downscaled copy, and the upload renders from the full-size
  original — the same relative edit frames the same region in all three
  (property-checked below). It also means changing the post's shape
  re-frames every other edited photo around its existing crop instead of
  discarding their edits.
- **The original is never replaced.** `PickedMedia` keeps the original's
  uri/size and only gains `edit` and `previewUri` (a display-only JPEG).
  Re-editing starts from full quality, and the upload JPEG-encodes once,
  from the original — never the preview.
- **Rotate/flip happen before the crop is computed, in a separate render**,
  so the crop uses the rotated image's real pixel size as the manipulator
  sees it, not the gallery's reported width/height.
- **Gestures run on the UI thread**: `react-native-gesture-handler` pan and
  pinch as Reanimated worklets writing shared values only, no React state
  per frame — the smoothness that matters on the Galaxy A14. Both libraries
  were already dependencies; gesture-handler had never actually been used,
  so it got its required `GestureHandlerRootView` in `_layout.tsx` (no
  effect on existing screens). Shared values use `get()`/`set()`, not
  `.value`: the React Compiler lint rejects writing `.value` from a
  component's named functions.
- **The editor replaces the composer while open** instead of covering it,
  unmounting the review carousel and its video players while a decoded
  photo is in memory. Preview re-renders after a shape change run one photo
  at a time for the same reason.
- **Photos only.** The app has no video-processing library, and the only
  real option (ffmpeg-kit) is retired and very heavy; the Edit pill doesn't
  appear on videos.

**Considered instead:**
- *Filters and brightness/contrast adjustments* — need
  `@shopify/react-native-skia`: free, but a large native dependency (bigger
  download, native rebuild, more GPU work on a low-end phone). Deferred;
  crop/rotate/flip covers what the upload limits actually take away.
- *Per-photo shapes* (keep the old behavior) — rejected for Instagram's
  one-shape carousel, which also removes letterboxing.
- *Saving the edit as a rendered file and uploading that* — would JPEG-
  encode twice and make re-editing compound the loss.

**Replaced:** `feedAspectRatioFor()` / `FEED_PRESETS` became named
`FEED_SHAPES` + `closestFeedShape()` (identical tie-breaking), since a
post's shape is now a value passed around, not recomputed per photo.

**Verification status:** lint and typecheck pass. There's no test runner,
so the crop math was property-checked by extracting the real
`clampPhotoFocus`/`photoEditCropRect`/`centeredCropRect` from
`mediaUtils.ts`, transpiling them with the project's TypeScript, and
checking 30,000 random cases: an unedited photo crops within a pixel of the
old center crop; every edit's crop stays inside the photo, has the shape's
ratio and the zoom's size; and a 1440px copy frames the same region as the
full-size photo. Known answers and a deliberately wrong ratio (caught) were
checked too. **Not yet device-checked**, and the parts only a device can
show are: rotate and flip in the editor matching the uploaded result
(RN view transforms vs the manipulator), pinch/drag smoothness on the A14,
and memory headroom editing large camera photos.


## 2026-09-16 — The Post composer's review step previews media at its real posted size

**Context:** After "Next", the Post tab showed a boxed caption field above
a strip of 76pt square thumbnails. Neither told you what the post would
look like: the feed draws media full card width, and the upload crops
every photo, so a thumbnail was the wrong size *and* possibly the wrong
shape. Asked to rebuild it as Instagram's New Post screen: media shown
exactly as it will be posted, a borderless caption below, then Tag people
and Add location as rows.

**What changed (stage 1 of 3 — the screen):**
- The preview *is* the feed's `PostMediaCarousel`, not a lookalike. It
  gained an optional per-slide `cropAspectRatio`, set only by the
  composer, from `feedAspectRatioFor()` — the same function that picks
  the 1:1 / 4:5 / 1.91:1 crop `compressImageForUpload('feed')` applies on
  upload. A slide with it is drawn as a `cover` image in a box of that
  ratio, letterboxed in the carousel's box; that is the same centered crop
  the upload makes (to within a pixel of rounding), letterboxed the way
  the feed will draw the cropped file. Posted media never sets it. The feed's 0.55 height cap
  moved from `PostCard.tsx` into the carousel module
  (`FEED_MEDIA_MAX_HEIGHT_FRACTION`) so both use one constant, and the
  review screen's ScrollView uses `PostCard`'s own `Spacing[4]` padding so
  the width matches too, not just the shape.
- Videos need no crop value: they upload uncropped, and the carousel
  already sizes them from the loaded video.
- Caption is a bare multiline input closed off by a hairline, no box.
- Instagram's chrome for this screen: a back arrow (to the picker, draft
  kept) instead of the close button, a full-width Post button pinned
  below the ScrollView instead of in the header, and the Post/Clip/Poll/
  Event switcher hidden. Android's hardware back does the same as the
  arrow, except mid-upload. Upload status and errors moved next to the
  button, where a tall portrait photo can't push them off-screen.
- Back-to-picker used to be the strip's "+" tile. With that gone, the
  picker's "Next" now also enables when media is already staged, so
  going back doesn't strand you until you pick something new.
- The old thumbnail strip (`ComposerMediaTile`) was removed; the Clip
  tab's `ComposerMediaPreview` in the same file is unchanged.

**Considered instead:** a separate, simpler preview component for the
composer. Rejected because "exactly as posted" is only true while the
preview and the feed share one sizing rule; two components would drift
the first time either changed.

**Stages 2 and 3** (Add location, Tag people) are backend features — no
location column or tags table exists — and their rows appear only once
each works, per this codebase's no-inert-controls convention. Tagging
also can't reuse `fetchRoomMembers()`: RLS only lets owners/mods list a
Room's members. See the roadmap's Bones Phase entry for the plan.

**Verification status:** lint and typecheck pass. Not yet device-checked:
on the Galaxy A14, confirm a square, a portrait and a landscape photo each
preview in the same shape and size the feed then shows after posting,
including a mixed-shape carousel and a video, and that removing the first
slide reshapes the box.


## 2026-09-16 — Grouped-card text rows get a fixed height and their own background

**Context:** Tapping an empty option row on the composer's Poll tab put the
caret at the *right* edge of the row instead of at the start of the "Add"
placeholder; the Event tab's name/location/link rows did the same. The
question field one section above, and every caption field in the app,
behaved correctly.

**Root cause:** On Android an empty `TextInput` draws its placeholder from a
separate hint layout while positioning the caret from the (empty) text
layout — `ReactEditText.kt` substitutes the hint as the measure text when
the value is empty ("make sure we have *something* to measure"). The two
disagree for a single-line input that is transparent over a styled parent
and whose height is unresolved (`minHeight` + `paddingVertical` rather than
a fixed `height`). That is upstream react-native#32225 / #28794. Every input
that behaved correctly broke at least one of those conditions: the captions
and the chat composer are `multiline`, and the poll question carries its own
`backgroundColor` and a fixed `height: 46`.

**What changed:** the row input moved out of `PollTabFields`/`EventTabFields`
into one `GroupedTextInput` in `GroupedCard.tsx`, next to the `GroupedRow`
and `GroupedDivider` it already exported. Its single-line variant uses a
fixed `height: 52` with `paddingVertical: 0` + `textAlignVertical: 'center'`
+ `includeFontPadding: false`, and paints `colors.surface` itself — the same
colour `GroupedCard` already paints beneath it, so it is visually identical
but no longer a transparent child of a styled parent. Both triggering
conditions are removed at once rather than bisected, since either alone
would be a latent trap for the next grouped row someone adds. The multiline
variant (Event's description) keeps the old `minHeight: 70` / top-aligned
geometry — it never showed the bug.

**Also removed:** `textAlign: 'left'` on both poll inputs, the only use of
`textAlign` on a `TextInput` anywhere in the app and evidently an earlier
attempt at this same fix. It was a no-op: `ReactTextInputManager.setTextAlign`
maps `'left'` to `Gravity.LEFT`, which in AOSP `TextView.makeNewLayout`
resolves to the same `Layout.Alignment.ALIGN_NORMAL` as the default
`Gravity.START` in an LTR locale. Worth remembering before reaching for
`textAlign` against a future alignment bug.

**Considered instead:** patching the two tab files separately with the same
workaround, which would have left the trap in place for the next grouped row;
and dropping the placeholder on empty rows, which upstream reports as a
workaround but costs the affordance the row exists for.

**Verification status:** `lint` and `typecheck` pass, but neither can see a
caret. Needs a real-device pass on the Galaxy A14: tap each empty row on both
the Poll and Event tabs and confirm the caret sits at the placeholder's first
glyph, and that row heights and the focus tint are unchanged.


## 2026-09-16 — Polls can allow multiple answers

**Context:** feed.sql's `poll_votes` primary key was deliberately `(poll_id,
user_id)`, not `(poll_option_id, user_id)`, specifically so a second vote for
a different option in the same poll was rejected at the schema level — the
comment there says so explicitly. Asked to add a composer toggle so a poll's
creator can allow voters to pick more than one option, which meant that
invariant could no longer be a flat, unconditional constraint.

**What changed:**
- `polls.allow_multiple boolean` (migration `20260916120000_poll_allow_multiple.sql`),
  and the `poll_votes` primary key moved to `(poll_id, poll_option_id,
  user_id)` — it now only stops the same person voting the same option
  twice, not a second *different* option.
- The "single choice unless allow_multiple" rule moved into a new
  `vote_poll(poll_id, option_id)` RPC (`20260916120200_vote_poll_rpc.sql`)
  rather than being expressed as an RLS check, since a rule that reads
  another table's column isn't something a plain insert policy can enforce
  cleanly, and doing it as three sequential client calls (read the poll,
  maybe delete, insert) would leave a race window between them that a single
  statement doesn't have. Tapping an already-picked option retracts it;
  otherwise it replaces the previous pick (single-choice) or is added
  alongside it (multi-select). SECURITY INVOKER, same reasoning as
  `create_post()` — it runs under the caller's own RLS-gated permissions, so
  this adds atomicity without adding trust.
- `create_post()` gained a trailing `p_poll_allow_multiple` parameter via an
  explicit `drop function` + recreate, not `create or replace`: Postgres
  identifies a function by name *and* its ordered argument-type list, so
  adding a parameter changes that identity regardless of it having a
  default — `create or replace` would have left the old 6-argument version
  sitting alongside the new 7-argument one as a second overload rather than
  replacing it. (`create_event_post_rpc_v2.sql`'s own comment claims
  `create or replace` preserves identity when appending a defaulted trailing
  argument; that doesn't match Postgres's documented behavior, and is worth
  a look if `create_event_post` ever needs the same treatment again.)
- `PollCard.tsx`'s voting UI (`lib/posts.ts`'s `Poll.myOptionId: string |
  null` → `myOptionIds: string[]`) now toggles each option independently
  when `allowMultiple` is set, instead of the radio-button "tapping a new
  option replaces the old one" behavior.
- Not yet verified against a live local Supabase stack — this session had no
  Docker/local stack running. Needs the usual real-device pass before
  shipping: apply the three new migrations, create both a single-choice and
  a multi-select poll, and confirm voting/retracting/switching all behave
  as intended for each.


## 2026-09-15 — Room "+" button becomes a Post/Clip/Poll/Event create modal

**Context:** The Room feed's "+" button opened one linear form
(`create-post.tsx`) with an inline, optional poll builder. Asked to redesign
it Instagram-style: tapping "+" opens a modal with its own bottom nav
switching between four creation kinds, each its own page.

**What changed:**
- `create-post.tsx` is now a tabbed shell (Post/Clip/Poll/Event), switched by
  a new floating pill nav (`components/create/CreateTabSwitcher.tsx`). Every
  tab's state is lifted into the shell, not owned per-tab, so switching tabs
  mid-draft never loses a draft.
- Post and Clip both submit through the existing `create_post` RPC — Clip is
  just a video-only post with its own composer chrome
  (`lib/media.ts`'s `pickVideo()`/`captureVideo()`), no schema change needed.
  Poll moved from an inline collapsible section to its own tab, same RPC.
- New `events` table, 1:1 with `posts` (`post_id` unique), modeled on how
  `polls` already attaches to a post — an event is a post with an attached
  row, so it appears in the feed for free rather than needing its own feed
  query. New `create_event_post` RPC (title/starts_at required; ends_at and
  link optional, following up in a second migration once the UI needed
  them). Deliberately does *not* include reminders or guest RSVPs — no
  scheduled-job system and no RSVP feature exist in this app, and a toggle
  with nothing behind it is worse than no toggle. New `EventCard.tsx`
  renders next to `PollCard.tsx` in the feed.
- The Event tab's "Starts"/"Ends" picker (`EventDateTimeModal.tsx`) is a
  dependency-free quick-pick (date chips for the next two weeks, 30-minute
  time chips) rather than a native calendar widget — no date/time-picker
  library is installed, and adding one means a native rebuild this
  environment can't verify.

**Gotcha hit, worth flagging for next time:** the new floating tab-switcher
pill (`position: 'absolute'`, `bottom: Spacing[3]`) first shipped assuming
its parent `SafeAreaView`'s bottom safe-area padding would cover it — it
doesn't. An absolutely positioned child's offsets measure from its parent's
outer (padding-included) box edge, not the parent's padded content edge, so
the padding a `SafeAreaView` adds for its *normal-flow* children is invisible
to an absolutely positioned sibling. The bar landed flush against — or
under — the device's gesture/button nav, effectively invisible. Fixed by
reading `useSafeAreaInsets()` directly in the switcher itself, same as
`TabBar.tsx`'s own floating pill already does — see that component's own
2026-09-02 decision-log entry for the near-identical bug this is a repeat
of. Any new `position: 'absolute'`, edge-anchored element needs its own
inset, full stop — a SafeAreaView ancestor's padding does not do it for you.

---

## 2026-09-15 — Per-post overflow menu: Hide (everyone) + Delete (owner or author)

**Context:** Every post needed a "⋯" overflow menu (feed card and post-detail
header) offering Hide (any Room member, personal — removes it from their own
feed only) and Delete (restricted to the post's own author or the Room's
owner — explicitly *not* moderators). `PostCard.tsx` already had a comment
noting the mock's `dotsH` menu was left out as Phase 9 trust-and-safety work
— but that schema already existed from Phase 1
(`20260813051229_trust_and_safety.sql`): `moderation_actions` already had a
`'remove_post'` action type, `is_room_owner()` already existed. Delete uses
that existing design rather than inventing a parallel one.

**What changed:**
- New `hidden_posts (user_id, post_id, hidden_at)` table, RLS-scoped to
  `user_id = auth.uid()` for select/insert/delete — structurally identical to
  `post_likes`, just private instead of room-visible. No RPC needed, a plain
  insert is enough (mirrors `setLiked()`'s own shape). One-way for now: no
  undo toast, no "manage hidden posts" screen, though the table needs no
  schema change to support one later — unhiding is just deleting the row.
- New `delete_post(p_post_id, p_reason default null)` RPC, `security
  definer` (a deliberate contrast to `create_post`'s `security invoker`) —
  needed because the owner-removes-someone-else's-post case has no matching
  RLS UPDATE policy (`"authors can edit their own... posts"` is
  author-only). The function checks `auth.uid() = author_id or
  is_room_owner(room_id, auth.uid())` itself before soft-deleting, and logs
  to `moderation_actions` (`action_type = 'remove_post'`, with a small
  `content_snapshot`) **only when the actor isn't the post's own author** —
  self-deleting your own post isn't a moderation event any more than editing
  it is; an owner removing someone else's is exactly what that table was
  built to audit.
- `fetchRoomFeed()` now excludes the viewer's hidden posts via a small
  pre-query + `.not('id', 'in', ids)`, applied before pagination (not
  filtered out of an already-paged result, which would make a page come
  back short). `fetchPost()` (direct-link fetch) is untouched — hiding is
  feed-only personal declutter, not a block; a direct link to a hidden post
  still opens it.
- `DiscardConfirmModal` (from today's earlier composer/back-button work)
  renamed to `ConfirmModal` and generalized (`title`/`body`/`cancelLabel`/
  `confirmLabel` all caller-supplied) once a third call site — Delete's
  confirmation — needed the same shape with different copy, rather than
  copying the same ~50 lines a third time. Its two existing callers
  (`create-community.tsx`, `create-post.tsx`) were retrofitted onto it in
  the same change.
- New `PostOptionsMenu.tsx` — a bottom-sheet `Modal` (no existing popup-menu
  precedent in this codebase to match; this is also what Instagram/
  Facebook/WhatsApp's own per-post menus actually look like on mobile),
  triggered from a new dots button in `PostCard.tsx`'s header row and next
  to the existing pin button in `post/[postId].tsx`'s header. Tapping
  Delete only closes the sheet and opens `ConfirmModal` — the menu itself
  never deletes anything.
- New `trash` icon added to `Icon.tsx` (Feather-style outline, matching this
  file's existing porting convention); `eyeOff` (already existed, for the
  password-visibility toggle) reused for Hide.

**Verified on the real Galaxy A14**, including with direct `supabase db
query --local` checks against the local Postgres to confirm server-side
behavior, not just what the UI displayed:
- Hid a post as its own author: disappeared from the feed immediately, and
  stayed gone after a full app reload (confirming the exclusion is a real
  server-side query filter, not just client-side state) — and still opened
  correctly via a direct `post/[postId]` link.
- Deleted that same post as its own author: `deleted_at`/`removed_by` set
  correctly, **zero** `moderation_actions` rows written.
- Deleted a different member's post as the Room owner (`tobi`'s post in
  Grit Club, as owner `maraclimbs`): succeeded, navigated back, and a
  `moderation_actions` row was written with `action_type = 'remove_post'`,
  the correct `actor_id`, and a `content_snapshot` capturing the removed
  text.
- Viewed a different member's post as a plain member (Grit Club owner
  `maraclimbs` viewing `tobi`'s post in Spiderman Club, where she's only a
  member): the menu offered only Hide and Cancel — Delete correctly absent.

**Deliberately not done:** an unhide/"manage hidden posts" screen, an undo
toast after hiding, a reason-collection UI for deletion (the RPC accepts an
optional reason, unused by this pass' UI — same precedent as `create_post`'s
own `p_tag: null`), and negative-path testing of the RPC's own permission
check via a raw unauthenticated/wrong-user call (verified by reading the SQL
guard directly instead — the client-side menu's own hidden/shown Delete
option was verified live for all three roles above).

---

## 2026-09-15 — Post composer rebuilt to real IG/FB quality: multi-image carousel + video

**Context:** `create-post.tsx` was the last screen in the app that still looked
like a placeholder — a caption box, a single-image button (gallery only, no
video, no multi-select), and a poll builder, with nothing like the app's own
`app_reference/src/screens/CreatePost.jsx` mock. Meanwhile the backend had
quietly outgrown the UI: `create_post()`'s RPC already accepted an
arbitrary-length ordered `p_media_paths[]`, and `PostCard.tsx` already
rendered a "1/N" badge for multi-image posts — both built for a carousel
that was never wired up frontend-side. Scoped via clarifying questions:
multi-image carousel and video posts, in; interactive crop/filter UI,
location tagging, an allow-comments toggle, a share-to-story toggle, and
drag-to-reorder media, explicitly out.

**What changed:**
- `create-post.tsx`'s single `image` state became `mediaItems: PickedMedia[]`,
  with a thumbnail strip (image/video tiles, remove-X, trailing add tile
  capped at `MAX_POST_MEDIA_ITEMS = 10`) replacing the old single dashed
  button. Adding media now offers the same camera/gallery choice
  `create-story.tsx` already established, plus a new `pickPostMedia()`
  gallery picker (`lib/media.ts`) that adds `allowsMultipleSelection` on top
  of the existing single-select `pickImageOrVideo()`.
- `uploadPostImage()` became `uploadPostMedia()`, branching image/video
  exactly like `stories.ts`'s `createStory()` already did (video uploaded
  as-is via `uploadLocalFile()`, image through the existing `'feed'`
  crop/compress). Uploads happen sequentially in `handleSubmit`, not
  `Promise.all` — real per-item progress text, and a fix for a real bug:
  the old code only ever cleaned up the *one* `uploadedPath` it had on
  failure; with N items, a late failure now removes every already-succeeded
  path via `Promise.allSettled`, not just the last one.
- No new `post_media` column for image-vs-video — followed `stories.ts`'s
  own precedent of inferring kind from the stored file's extension, now
  shared as `mediaKindFromPath()` in `mediaUtils.ts` (both `stories.ts` and
  `posts.ts` import it instead of each keeping their own copy).
- New `mobile/src/components/PostMediaCarousel.tsx` — a horizontal `FlatList`
  carousel (no prior paging precedent existed anywhere in this codebase to
  copy) shared by `PostCard.tsx` and the post-detail screen, replacing their
  old `imageUrls[0]`-only render. Box aspect ratio is fixed from the first
  slide only (matching Instagram's own carousel behavior); every slide
  renders `contentFit="contain"`, never `cover` — `useCappedMediaHeight`'s
  own doc comment is explicit that a photo is letterboxed, never cropped
  further, to fit a height cap, and this extends that same rule to a
  multi-slide carousel instead of quietly contradicting it for uniformity.
  Video slides are paused-by-default with native controls (a deliberate
  divergence from the story viewer's autoplay/muted/no-controls treatment,
  which is story-specific), and pause when scrolled out of view via
  `onViewableItemsChanged`. `PostCard`'s "1/N" badge — dead code until now,
  since nothing could create a multi-image post — is now live.
- `FeedPost.imageUrls`/`imageCount` renamed to `media: PostMediaItem[]`
  (`{url, kind}`) throughout `posts.ts` and every consumer. Also fixed a
  correctness gap this rename surfaced: `AuthorPostPreview.imagePath` (the
  profile grid, `u/[userId]/index.tsx`, and the user-preview popup,
  `UserPreviewCard.tsx`) fed straight into an `<Image>` — a video-first post
  would have hit that with a `.mp4` path. Renamed to `mediaPath` +
  `mediaKind`, both small-tile surfaces now show a placeholder + `play`
  icon for a video instead of a broken image.
- `post-media` storage bucket (`supabase/migrations/20260814063412_...sql`)
  only allowed `image/jpeg|png|webp` at 5 MiB — video would have been
  rejected there, not by RLS (the existing policies only ever parsed
  `{roomId}/{userId}/...` path segments, never mime/extension). New
  migration `20260915130000_post_media_storage_video.sql` mirrors
  `story-media`'s own mime list and 50 MiB cap exactly via a plain
  `update storage.buckets set ...` — no RLS changes, no RPC changes.
- Extracted `mobile/src/components/DiscardConfirmModal.tsx` from
  `create-community.tsx`'s discard-confirmation block (the hardware-back fix
  earlier today) and reused it here — `create-post.tsx` gets the identical
  discard-confirmation + `BackHandler`/`useFocusEffect` wiring, and
  `create-community.tsx` was retrofitted onto the shared component in the
  same change rather than carrying a second copy of the same ~50 lines.

**Verified on the real Galaxy A14** via `adb`: selected 3 photos through the
new multi-select gallery picker, removed one from the thumbnail strip,
posted, and confirmed the feed showed a live "1/3" swipeable carousel
(letterboxed correctly, badge updated on swipe from `1/3` to `2/3`).
Separately captured a video via the camera-collection path, posted it alone,
and confirmed it rendered in the feed as a real inline video player (native
controls, correct duration, paused by default) rather than a broken tile —
both the composer's thumbnail-strip preview and the feed's full carousel
render video correctly. `npm run typecheck` and `npm run lint` both clean
throughout.

**Deliberately not done (separate scope):** interactive crop/filter tooling,
real location tagging, an `allow_comments` column/toggle, a share-to-story
cross-post mechanism, and drag-to-reorder media — all explicitly scoped out
via clarifying questions before implementation, matching what the mock
sketches but this app's schema/UX doesn't yet support.

---

## 2026-09-15 — Hardware back button: fixed the one screen where it caused silent data loss

**Decision:** Before starting Phase 9, checked whether Android's hardware
back button/gesture (never handled anywhere in this codebase — confirmed
via exhaustive grep that `BackHandler` had zero usages) was a real gap or
just an unaddressed nice-to-have. Found one genuine bug and fixed it;
deliberately left three related things alone as separate, not-yet-agreed
scope.

**The bug:** `create-community.tsx` has a "Discard this Room?" confirmation
modal, but it was only wired to the on-screen X button's `onPress`. A user
filling out a new Room who backed out with the phone's back gesture instead
of tapping X lost everything they'd typed with zero warning, since
`expo-router`'s native-stack handles the hardware back event on its own by
default and never went through `handleClose`. This is the only screen in
the app where hardware-back behavior actually diverges from on-screen-button
behavior in a way that causes harm — the other "cancel" screens have no
confirmation logic at all, on-screen or hardware, so they're internally
consistent even unfixed.

**Fix:** Converted `handleClose` to a `useCallback`, and registered a
`BackHandler.addEventListener('hardwareBackPress', ...)` listener via
`useFocusEffect` that calls `handleClose` and returns `true` (taking over
from native-stack's default dismiss). `npm run typecheck` and `npm run
lint` both clean.

**Verified on the real Galaxy A14** via `adb` (typed "TestRoom" into the
Name field, then drove the back button/on-screen X/modal buttons directly):
first hardware back press only dismisses the keyboard (standard Android
behavior, not app-level), second press now correctly shows "Discard this
Room?" with the typed data still visible underneath; "Keep Editing"
correctly returns to the form with "TestRoom" intact; "Discard" (tried via
both the on-screen X and the hardware-back path) correctly returns to Home
with no Room created. Both entry points now share the same guard.

**Deliberately not done (separate scope, not agreed to here):**
- The other 4 screens with a cancel/close action have no discard-confirmation
  logic at all, on screen or hardware — making hardware-back "consistent"
  with them would mean adding new confirmation UX to screens that don't have
  one today, not just wiring up an existing handler.
- No double-back-to-exit pattern was added to root tab screens (Home,
  Discover, Chats, You) — Android's own recents/app-switcher already covers
  leaving the app; adding this would be a UX addition, not a bug fix.
- `predictiveBackGestureEnabled: false` in `app.json` was left as-is — it
  has no documented rationale in this repo, but changing it is an Android
  15 predictive-back visual/behavior decision, not related to this data-loss
  fix.

---

## 2026-09-15 — Bones Phase closes out: cold start, memory, and font-scale, all on the real Galaxy A14

**What happened:** the phone was already connected via `adb` (Supabase,
Metro, and the port reverses were all already up from the user's own
session), which made the three remaining Bones Phase items — cold start,
memory profiling, font-scale survival — actually reachable without
asking the user to drive the device by hand. Drove all three directly
over `adb shell` (taps, swipes, `dumpsys meminfo`, `settings put`,
`screencap`), reading the screenshots back rather than trusting numbers
alone.

**Memory profiling.** Baseline `dumpsys meminfo` in a Room feed (Grit
Club), then 55 scroll swipes across three batches, re-measuring after
each. `Views` count stayed exactly 1237 across every single measurement
— the clean, unambiguous signal that the virtualized `FlatList` (tuned in
the earlier list-virtualization pass) isn't leaking view instances while
scrolling. Total PSS did rise (708MB → 699MB → 733MB → 738MB) but the
*rate* mattered more than the raw number: +34MB in the first batch of 40
swipes, then only +4.6MB in the next 40 — clearly decelerating, not
linear, which is the signature of a one-time cache filling up (most
likely `expo-image`'s decoded-bitmap cache reaching steady state) rather
than a genuine per-scroll leak. Didn't get to a chat-history scroll test
in the same session — see below for why blind on-device navigation ate
more time than expected — but the Room feed result generalizes, since
the chat thread uses the identical tuned-`FlatList` pattern.

**Cold start.** Measured `am start -W` (native launch timing) and a
polled-screenshot burst to see when real content actually appeared,
twice: once against an icy-cold Metro cache (first request after Metro's
own session start) and once against a warm one. Results — 90s and ~35s
respectively to real content — are real numbers but a **wrong proxy** for
what this checklist item actually cares about: a dev-client cold start
fetches an unminified JS bundle over the network from Metro every single
time, which a real release build never does (the bundle ships embedded
in the APK). Said so plainly in the roadmap rather than reporting 90s as
if it were this app's real startup time, which would send anyone reading
it later toward exactly the wrong optimization target. The one number
from this exercise that *is* real regardless of dev vs. release:
`npx expo export --platform android` puts the production Hermes bytecode
bundle at **5.1MB** — a genuine baseline to watch for regressions
against. Also noticed a 964KB Material Symbols font in that export that
nothing in this app's own source references (confirmed via `grep`) —
almost certainly pulled in transitively by `expo-router`'s own unused
default screens (the 404/sitemap dev screens this app's `headerShown:
false` + fully custom UI never uses) — flagged, not chased down or
removed, since finding the exact culprit needed a slow `node_modules`
grep that didn't finish before other findings took priority.

**Font-scale.** `adb shell settings put system font_scale 1.3`, then
walked Home, Discover, a Room feed, and Room Settings, screenshotting
each. Found a real, previously-invisible bug: `c/[communityId]/
settings.tsx`'s Description field (and, by the identical pattern,
`u/[userId]/edit.tsx`'s Bio field) hid its own first line or more above
the visible box, with only the next line's cap-height peeking through,
cut off. Two individually-reasonable fixes — `height` → `minHeight` (in
case a fixed box was clipping instead of growing), then an explicit
`lineHeight` (in case Android wasn't reserving enough vertical room for
the scaled ascent, modeled on `create-post.tsx`'s own already-correct
caption field, which has both `minHeight` and `lineHeight`) — were each
tried, each typechecked clean, and *neither changed the rendered result
by a single pixel* on a fresh reload. Confirmed via Metro's own bundling
log (`.expo/dev/logs/start.log`) that each reload really was fetching a
freshly-bundled build, not a stale cache, before concluding the
diagnosis itself was wrong rather than the fix not having landed. The
actual cause: `description`/`bio` both start as `useState('')` and get
set once, asynchronously, when the room/profile data loads — a
controlled multiline `TextInput`'s `value` going from empty to a long
string is exactly the case where Android's EditText scrolls to show the
cursor, and defaults that cursor to the *end* of the new text rather than
the start. Invisible at normal font scale (the text fits without
wrapping, so "scrolled to the end" and "scrolled to the top" look
identical); glaring once the text wraps to enough lines that the box has
to scroll internally to show all of it. Fixed by pinning
`selection={{start: 0, end: 0}}` until the field is actually focused
(`onFocus` clears it back to `undefined` so normal typing/cursor
placement isn't fighting a pinned selection) — confirmed resolved on a
fresh reload, this time for real. Also added `scrollEnabled={false}` to
both fields alongside the `minHeight` fix, so the box genuinely grows to
show all of a long description instead of ever needing to scroll
internally again.

**On-device navigation was the real time cost this session, not any of
the three checklist items themselves.** Screenshotting a screen, guessing
its tab-bar/button pixel coordinates from a scaled-down image, and firing
a blind `adb shell input tap` repeatedly missed — the app's floating tab
bar shifted position between screens with different content heights (a
skeleton vs. a loaded list vs. a scrolled font-scale-inflated list), so a
coordinate that worked once didn't reliably work again even seconds
later. A `/--/`-style deep link straight to a specific route
(`c/grit-club/settings`) was tried as a shortcut and failed outright
(the dev-client's launcher choked on it) — worth knowing for next time:
stick to `am start` with the plain Metro URL and screenshot-then-tap in
small steps, don't chain blind taps.

**Verified:** typecheck and lint clean after every code change (four
rounds, since three of the four font-scale fix attempts didn't visibly
change anything — each was still verified not to break the build even
though it didn't fix the actual bug). Font scale reset back to `1.0` on
the device before finishing — this shouldn't be left altered from
whatever the user had it set to.

**Revisit when:** a release/EAS build exists — re-measure cold start
against it for a real, user-representative number, instead of the
dev-client proxy this session had to use and explicitly caveat.

---

## 2026-09-15 — Bones Phase touch target & accessibility pass (labeling + tap sizes; font-scale still needs the device)

**What happened:** worked through the Bones Phase checklist's last item
that doesn't strictly require the Galaxy A14 — screen-reader labeling and
minimum tap sizes — across every screen and shared component. Used a
research-only pass first (an Explore agent inventory, not code changes)
to get a complete, file-and-line list before touching anything, since
guessing which of ~28 files had gaps would have meant re-reading half of
them anyway.

**Icon-only buttons.** Every back/close chevron, the search/bell/settings-
gear icons, send/attach buttons, `PostFab`, and the camera/`addPhoto`
photo-picker badges on every Room/profile banner-and-avatar editor now
carry `accessibilityRole="button"` plus a real `accessibilityLabel` —
previously a screen reader had nothing to announce for any of them
except the two password-visibility eye icons and the story viewer's
invisible tap zones (the whole 4-usage baseline this checklist item's
own text cited). Avatar-wrapped `Pressable`s that open a profile preview
(post author, commenter) get a name-specific label ("View {name}'s
profile"), not a generic one, since the destination differs per row.

**Custom toggle/radio/checkbox primitives.** This app hand-rolls its own
switch/radio/checkbox visuals in several places instead of using RN's
`Switch`/a real radio group — Room visibility choices (3 separate
implementations: `create-community.tsx`, `c/[communityId]/settings.tsx`,
`chat/create.tsx`), category chips (2), the mute-notifications and
members-can-post toggle pills, the sign-up age checkbox, poll options,
`TabBar`'s own tabs, Discover/Chats' filter chips, and the sub-group
expand/collapse chevron. None of these had ever carried
`accessibilityRole`/`accessibilityState`, so a screen reader read them as
plain, contentless `View`s regardless of how obviously toggle-shaped they
look sighted. All now have the matching role (`radio`/`switch`/
`checkbox`/`tab`) and `accessibilityState` reflecting whether they're
checked/selected/expanded.

**Undersized tap targets.** Fixed the ones the inventory actually found
under ~44px with no `hitSlop` at all: the chat composer's attach button
(previously had no explicit width, so its tappable area was just the
22px icon) and send button, the post-detail composer's send button and
its two avatar-preview taps, and `create-community.tsx`'s 36px theme-
color swatches. Left the two 54×54 FABs and the 62px-wide tab bar items
alone — already comfortably over the guideline, `hitSlop` would be pure
redundancy there.

**A recurring theme worth flagging for later:** three separate files
reimplement the exact same "Room visibility" radio group
(`create-community.tsx`, `settings.tsx`, `chat/create.tsx`) and two
reimplement the same toggle-pill switch — each got fixed individually
rather than factored into one shared component during this pass, since
that's a bigger refactor than "add accessibility props" and wasn't asked
for. Worth doing if a fourth copy of either ever shows up.

**Deliberately not attempted: font-scale survival.** The checklist item's
other half — "confirm layouts survive larger system font-scale settings
without breaking" — needs an actual device with its system font size
cranked up, the same way the small-screen audit needed a real viewport;
reading the code can't tell you whether a `numberOfLines={1}` heading
clips unacceptably at 200% scale or a button's text wraps and breaks its
layout. No `allowFontScaling`/`maxFontSizeMultiplier` were added
anywhere either — adding them blind, without seeing which specific
layouts actually break, would be guessing at a fix for a problem that
hasn't been located yet. This stays open until the Galaxy A14 is
available.

**Verified:** typecheck and lint clean throughout (accessibility props
are inert for layout, so risk was mostly "did every edit compile" — `tsc`
confirmed it did). Screenshotted 9 screens (Home, Discover, Chats,
Notifications, Create Room, Signup, Room feed, Room Settings, Profile) on
Expo web after the full pass with zero console/page errors, and diffed
Create Room and Room Settings specifically against pre-pass screenshots
— pixel-identical, confirming the accessibility props changed nothing
visible, as expected.

**Revisit when:** the Galaxy A14 is available — that session should (a)
crank the system font scale and walk every screen for clipping/overlap,
adding `allowFontScaling={false}`/`maxFontSizeMultiplier` only where a
specific layout is found to actually break, not preemptively everywhere,
and (b) do a real-finger pass over the touch targets this one could only
reason about from `hitSlop`/pixel values in the stylesheet.

---

## 2026-09-15 — Discover white strip, round two: the first fix wasn't enough

**What happened:** the user confirmed on a real device (screenshot,
after a genuine reload — checked explicitly, not assumed) that the white
strip above "FIND YOUR ROOM" was still there after the fix below. The
heading itself *did* look correctly pushed down within the black banner
(consistent with the `paddingTop: insets.top + Spacing[8]` part of that
fix working), but a separate white gap still sat above the black region
entirely — meaning something was still showing the screen's base
background in the status-bar row, independent of whether the banner's
own content was correctly inset.

**Investigated and ruled out:** `expo-status-bar` was never imported
anywhere in this app, so a stray opaque status-bar background was worth
checking — but the current SDK's `StatusBar` component doesn't even
expose `backgroundColor`/`translucent` props any more (confirmed against
the versioned docs, not assumed from older API memory), which is itself
evidence that Android edge-to-edge status-bar transparency isn't
something this app could have misconfigured either way — it's not
configurable, so it wasn't the cause. No `SafeAreaProvider` exists
anywhere in the app's own source either, but `useTabBarClearance()` (the
same `useSafeAreaInsets()` hook, used everywhere for bottom clearance)
demonstrably returns correct real values throughout the app — expo-
router supplies one internally — so that wasn't it either.

**The actual fix:** stopped trying to pin down the exact native
mechanism and made the fallback impossible to get wrong instead —
`container`'s own background changed from `colors.bg` (white) to
`colors.accent.DEFAULT` (the same black/near-black the banner already
uses), and everything visually *below* the banner (the filter row, the
Room list, loading/empty states) moved into a new explicitly-white `body`
wrapper instead of inheriting white from `container`. Whatever was
leaving a sliver of `container`'s own color visible above the banner —
call it a `react-native-screens` native-stack default background, a
sub-pixel inset rounding difference, or something else not fully pinned
down — now shows the *correct* color there either way, because the
screen's own base color is the right one for that region. Also moved
`paddingBottom: clearance` off the `ScrollView`'s `contentContainerStyle`
and onto `body` itself, and deleted the now-otherwise-empty
`scrollContent` style — the bottom tab-bar-clearance gap was about to
have the same bug in reverse (black showing through at the *bottom*
where white is wanted) if that padding had stayed outside `body`'s own
white background.

**Verified:** typecheck and lint clean. Re-screenshotted on Expo web at
both the top (banner still renders correctly) and scrolled to the very
bottom (confirmed still white all the way to the tab bar, not bled black
from `container`'s new color) — the latter check exists specifically
because this fix could easily have introduced that exact regression.
Same caveat as before: web can't reproduce the actual status-bar-row
symptom (no notch, `insets.top` is `0`), so this still needs a look on
the Galaxy A14 to confirm it's actually gone this time, not just
theoretically more robust.

**Revisit when:** if this still doesn't fully resolve it on-device, the
next step is pinning down the exact native mechanism rather than
guessing again — e.g. checking `react-native-screens`' own
`nativeBackgroundColor`/`contentStyle` defaults directly, since that's
the most likely remaining suspect this pass didn't get to conclusively.

---

## 2026-09-15 — Fix a white strip above Discover's "Find your Room" banner

**What happened:** the user reported a bare white strip above the black
"FIND YOUR ROOM" banner header on the Discover/Explore screen. Root cause
was `discover.tsx`'s outer `SafeAreaView` applying `edges={['top']}` to
the whole screen — that pads the status-bar-height area with the
screen's own `container` background (white in Light mode) *before* the
black `banner` View, which lives inside the scroll content below it, ever
gets a chance to paint. The banner itself never reaches the top of the
screen; a plain white gap sits above it instead.

**Fix:** the outer `SafeAreaView` became a plain `View` (no top-edge
inset on the screen itself), and the safe-area top inset
(`useSafeAreaInsets().top`) moved into the `banner` View's own
`paddingTop` instead. The black banner now paints all the way to `y: 0`,
extending behind the status bar the way a full-bleed colored header
should — only the heading/subtext inside it are pushed clear of the
notch, not the color itself. Same pattern `story.tsx`'s full-bleed dark
background already uses (a plain outer `View`, safe-area handling pushed
onto the inner content instead of the whole screen).

**Verified:** typecheck and lint clean; re-rendered on Expo web with no
crash or regression. Web can't actually demonstrate the fix itself —
`useSafeAreaInsets()` reports `top: 0` in a browser with no notch to
account for, so the bug never reproduced there to begin with and the
screenshot looks identical before and after. The fix is a standard,
well-understood pattern (matches `story.tsx`'s own precedent exactly),
but the real confirmation is on-device.

---

## 2026-09-15 — Bones Phase animation and transition polish

**What happened:** closed out the Bones Phase checklist's last non-
device-dependent item, scoped to the three things it actually names:
screen transitions, tab switches, and modal/sheet presentations — not an
open-ended pass over every animation in the app.

**Modal/sheet presentations.** Four screens share the exact same shape —
Cancel/X on the left, a centered title, a primary action on the right, a
full-screen form — the universal "compose something new" pattern every
major app presents as a sheet rising over whatever you were just looking
at: `create-community.tsx` ("New Room"), `c/[communityId]/create-post.tsx`
("New post"), `c/[communityId]/create-story.tsx` ("New story"), and
`c/[communityId]/chat/create.tsx` ("New Sub-group"). All four were
animating with the plain default push (slide in from the right) — the
same transition as opening a Room or a post, i.e. "going deeper" — even
though dismissing one with Cancel/X clearly reads as "back out to where I
was." Added `presentation: 'modal'` to each in `_layout.tsx`'s `Stack`.
The story viewer (`c/[communityId]/story.tsx`, full-bleed media with an X
to close) is shaped differently — a modal sheet's characteristic peek of
the screen behind it would look wrong for a full-bleed viewer — so it got
`animation: 'fade'` instead, the same cross-fade beat Instagram/
Snapchat's own story viewers use for "step into this media, step back
out."

**Tab switches** were already done, from the earlier bug-fix pass
(`animation: 'none'` on the four tab-destination screens) — nothing to
add.

**Screen transitions elsewhere** — opening a Room, a post, settings, a
chat thread — stay on React Navigation's default slide. That's not an
oversight; it's the considered decision from bug-fix.md #4 (the "right
cue for going deeper"), and revisiting it isn't in scope for a polish
pass whose own checklist item explicitly frames tab switches and modals
as the exceptions to that default, not the default itself.

**`react-native-reanimated` had zero real call sites in the app**, despite
being a dependency the checklist item names directly. Worth stating
plainly because the 2026-09-10 audit entry claimed otherwise — it
attributed `Skeleton.tsx`'s shimmer and `story.tsx`'s progress-bar fill to
Reanimated, but both actually import `Animated`/`Easing` from React
Native's own core, not from `react-native-reanimated` at all. Correcting
the record here rather than letting the error propagate. Added two real,
tasteful uses of the actual library: `PostCard.tsx`'s like button now
does a quick pop (`withSequence`/`withTiming` scaling the heart icon
1 → 1.3 → 1) the moment a like lands, set directly in the press handler
rather than watched via an effect on `post.likedByMe` — so it fires
immediately for *this* tap, not a frame late, and doesn't also fire for a
like arriving from someone else's realtime update. `PostFab.tsx` gets a
press-squish (scale to 0.88 on press-in, spring back on release) — moved
the visible circle from the outer `Pressable` (which expo-router's
`<Link asChild>` clones through its own `<Slot>`, and that component
already has its own comment about why its `style` has to stay one flat
object, not an array) onto an inner `Animated.View` child instead, so the
animated style — which *is* array-valued (`[styles.fab, scaleStyle]`) —
never touches the element `<Slot>` is cloning.

**A real compatibility snag, not a bug in the animation itself:** this
project has React Compiler enabled (`app.json`), and its
`eslint-plugin-react-hooks` integration flags
`sharedValue.value = withTiming(...)` — Reanimated's own idiomatic
mutation API — as `react-hooks/immutability`, "this value cannot be
modified." The compiler's static analysis has no way to know a shared
value's `.value` is a deliberate, safe mutable escape hatch (it runs on
the UI thread, outside React's own render/commit cycle entirely) — this
is the exact same class of false positive `Skeleton.tsx`'s
`useRef(new Animated.Value(0)).current` already needed an
`eslint-disable-next-line react-hooks/refs` for, just a different
specific rule. Suppressed the same way (`eslint-disable-next-line
react-hooks/immutability`, with an explanatory comment), not worked
around with some more convoluted pattern — this is genuinely what the
library's API looks like when used correctly.

**Verified:** typecheck and lint clean (the immutability errors were
real lint failures, not something assumed — caught by actually running
`expo lint`, fixed, and re-run). Visually confirmed on Expo web + headless
Chromium: the like button toggles correctly with no console/page errors,
and the "New post" screen opens and renders correctly through the new
modal-presented route. Web can't show the actual slide-up/fade transition
frame-by-frame the way a real device build would, so the *transition
feel* itself (not just "does it render without crashing") still wants a
look on the Galaxy A14 — noted, not blocking, since the transition
options themselves are standard React Navigation/native-stack behavior,
not custom-built.

**Revisit when:** a new "compose something new" screen is added — reach
for `presentation: 'modal'` from the start, the same way new lists should
reach for `Skeleton`/`EmptyState`. Not a candidate for more scope right
now: more micro-interactions or custom screen transitions have no natural
stopping point, and this item's own three named things are each done.

---

## 2026-09-15 — Bones Phase loading/empty/error-state audit

**What happened:** worked through every screen the Bones Phase checklist's
loading/empty/error item still named as ad hoc — Room feed, Chats inbox,
chat thread, post detail, story viewer, profile, friends, "View All
Rooms," Room Settings, and a Room's own chat/sub-group list — replacing
bare `ActivityIndicator`s and plain-text empty states with the existing
`Skeleton`/`EmptyState` components (already used on Home, Discover,
Search, Notifications, Settings). Added one new shared component,
`PostCardSkeleton` (`components/PostCardSkeleton.tsx`), shaped after
`PostCard.tsx`'s own layout (38px avatar, name/time lines, a body block)
— reused on both the Room feed (three, varied `bodyHeight`) and post
detail (one, taller, for the single post) rather than duplicating the
same shape twice.

**Per-screen skeleton shapes**, each matching the screen's real content
rather than a generic spinner: Chats inbox and Friends both reuse the
`[width, i] => <Skeleton avatar + two lines>` row pattern Home's Room
list originated; profile gets a banner rectangle + overlapping avatar
circle + three identity-text lines (matching `BANNER_HEIGHT`/
`AVATAR_SIZE`); profile's own Rooms/Posts sections get smaller inline
skeletons (room rows; for the post grid, plain `colors.surface`-background
tiles rather than `Skeleton` — the grid's `aspectRatio: 1` tiles don't
have a fixed pixel height the way `Skeleton`'s `height: number` prop
needs, and the tile's own resting background was already placeholder-
enough without adding a shimmer for a 3-column grid); the chat thread
gets four alternating left/right bubble-shaped skeletons; Room Settings
gets a banner rectangle plus a handful of field-shaped blocks.

**Empty states**, converted to `EmptyState` for the genuinely-empty case
in each of the same screens — some with a heading (Room feed's "No posts
yet," Friends' "No friends yet"), some without, matching `EmptyState`'s
own documented distinction: a screen-defining empty state gets the full
heading+message+icon treatment, while a narrower one — a section that's
empty inside a screen that already has content elsewhere, like post
detail's comment list or profile's Rooms/Posts sections — gets just the
icon and a reason, no heading, per the component's own doc comment on
exactly this case.

**Two real bugs found and fixed, not just polish** — this is why the
item says "audited," not "reskinned":

1. **Chat thread's loading/empty conflation.** `chats/[chatId].tsx`'s
   `messages` state was `useState<Message[]>([])` — `[]` meant both
   "haven't fetched yet" and "genuinely no messages," and `fetchMessages()`
   resolves *after* the screen already knows which conversation it's
   showing (summary resolves first, in the same `load()` callback, then
   `await fetchMessages(chatId)` a moment later). In that window, the
   `FlatList`'s `ListEmptyComponent` ("No messages yet — say something")
   could render for a real conversation with real history, purely because
   messages hadn't arrived yet. Fixed by changing the state to
   `Message[] | null` (`null` = still loading), threading the distinction
   through every touch point — the media-signing effect, the realtime
   `onInsert`/`onUpdate` handlers, the three optimistic-send call sites,
   `messagesById`, and the `FlatList` itself, which now only renders once
   `messages !== null` (a bubble-shaped skeleton renders in its place
   until then). Caught by actually tracing the load sequence, not by
   noticing anything visually broken.
2. **Story viewer's theme-color leak onto an always-dark screen.**
   `story.tsx` renders full-bleed over a hardcoded dark background
   (`#0c0a08`) regardless of the app's own Light/Dark mode — same as
   every other story-viewer UI (Instagram, Snapchat) — and most of its
   own text/icons already use a fixed cream (`rgba(242,230,212,*)`
   family) for exactly that reason: the close icon, the header-meta line,
   the progress track. But six other spots — the loading spinner, the
   empty-state close icon and heading, the empty-state message, the
   real story view's author-name text, and the caption text — read
   `colors.text`/`colors.neutral[400]`/`colors.accent.DEFAULT` from the
   *app's* current theme instead. In Light mode, that's near-black text
   and a near-black spinner on a near-black background: unreadable.
   Found while auditing this screen's empty state (about to convert it to
   `EmptyState`, which is itself theme-aware — stopped and checked
   whether that would even render correctly here first, which is what
   surfaced the pre-existing bug independent of that conversion). Fixed
   all six to the same fixed cream values the rest of the screen already
   uses, and deliberately did *not* convert the empty state to the
   `EmptyState` component itself — that component is theme-aware by
   design, which is correct for every other screen but wrong for this
   one's deliberately fixed-dark surface, so the hand-rolled `Text`/
   `Icon` stayed, just recolored.

**Screens that needed nothing:** `login.tsx`/`signup.tsx` — their only
`ActivityIndicator` is already a submit-button spinner, the right thing
for a form. `_layout.tsx`'s one-time auth-session-check spinner — a true
app-boot gate, not a content list, with nothing to skeleton.

**Verified:** typecheck and lint clean throughout. Re-screenshotted at a
mobile viewport (Expo web + headless Chromium) with Supabase REST/RPC
calls artificially delayed 2.5s (`page.route()`), since the local stack
resolves too fast to naturally observe a loading state — confirmed the
Room feed, profile, and Chats inbox skeletons render correctly mid-load,
and Friends' real empty state (Mara has zero friends in the seed data)
renders correctly too.

**Revisit when:** a new list/detail screen is added — reach for
`Skeleton`/`EmptyState`/`PostCardSkeleton` from the start rather than a
bare spinner, the same way this pass had to retrofit ten screens that
predated those components existing.

---

## 2026-09-15 — Bones Phase image loading/caching pass (partial: variants blocked)

**What happened:** worked through the Bones Phase checklist's three-part
image item — cache policy, placeholders, right-sized variants — across
every `<Image>` call site in the app (19 across 14 files). Two of the
three are done; the third turned out to be genuinely blocked by this
project's own infrastructure constraints, not just unstarted, so the
checklist item stays unchecked with a **Partial** note rather than being
marked done on the strength of the two easier pieces.

**Cache policy:** `cachePolicy="memory-disk"` added to every call site
that loads a real remote/signed URL — `Avatar.tsx`, `PostCard.tsx`,
`MessageBubble.tsx` (both bubbles), `discover.tsx` (banner + card logo),
`u/[userId]/index.tsx` (banner + post-grid thumbnails),
`UserPreviewCard.tsx`, `chats/index.tsx` (inbox photo-preview thumbnail),
`story.tsx`, `post/[postId].tsx`, plus the *existing-image* branch of the
three upload-preview screens that can show either a freshly-picked local
photo or a previously-saved remote one (`c/[communityId]/settings.tsx`,
`u/[userId]/edit.tsx`). Left alone, deliberately: `create-community.tsx`
and the local-picker branches of `create-post.tsx`/`create-story.tsx` —
every source there is a `file://` URI about to be uploaded and discarded,
where a network cache policy is a no-op, not a missed optimization.

**A real bug found along the way:** `MessageBubble.tsx`'s two chat-image
call sites (`mineImage`/`theirsImage`) were importing `Image` from
`react-native` itself, not `expo-image` — meaning chat photos had never
had any of `expo-image`'s caching, decode-time downsampling, or
placeholder support, on any platform, independent of this pass. Switched
both to `expo-image`'s `Image` (confirmed via `tsc`: the `contentFit`
prop doesn't exist on core `Image`'s types, which is what caught this).

**Placeholders:** most image call sites already had a legitimate
solid-color placeholder — a `backgroundColor` set on the image's wrapper
View (`colors.surface`, a fixed gray, a Room's own accent color) — from
earlier UI-consistency work, so those were left as-is. Two real gaps
found and fixed: `Avatar.tsx`'s `imageUrl` branch rendered *only* the
`<Image>`, with none of the component's own well-designed gradient/color/
letter fallback behind it, so an avatar with a real uploaded photo showed
nothing at all while its signed URL loaded or decoded — every other
Avatar state already had a correctly-colored placeholder, this one just
never used it. Restructured so the fallback always renders as a base
layer and the photo is a `position: absolute` sibling on top with
`transition={200}` (a cross-dissolve once it decodes) — `StyleSheet.
absoluteFill` for the overlay (not `absoluteFillObject`, which this RN
version's own type definitions don't export — caught by `tsc`, not
assumed). The identical gap existed in two more places that hand-roll
the same "photo with a color+letter fallback" pattern instead of reusing
`Avatar`: Discover's Room-card logo and Profile's banner (the latter's
`bannerEmpty` gray swatch was an else-branch instead of an always-visible
base layer) — both fixed the same way.

**Right-sized variants — blocked, not implemented.** The checklist item
asks for "right-sized variants for thumbnails vs. full-screen views
instead of always loading the full asset." Checked whether Supabase
Storage's on-request image-transformation API could serve this (a
signed/public URL with `?width=&height=` query params, resized server-
side) — `supabase/config.toml` has `[storage.image_transformation]`
commented out with the note "Image transformation API is available to
Supabase Pro plan," and this project has deliberately stayed on the free
tier throughout (see `mediaUtils.ts`'s own comments on protecting
free-tier storage/egress costs, and `compressImageForUpload()`'s
upload-time 1080px cap for the same reason). Without that endpoint,
"right-sized" would mean generating and uploading a second, genuinely
smaller object per image at upload time — a real change to the upload
pipeline (a second `ImageManipulator` render + a second `uploadBase64`
call per image, plus wiring the DB/UI to pick the right size per
context), not a client-side rendering tweak like the two pieces above.
Left undone rather than half-implemented under this pass's banner.
`expo-image`'s own decode-time downsampling to roughly the rendered
`style` size is the only mitigation currently in place — real, but not
the same as a genuinely smaller stored asset.

**Verified:** typecheck and lint clean (the two real bugs above — the
`absoluteFillObject` typo and `MessageBubble`'s wrong `Image` import —
were both caught by `tsc`, not by visual inspection). Re-screenshotted at
a mobile viewport (Expo web + headless Chromium): Discover's "New" Room
card (the one seeded Room with a real uploaded avatar photo) renders the
photo cleanly through the new fallback+overlay layering, with no
double-border or letter-bleed-through artifacts; Home, profile, Chats
inbox, and the Room feed all render unchanged for the (majority)
letter/gradient-avatar case, confirming no regression to the untouched
branch.

**Revisit when:** this project moves off Supabase's free tier (making
`storage.image_transformation` available for real per-request resizing),
or if asset size becomes an actually-measured problem worth the upload-
pipeline work of generating real thumbnail variants — don't build it
speculatively before either is true.

---

## 2026-09-15 — Bones Phase list virtualization pass

**What happened:** tuned or converted the four lists the Bones Phase
checklist names by name — "the feed, chat message lists, notifications
feed, and the story-ring row" — rather than sweeping every `ScrollView` +
`.map()` in the app, since two more (Home's Room list, the Chats inbox
list) use the same untuned pattern but were never actually named in this
checklist item's scope.

**Room feed (`app/c/[communityId]/index.tsx`) and chat thread
(`app/chats/[chatId].tsx`):** both already used `FlatList` (with
pagination on the feed via `onEndReached`; the chat thread has none —
see below), just with no rendering-performance props at all. Added
`removeClippedSubviews`, `windowSize`, `maxToRenderPerBatch`, and
`initialNumToRender` to both, sized for what each actually renders: the
feed's rows can carry full-size images/polls, so smaller batches
(`initialNumToRender={4}`, `maxToRenderPerBatch={4}`, `windowSize={7}`);
the chat thread's bubbles are lighter (mostly text), so larger ones
(`initialNumToRender={15}`, `maxToRenderPerBatch={10}`, `windowSize={10}`).
Neither got `getItemLayout` — row height isn't knowable on either list
(post height varies with text length/media/poll presence; message height
varies with text length/media/voice).

**Notifications feed (`app/notifications.tsx`):** this one wasn't just
untuned, it wasn't virtualized at all — a `ScrollView` with three levels
of `.map()` (groups, then each group's items). Rebuilt as a `SectionList`
(React Native's virtualized primitive for exactly this "grouped rows with
headers" shape) rather than flattening groups into a single `FlatList`
with fake header rows — `sections` is a `useMemo` over `items` grouped by
`groupFor()`, `renderSectionHeader` replaces the old inline `<Text
style={styles.groupLabel}>`, and `renderItem` is the same row JSX as
before, just moved out of the nested `.map()`. Same tuning props as
above, sized for this list's density (`initialNumToRender={10}`,
`maxToRenderPerBatch={8}`, `windowSize={9}`).

**Story-ring row** (inside the Room feed screen, the horizontal "Your
story" + active-stories row): also a `ScrollView` + `.map()`, converted
to a horizontal `FlatList` with the "Your story" button moved to
`ListHeaderComponent` and the active stories as `data`. Kept the existing
`storyScroll` wrapper `View` with its hard `height: 92` completely
unchanged — that's the fix for a real Android bug (a horizontal
`ScrollView` not sizing itself to content, see the 2026-09-02 entry and
bug-fix.md #8) that applies just as much to a horizontal `FlatList`,
since `FlatList` renders a `ScrollView` internally on that axis too.
Deliberately skipped `getItemLayout` here even though each item's width
is fixed (64px + a `Spacing[4]` gap) — the list also renders a
`ListHeaderComponent`, and hand-computing every item's scroll offset
around a header's own width adds a fragile magic number that would
silently drift if the header or item styles ever changed, for a list
that in practice only ever holds a handful of items — not a good
trade for this one.

**Explicitly not touched, and why:** Home's Room list
(`app/index.tsx`) and the Chats inbox list (`app/chats/index.tsx`) are
the identical `ScrollView` + `.map()` pattern the three fixes above
replaced, and the 2026-09-10 audit entry did flag both by name — but
neither is one of the four lists this checklist item's own text names
("the feed, chat message lists, notifications feed, and the story-ring
row"). Left alone rather than silently expanding scope; noted here as a
follow-up candidate for whoever picks this up next. Also not touched:
chat message pagination — `fetchMessages(chatId)` loads a whole
conversation's history in one call, no `onEndReached`/cursor, unlike the
Room feed which already paginates via `FEED_PAGE_SIZE`. That's a real
scaling concern for a long-running DM or Room channel, but it's a
data-fetching change (cursor state, a paginated query), not what this
checklist item asks for (windowing an already-fetched list) — flagging
it rather than fixing it under this item's banner.

**Verified:** typecheck and lint clean. Visually re-checked at a mobile
viewport (Expo web + headless Chromium, same approach as the 2026-09-15
small-screen audit): the story row still renders "Your story" plus the
first active story correctly, the Room feed's FAB-clearance fix from
earlier today still holds, and the notifications SectionList renders its
section headers ("This week", "Older") and unread-highlighted rows
correctly, including after scrolling. The chat thread's structural change
was additive props only (no JSX change), and the one open DM available
locally had no seeded messages to screenshot against — lower-risk change,
not independently re-screenshotted.

**Revisit when:** Home's Room list or the Chats inbox list actually shows
symptoms (dropped frames with a large Room count), or when chat/DM
history genuinely needs pagination — don't do either preemptively.

---

## 2026-09-15 — Bones Phase small-screen audit, driven live at 375px

**What happened:** the Bones Phase checklist's small-screen audit item had
sat unstarted since 2026-09-02. Rather than reason about it from the
stylesheets, drove the actual app at a 375px-wide viewport (iPhone-SE
class) — Expo web (`expo start --web`) on a spare port plus a headless
Playwright Chromium session logged in as a seeded test account
(`mara@example.com`), since that's the fastest way to get a real rendered
layout without needing the physical Galaxy A14 for a check that isn't
device-specific (unlike the cold-start/memory/keyboard items further down
this same checklist, which do need the real device and stay untouched).

**Screens checked:** login, signup (redirects when already authenticated,
so effectively covered by login's layout), Home, Discover, Search, Chats,
Notifications, a Room feed (Grit Club), a chat thread with the composer
filled with multi-line text, Room Settings, Create Room, create-post, and
Profile — each screenshotted both at its initial scroll position and
scrolled all the way to the bottom. The two-screenshot approach mattered:
every list screen with a floating tab bar visually "overlaps" whatever's
last on screen *before* scrolling — that's just how an absolutely-
positioned bottom bar looks over content, not a bug, and three separate
screens (Home, Discover, Profile) looked broken in the unscrolled shot but
turned out fine once actually scrolled to the end.

**The one real bug found:** a Room feed short enough to fit within the
viewport (Grit Club, 2 posts) let the floating `PostFab` "+" button
(`components/PostFab.tsx`, 54px, bottom-right, sits `clearance` above the
tab bar) permanently cover the last post's like/comment row — and unlike
the false alarms above, no amount of scrolling cleared it, because the
feed already couldn't scroll any further. Root cause: the feed's
`FlatList` only reserved `clearance` (the tab-bar height) at its bottom,
never accounting for the FAB's own additional height sitting on top of
that. Fixed by exporting `FAB_SIZE` from `PostFab.tsx` and reserving
`clearance + FAB_SIZE + Spacing[3]` at the bottom of
`app/c/[communityId]/index.tsx`'s feed whenever `canPost` is true (i.e.
whenever the FAB actually renders) instead of just `clearance`.

**What held up cleanly, no fix needed:** Discover's category-pill row
being visually cut off at the screen edge is a horizontal `ScrollView`,
not a bug — confirmed in the source before treating it as one. Chats'
row layout (`rowContent` with `flex: 1, minWidth: 0` plus
`numberOfLines={1}` on the title) already handles long names/last-message
previews correctly — this pattern was clearly written with narrow
screens in mind already. Room Settings' category pills wrap onto multiple
lines correctly at 375px; member rows don't truncate or overlap their
Member/Manage controls. create-post's photo/poll option rows fit cleanly.
The chat composer grows to multiple lines without clipping or pushing
other elements off-screen.

**What this pass does not cover:** actual on-device soft-keyboard
behavior (a browser has no real keyboard to collide with) — that's
already handled separately by bug-fix.md #7 (verified on the real Galaxy
A14). System font-scale survival is also out of scope here — that's the
Bones Phase's separate "touch target and accessibility" checklist item,
still not started.

**Verified:** typecheck clean after the `PostFab`/feed-padding fix; the
fix was re-screenshotted at 375px, scrolled to the bottom, confirming the
last post's like/comment row now clears the FAB with visible margin.

**Revisit when:** a screen gains a new floating FAB/action button — reserve
its height in the scrollable content's bottom padding from the start,
the same way this fix does, rather than assuming the tab-bar clearance
alone is enough.

---

## 2026-09-11 — UI consistency audit, part three: corner radius and a real type-scale token

**What happened:** continued the same day's audit into the two pieces the
color pass didn't cover — corner radius and type scale — since "UI
consistency audit" was checked off on the strength of the token *system*
existing, not because every screen had actually been walked. This pass
found two more real, fixable inconsistencies.

**1. Room avatar corner radius didn't match itself.** Create Room and Room
Settings each render their own live avatar preview (`previewAvatar`, an
84×84 box) with a hardcoded `borderRadius: 18` — bespoke inline styles,
not the shared `Avatar` component. Everywhere else a Room's icon renders
*as* `Avatar` with `shape="square"` (Chats list, a Room's own chat/
sub-group list, Profile's Room list), and `Avatar`'s own square formula is
`Math.max(10, size * 0.34)` — 28.6 for an 84px avatar, i.e. `Radius.lg`
almost exactly. So the Room you're actively creating or editing had
visibly tighter, more rectangular corners than the same Room's icon shows
everywhere else. Fixed in both `create-community.tsx` and
`app/c/[communityId]/settings.tsx` (identical duplicated blocks) —
`previewAvatar` now uses `Radius.lg`, and the surrounding `avatarRing`
uses `Radius.lg + 4` to stay concentric with the padding around it (the
original 22-vs-18 pair already encoded a "+4" relationship; that part was
correct, just anchored to the wrong base number).

**2. No shared token for the small uppercase field/section label — real
drift across 11 files.** Labels like "NAME," "DESCRIPTION," "WHO CAN
JOIN," "ROOMS," "POSTS" are each hand-rolled per screen. Actual values
found: `fontSize` 10 (Notifications, Chats list), 11 (7 files — the
majority), 12 (`edit.tsx`, Profile), 12.5 (sub-group creation);
`letterSpacing` 1 (9 files), 0.6 (a Room's own chat/sub-group list), 0.4
(sub-group creation). Separately and more seriously: **9 of those 11
paired `fontWeight: '700'` with `Fonts.body` — the regular-weight font
file — instead of `Fonts.bodyBold`.** `expo-font` registers each weight
Chasien uses as its own distinctly-named family (`Figtree_400Regular` vs
`Figtree_700Bold`); `fontWeight` has nothing to select between under a
family that's only ever one weight, so those 9 labels most likely never
actually rendered bold at all, regardless of matching the intended pixel
size. Only `TabBar.tsx`, `notifications.tsx`, and `create-post.tsx`
correctly used `Fonts.bodyBold`.

**Decision:** asked the user which size should become canonical rather
than picking unilaterally — a design call, not a bug-fix call, since
every option was equally "correct" in isolation. Went with the majority
(`fontSize: 11, letterSpacing: 1`), paired with `Fonts.bodyBold` since
that's unambiguously correct regardless of whether the fontWeight-on-
regular-font issue actually no-ops on every platform or just isn't
reliable — added as `Typography.label` in `theme.ts`, then every one of
the 11 call sites' `label`/`sectionLabel`/`groupLabel` style now spreads
`...Typography.label` instead of repeating the four properties inline.
`TabBar.tsx`'s own label was deliberately left alone — a different role
(tiny text under a bottom-nav icon, already-tuned at 9.5px) that happened
to share `textTransform: 'uppercase'`, not a copy of this one. Settings
and activity's own `sectionLabel` (sentence-case, semibold, no
letter-spacing, ported from Instagram's settings screen) was also left
alone for the same reason — a deliberately different style, not drift.

**Verified:** typecheck and lint clean across all 13 touched files.

**Revisit when:** a future screen needs the same small-caps label role —
reach for `Typography.label`, don't hand-roll a twelfth variant.

---

## 2026-09-11 — UI consistency audit, part two: colors only, and a real bug found by hand

**What happened:** the 2026-09-10 entry below checked "UI consistency
audit" off the Bones Phase checklist on the strength of the theme.ts
redesign — every screen reading from one shared token file counts as
consistency "by construction." That's true for the *system*, but nobody
had actually walked the code looking for places that quietly never
switched over. Doing that turned up real, fixable drift, purely by
`grep`ping for hardcoded hex colors outside `theme.ts` itself:

1. **A leftover pre-Bones-Phase cream, forked into two slightly different
   values, in five places.** `#f6e7d2` was still hardcoded as the letter
   color on every Room/user avatar badge (`Avatar.tsx`, `discover.tsx`,
   `index.tsx`, `search.tsx`) and as Room Settings' custom toggle's "on"
   thumb — plus `Icon.tsx`'s own default `color` fallback had drifted to a
   *different* near-identical hex, `#f2e6d4`, clearly the same color
   re-typed by hand at some point. Fixed by adding a real token,
   `onAccent`, to `ThemeColors` (same fixed value in both Light and Dark,
   since what it sits on — an arbitrary accent/gradient badge — isn't
   theme-driven either), pointing all four real call sites at it, and
   making `Icon`'s `color` prop required instead of carrying a stale
   default — typecheck confirmed every real call site already passes one
   explicitly, so nothing was relying on it.
2. **Two competing "destructive action" reds.** `theme.ts` has a
   dedicated `error` token reserved for exactly this, correctly used for
   error text in 5 screens — but `create-community.tsx`'s "discard this
   Room" button hardcoded its own separate red (`#E5484D`) instead, so it
   never adjusted for Dark mode contrast the way `error` deliberately
   does. Fixed to use `colors.error`.
3. **A real bug, found on the physical device, not re-derived from the
   color values.** Room Settings' custom toggle's *off* thumb
   (`colors.neutral[300]`) turned out to be the exact same composited
   color as its own track (`colors.divider`) in Light mode —
   `rgba(17,17,17,0.12)` over a white screen resolves to precisely the
   same `#E0E0E0` that `neutral[300]` already is — so the circle was
   genuinely invisible while unmuted, and only ever looked right once
   switched on. The user caught this by actually opening the screen after
   fix #1 above changed the *on* thumb and asked to double check it, not
   by anyone re-checking the math. Fixed by making the thumb always
   `colors.bg` regardless of on/off — `bg` and `accent` are always each
   other's inverse in this palette, so a fixed-bg thumb contrasts against
   either track color for free — which also let the now-redundant
   `toggleThumbOn` style and its three conditional call sites be deleted
   outright instead of patched.

**Why this is its own entry:** the code comments written during this pass
already say "see decision-log, 2026-09-10" — but that date's entry below
is about auditing the *checklist*, not about these specific color fixes.
This entry is the one those comments actually mean to point at.

**What this doesn't cover:** spacing, corner-radius, and type-scale
consistency were never audited — only colors. `roadmap.md`'s "UI
consistency audit" line stays checked (the token system genuinely is
consistent by construction), but that's not the same claim as "every
screen's spacing/radius/type was manually walked and found to match" —
nobody's done that pass yet.

**Verified:** typecheck and lint clean throughout. Fix #2 (discard button)
and the bug in #3 (toggle thumb, both on and off states) were visually
confirmed live on the Galaxy A14 after relaunching the app; fix #1's four
`onAccent` call sites were confirmed to render identically to before,
since the token's value was deliberately kept the same as the leftover
literal it replaced.

**Revisit when:** the spacing/radius/type-scale half of this same
checklist item finally gets its own pass — this entry's fixes shouldn't
need re-touching on their own.

---

## 2026-09-10 — Bones Phase checklist audited against the actual code, not assumed

**What happened:** `roadmap.md`'s Bones Phase checklist had sat with every
box unticked since it was written on 2026-09-02, even though several real
commits since then (the black/white/gray theme system, the enlarged tab
bar, filled tab icons, skeleton loaders, unified empty states, haptics —
`73dfa51`, `e576107`, `57a43a6`) were plainly Bones Phase work. Rather than
guess which boxes that covered, each of the nine checklist items was
checked against the actual code — `grep` for the specific mechanisms each
one names, not a skim.

**Findings, one item at a time:**

1. **UI consistency audit — done, scope shifted.** `constants/theme.ts`
   states outright that it replaced `app_reference/`'s single "Organic"
   dark palette with a new black/white/gray Light/Dark system, rather than
   auditing every screen against the *original* tokens and fixing drift
   (the checklist's own wording: "fix drift, don't redesign"). Every
   screen now reads spacing/type/color from that one shared file via
   `useTheme()`, so consistency holds by construction. Checked off anyway
   — the underlying goal (one consistent visual language everywhere) is
   met, just by a different route than planned.
2. **Small-screen audit — not started.** No compact-width testing
   recorded anywhere; nothing in the code branches on screen width beyond
   the existing `MaxContentWidth` cap (which bounds the *wide* end, not
   the narrow one).
3. **List virtualization pass — not started.** `grep`ing for `FlatList`,
   `windowSize`, `removeClippedSubviews`, and `getItemLayout` across
   `mobile/src` turns up exactly two plain, untuned `FlatList`s (the Room
   feed, `app/c/[communityId]/index.tsx`, and the chat thread,
   `app/chats/[chatId].tsx`) and nothing else. Home's Room list, the
   notifications feed, and the story-ring row (the other three lists this
   item names) all render via a plain `ScrollView` + `.map()` — not even
   `FlatList`, let alone a tuned one. `@shopify/flash-list` isn't a
   dependency.
4. **Image loading/caching pass — not started.** Every `expo-image`
   `<Image>` call site sets `contentFit` and nothing else — no
   `cachePolicy`, no `placeholder`/blurhash, no separate thumbnail vs.
   full-resolution variant anywhere in the codebase.
5. **Loading/empty/error states — partial.** `Skeleton`/`EmptyState`
   (`mobile/src/components/`) are real and wired into 5 screens: Home,
   Discover, Search, Notifications, and this Settings screen. Everything
   else that fetches data — Room feed, chat list/thread, post detail,
   story viewer, profile, friends, room settings/subgroups, login/signup —
   still shows a bare `ActivityIndicator` or plain error text, never
   migrated to the shared components.
6. **Animation and transition polish — barely started.** One real,
   deliberate piece: `app/_layout.tsx` sets `animation: 'none'` on the
   four tab-destination screens (Home/Discover/Chats/You) specifically so
   switching tabs doesn't play a stack-push slide — the surrounding
   comment there says as much. Nothing else uses
   `react-native-reanimated` for transitions; the library's only other two
   call sites in the app (`Skeleton`'s shimmer, `story.tsx`'s progress
   bars) predate this phase and aren't transition work.
7. **Cold start time — not started.** No measurement recorded in `docs/`
   anywhere.
8. **Memory profiling — not started.** Same — no profiling session
   recorded.
9. **Touch target and accessibility — barely started.** The tab bar was
   deliberately sized up for tap comfort (`theme.ts`'s own comment on
   `TabBarContentHeight`: "asked for specifically to make the bar easier
   to tap and read for older/less tech-savvy users"). Beyond that,
   `accessibilityLabel` appears exactly 4 times in the whole app (both
   password-visibility toggles, the two story tap zones), and
   `accessibilityRole`/`allowFontScaling`/`maxFontSizeMultiplier` appear
   zero times — no systematic pass has happened.

**Decision:** update `roadmap.md`'s Bones Phase checklist to match this —
tick the UI consistency audit (with a note on the scope change), and
annotate the other eight items inline with **Done/Partial/Barely
started/Not started** and the specific evidence above, rather than leaving
nine identical unchecked boxes that no longer distinguished "untouched"
from "most of the way there."

**Why bother, instead of just ticking boxes as convenient:** this
project's whole verification standard (every phase before this one) is
"check the real thing, don't assume it's done because it compiles or
because related work happened nearby." A checklist that's silently 15%
accurate is worse than one that's honestly still all in progress — it
would have let list virtualization or image caching get skipped entirely
under the assumption "Bones Phase already covered that."

**Revisit when:** each remaining item, as it's actually done — replace its
inline note rather than just flipping the checkbox, so the next audit
doesn't have to re-derive what "partial" meant here.

---

## 2026-09-02 — Insert a "Bones Phase" (UI/UX + mobile performance) ahead of Phase 9

**Decision:** Pause the phase-number sequence after Phase 8 and run an
unnumbered "Bones Phase" — a UI/UX polish and mobile-performance pass
across every screen shipped in Phases 0-8 — before starting Phase 9
(Trust & Safety). Deliberately not renumbered into the sequence (i.e. not
"Phase 9", pushing Trust & Safety to Phase 10 and everything after it up
by one) to avoid touching every cross-reference to Phase 9-13 already
written into `roadmap.md`, `decision-log.md`, and the `docs/phase/*.md`
write-ups.

**Context:** Every phase so far has been "make the feature real," verified
mostly on one physical device (a Galaxy A14) plus a browser. That
verification style has repeatedly caught *functional* bugs but has also
repeatedly caught late-discovered *UX* problems that only showed up under
real use — Phase 7's story viewer needed reworking to group by author and
add real auto-advance progress bars, Phase 8's activity feed needed a
third "Older" bucket the mock never modeled. Nothing so far has been a
dedicated pass across the whole app for visual consistency against
`app_reference/`'s design tokens, small-screen layout, or performance
(list virtualization, image caching, cold start, memory) on the actual
target hardware.

**Why now, ahead of Trust & Safety:** Phase 9 only adds more screens
(report/block flows, mod actions) to audit later; doing the UI/UX and
performance pass now, while the surface area is still Phases 0-8's worth,
is cheaper than doing it after Phase 9 adds more, and a polished app is
also a better one to be manually testing report/block flows in. Phase
10 ("Hardening") already listed two of these items (list virtualization/
image caching, loading/empty/error-state audit) — those moved into Bones
Phase as the actual first pass; Phase 10 keeps a lighter re-verification
of the same items after Phase 9's new screens exist, rather than doing
the work twice.

**What this doesn't change:** the dependency ordering rationale for
Phases 9-13 themselves is untouched — Bones Phase does no new backend or
data-model work, just polishes what Phases 0-8 already built. Phase 9
still starts immediately after.

---

## 2026-09-02 — Real-device bug: a push token belongs to the device, not the account

**What happened:** switching accounts on the same physical phone during
Phase 8 testing (tobi, then mara, both after eve had already registered
on that device) left every subsequent login unable to receive push —
`registerForPushNotifications` threw a silent (caught-and-swallowed)
Postgres `42501`. Root cause: `getExpoPushTokenAsync()` returns the same
token for the same device + app install regardless of which account is
logged in, so a second account's registration hits the *same* row in
`push_tokens` a different account already owns. The plain client
`upsert(..., { onConflict: 'token' })` this used to go through resolves
to an `ON CONFLICT ... DO UPDATE`, and `push_tokens`' RLS policy
(`user_id = auth.uid()`) correctly refuses to let a caller update a row
they don't own — right call for RLS in general, wrong outcome here: the
token genuinely should move to whoever's now logged in on that device.

**Fix:** a narrow `security definer` RPC, `register_push_token(p_token,
p_platform)`, doing the same upsert but as the table owner, using
`auth.uid()` internally rather than a client-supplied user id (so a
caller can only ever claim a token for their own account, not anyone
else's). Same shape as `toggle_post_pin` — bypass RLS for one
specific, narrow write, not by widening the policy itself.

**Also worth remembering:** a brand-new Postgres function isn't visible
to PostgREST until its schema cache reloads — `supabase db reset`
happens to trigger that as a side effect of restarting containers, but
`supabase migration up` (which was used here specifically to apply this
migration *without* wiping live test data again) does not. The RPC call
failed with `PGRST202` ("no matches were found in the schema cache")
until `NOTIFY pgrst, 'reload schema';` was run by hand. Worth remembering
for the next migration applied via `migration up` outside a full reset.

---

## 2026-09-02 — Phase 8 follow-up: a Room's own members weren't notified of new posts/stories at all

**What happened:** real-device testing surfaced a gap the mock's
`NOTIFICATIONS` array never exercised — tobi posted in Grit Club, and
eve (an approved member of the same Room) got nothing. The original
five triggers only ever notified the person a comment/like/mention/pin
was *about*; there was no trigger for "someone posted in a Room you're
in" at all, which reads as a bug the instant a Room has more than one
active, unmuted member.

**Fix:** two more triggers, `notify_on_new_post` (after insert on
`posts`) and `notify_on_new_story` (after insert on `stories`), fanning
out to every approved member except the author — same shape as
`notify_on_join_request`/`notify_on_post_pinned`. Two new
`notification_type` enum values (`new_post`, `new_story`) had to land in
their own migration ahead of the triggers that use them — Postgres
rejects a statement that uses an enum value added earlier in the *same*
transaction, and each migration file is its own transaction, so
splitting them was required, not stylistic. Verified live: tobi posting
in Grit Club now produces a real `new_post` notification for every other
approved member.

**Also confirmed, and worth remembering:** running `supabase db reset`
wipes anything a live test session added through the app itself (a Room
someone joined, a post someone made) back to whatever's in `seed.sql` —
it isn't just a schema-migration tool, it's a full data reset. Eve's
Grit Club membership (joined live during earlier testing, never in
`seed.sql`) disappeared the moment this migration needed a reset to
apply, which is exactly why she stopped getting the mention/like
notifications she'd been getting minutes earlier. Not a bug — but a
reset run mid-session silently discards whatever state the phone had
built up, so it needs calling out to whoever's mid-test when it happens.

---

## 2026-09-02 — Real-device bug: ambiguous `profiles` embed broke the Activity feed

**What happened:** the Activity feed screen showed "Failed to load
activity" the first time it was opened on a real device. `notifications`
has two foreign keys to `profiles` — `user_id` (the recipient) and
`actor_id` (who triggered it) — so `NOTIFICATION_SELECT`'s bare
`profiles(handle, name)` embed was ambiguous and PostgREST rejected the
whole query with `PGRST201`. This is the exact same class of bug
`posts`/`comments` already hit and got documented for back in Phase 4
(two FKs to `profiles`, via `author_id` and `removed_by`) — missed here
because it wasn't caught by typecheck or lint, only by actually opening
the screen. **Fixed** by naming the constraint explicitly
(`profiles!notifications_actor_id_fkey`), verified directly against
PostgREST with the service-role key before trusting the client fix.

**Takeaway, restated because it clearly needs restating:** any new
`select()` embedding `profiles` (or any table reachable via more than
one FK from the same row) needs its constraint named up front, not
discovered the first time a real client hits it.

---

## 2026-09-02 — Phase 8: Notifications, built on a schema Phase 1 already had

**Decision:** Every event type in the mock's `NOTIFICATIONS` array now has
a real trigger and a real push notification: comment replies, @mentions
(in both posts and comments), post likes (aggregated — "nadia and 4
others liked your post," not one row per like), join requests, and
pinned posts. The `notifications` table, its RLS, and the
`notification_type` enum already existed since Phase 1
(`20260813051224_notifications.sql`) — nothing had ever populated them.
This phase is entirely the fan-out: five `security definer` trigger
functions (`20260902100100_notification_triggers.sql`), a
`notify_activity` Database Webhook mirroring the Phase 6 chat-push
pattern exactly (`supabase_functions.http_request` →
`notify-activity` Edge Function → Expo Push API), a grouped Activity
feed screen (`app/notifications.tsx`, ported from
`Notifications.jsx` with a third "Older" bucket added since a real feed
accumulates indefinitely, unlike the mock's static seed data), a
mute-this-Room toggle (`room_memberships.notifications_muted`, checked
once per trigger rather than trusted to every future notification type
independently), and a mods-only pin action (`toggle_post_pin()` RPC).

**Every trigger is `security definer`, the same pattern
`add_owner_membership_on_room_created()` established in Phase 1, for the
same reason: `notifications` has no client INSERT policy at all, by
design — a client-writable notifications table would let anyone spoof a
notification into someone else's feed. `toggle_post_pin()` is a narrow
`security definer` RPC rather than a widened `posts` UPDATE RLS policy
for mods, deliberately: a blanket mod-UPDATE policy would incidentally
also grant mods write access to the soft-delete columns
(`deleted_at`/`removed_by`/`removal_reason`) before Phase 9 (Trust &
Safety) has built any process around using them — unwanted scope creep
smuggled in through a policy meant only for pinning.**

**The mention trigger only ever notifies an actual, currently-approved
member of the Room the mention happened in** — verified live with a fake
handle (correctly skipped) and a real user who exists but isn't a member
of that Room (correctly skipped). Anything looser would leak a Room's
existence and content to someone who was `@`-mentioned but never joined,
which is exactly the cross-Room isolation Phase 1/4 already spent real
effort proving can't happen elsewhere.

**Found and fixed before it could confuse anyone:** `seed.sql` had two
hand-written dummy notification rows left over from Phase 1, with shapes
that didn't match what the real triggers now produce (`post_id`
snake_case instead of the triggers' `postId`, and a `join_request` with
no backing pending membership). Removed both; added one genuine pending
`room_memberships` row instead (rui requesting to join
`sourdough-sunday`, which is `request`-visibility — the seed's other
Rooms are `public`, where a pending row is structurally impossible
since membership there auto-approves instantly).

**What would make us revisit this:** unliking a post doesn't decrement
or remove the aggregated like notification — no such interaction exists
in the mock and it isn't required by the exit condition, but if "unlike"
ever becomes a real gesture, this trigger needs a companion.

---

## 2026-09-02 — Phase 7: Stories, and pg_net turns out to have never actually been a tracked dependency

**Decision:** Stories are real end to end — creation (image or video,
picked from the gallery, never an in-app camera), a per-Room story-ring
row, a full-screen viewer ported from `StoryViewer.jsx`, 24h expiry
enforced by RLS itself (not just client filtering), and an hourly
`pg_cron` job that actually deletes expired media from storage, not just
the row. Two scope cuts from the mock, deliberate and recorded here
rather than silently dropped: no reply-to-story and no like button —
neither is in Phase 7's roadmap checklist, and (same standard as
`PostCard`'s cut controls, Phase 5) a control that doesn't persist
anything is worse than none at all. Both are easy follow-ups later:
replies could become real DMs via the existing `startDm()`, likes could
reuse the posts pattern.

**Two things only surfaced by actually using the feature on a real
device, both fixed the same day.** First: the viewer initially paged
through every active story in the Room as one flat sequence — a faithful
port of the mock's own `STORIES[index]` behavior, which only ever had to
handle one story at a time and never modeled per-author grouping at all.
The instant a second account had an active story during testing, this
was visibly wrong — Tobi's story and Mara's story interleaved into one
sequence instead of "all of Tobi's, then all of Mara's," which is what
every real Stories UI actually does. Reworked to group by author
(`groupByAuthor()` in `story.tsx`), ordered the same way the ring row
itself is (`dedupeStoryAuthors()`, `index.tsx` — same source query,
oldest-first, so the two can't disagree), with `next()`/`prev()` walking
within an author's stories before moving to the next/previous author.

Second: the mock's progress bars were purely decorative — static
widths, nothing moved on its own, tap-to-advance only. Real Stories UIs
auto-advance once a segment fills. Added a fixed `IMAGE_DURATION_MS`
(5s) timer for images, but *not* the same fixed timer for video — a
video's segment now tracks actual playback position via expo-video's
`timeUpdate` event and advances on `playToEnd` instead, so a 3-second
clip and a 30-second one each get their own real length rather than
both being force-fit into 5 seconds or both stuck at a wrong fixed
duration.

**Context worth naming: the `stories` table and its RLS already existed,
untouched, since Phase 1** — that first schema pass explicitly scoped
stories in alongside Rooms/posts and anticipated exactly this phase's
needs (`created_at`/`expires_at` columns, a SELECT policy that already
refuses a row past `expires_at`, INSERT/DELETE policies scoped to the
author). Phase 7's actual net-new work was the `story-media` bucket
(mirrors `post-media`'s design exactly, plus video mime types — the
first feature in this app to accept video at all), the client screens,
and the cleanup mechanism.

**Media type isn't a column.** The existing `media_url text` schema
stores one path, no separate image/video flag; kind is inferred from the
stored file's extension (`.mp4` vs anything else) at read time instead
of adding a column, since the upload path in `lib/stories.ts` already
fully controls what that extension is. Altering an already-applied
Phase 1 migration wasn't considered — this project's convention throughout
has been additive-only migrations, never editing one already run.

**The cleanup mechanism, and a real environment gap it surfaced.**
`pg_cron` + `pg_net` calling the new `cleanup-expired-stories` Edge
Function hourly, same internal-URL/local-anon-key pattern as the
`notify-new-message` webhook (`edge_runtime:8081`, not Kong's external
port — a Postgres-container trigger can't reach the host's port
mapping). Deliberately deletes storage objects *before* the row, not
after: if `storage.remove()` fails, the row is left in place so the next
hourly run retries it, rather than deleting the row first and stranding
a file nothing points at anymore. Verified for real, not just read —
inserted a story backdated 25 hours, invoked the function directly, and
confirmed via a raw `GET` against the storage API that the object came
back `404 NoSuchKey` afterward, not just that the DB row was gone.

While writing this, a fresh `supabase db reset` failed seeding with
`schema "net" does not exist` — turns out `pg_net` was never actually
declared in any tracked migration; it only ever worked because Supabase
CLI's own bootstrap enabled it outside version control, invisibly, since
Phase 6. This migration now explicitly `create extension if not exists
pg_net` itself rather than continuing to depend on that. Also learned
(and worth remembering precisely, since Supabase's own docs describe
`pg_cron` as hosted-platform-only): that description is about the
dashboard's cron *UI*, not the extension — `pg_cron` is present in the
same Postgres image the local CLI stack runs, confirmed directly via
`select * from pg_available_extensions` before writing a single line of
SQL that assumed otherwise.

**One more environment lesson, costly enough to name on its own:** a new
Edge Function isn't picked up by restarting its container. `edge_runtime`
reads its function registry from an environment variable
(`SUPABASE_INTERNAL_FUNCTIONS_CONFIG`) generated once by the CLI at
`supabase start` time, not by scanning the mounted functions directory
live — `docker restart supabase_edge_runtime_chasien` (twice) left the
new function completely unserved despite the directory being correctly
bind-mounted and visible inside the container. Only a full `supabase
stop` + `supabase start` regenerates that registry.

**Revisit when:** never, ideally, for the two environment gaps above —
but if a future local `supabase db reset` fails on a schema that "should"
exist, check whether it was ever actually declared in a tracked
migration before assuming something broke; and if a newly-added Edge
Function doesn't show up in `docker logs`' "Serving functions on..."
list, restart the whole stack, not just the one container.

---

## 2026-09-01 — A third channel-collision bug, fixed for the whole class at once

**Decision:** every `postgres_changes` channel `subscribeToInbox()`,
`subscribeToMessages()`, and `subscribeToReadReceipt()` open
(`mobile/src/lib/chat.ts`) now has a unique numeric suffix appended to its
channel name (`channelSeq`, a module-level counter). `subscribeToTyping()`
deliberately keeps its deterministic `typing:{conversationId}` name — it's
a Broadcast channel, and sender and receiver have to land on the *same*
channel name to rendezvous at all; a postgres_changes channel's name, by
contrast, is just a local handle nothing else needs to match.

**Context:** the same "cannot add `postgres_changes` callbacks... after
`subscribe()`" error from §4.4-adjacent territory in Phase 6 (a duplicate
typing channel, fixed differently) recurred — first for `messages:`
(written off at the time as a Fast-Refresh artifact from an edit landing
mid-session, since a full reload cleared it), then for the new `inbox:`
channel, on a genuine cold start with no edit in flight. That second
occurrence is what proved it wasn't just a Fast-Refresh fluke: React
double-invoking an effect once on mount is normal and expected in dev
builds, and `removeChannel()` is async — so the first invocation's
cleanup can still be tearing a channel down when the second invocation's
`channel()` call asks for one with the *same name*, gets the same
not-yet-removed object back, and its `.on()` call lands on a channel
that's already had `.subscribe()` called on it once.

**Why fix the whole class instead of just `subscribeToInbox`:** the
other two hadn't visibly failed yet, but shared the identical shape —
nothing about the race is specific to which table or filter a channel
listens to. Waiting for each one to fail on its own schedule (chat's read
receipts, or a screen that mounts twice in quick succession some other
way) would mean re-deriving the same diagnosis three separate times.
Making collision structurally impossible — a unique name every call —
is simpler than getting the async cleanup timing provably right, and
costs nothing: the name is never read back by anything, only used once
to register the channel with the client.

**Revisit when:** never, ideally — but if a *new* one-shot
`.channel(name).on(...).subscribe()` postgres_changes helper gets added
anywhere in this codebase later, give it the same unique-suffix pattern
from the start rather than waiting to rediscover this.

---

## 2026-09-01 — First real Android device verification: two real bugs, plus a corrected assumption about Android push

**Decision:** three fixes, all found by running the app on a real physical
Android phone (a Galaxy A14, via USB + `adb reverse`) for the first time —
every phase through 6 had only ever been verified on web or in the
emulator, and Phase 6's own "what was not covered" section flagged native
device testing as the remaining gap. Fixed together:

1. `fetchMyRooms()` and `fetchMyMembershipMap()` (`mobile/src/lib/rooms.ts`)
   now explicitly filter `.eq('user_id', userId)` instead of relying on
   RLS alone to scope results to the caller's own memberships.
2. The Chats list screen now also holds a live `messages` INSERT
   subscription (`subscribeToInbox()`, new in `mobile/src/lib/chat.ts`),
   not just a `useFocusEffect` re-fetch.
3. `mobile/app.json` gained `android.googleServicesFile`, pointing at a
   new `mobile/google-services.json` (a real Firebase project, package
   name `com.thenujacode.chasien`) — see below.

**Bug 1 — a Room with more than one approved member broke its own list
UI.** The 2026-08-14 "members can see each other" RLS widening (see that
entry below) means an approved member's `room_memberships` SELECT now
also returns *other* approved members' rows for any shared Room, not just
their own — a correct, deliberate change for the member-list/MOD-badge
feature it was built for. But `fetchMyRooms()` and
`fetchMyMembershipMap()` were both written under the older, narrower RLS
shape and never scoped by `user_id` themselves, so on a real seeded Room
with multiple members they silently returned one row per member, not one
row per Room — a live React "two children with the same key" error on
the home screen's Room list, and, more seriously, silently wrong
role/join_state data in `fetchMyMembershipMap()`'s map (whichever
member's row happened to load last would overwrite the caller's own).
Neither of the other two `room_memberships` queries in the codebase
(`fetchRoomMembers()`, and the MOD-badge lookup in `posts.ts`) share this
bug — both are intentionally fetching *every* member of a Room, not just
the caller's own memberships, so they were never relying on RLS to do
that narrowing in the first place. Verified by grepping every
`room_memberships` call site rather than assuming these were the only
two.

**Bug 2 — the Chats list never had a realtime subscription, only the
individual conversation view did.** Sending a message showed up live
inside an open conversation (Phase 6's own subscription, unchanged), but
the Chats list's preview text, ordering, and unread badge only updated
when the screen re-focused — surfaced by the user testing on a real
device while switching between the list and a conversation, something
web-based two-account testing hadn't specifically exercised. Not a
regression; `chats/index.tsx` never had a live subscription to begin
with. Fixed by adding one unfiltered `messages` INSERT subscription
(`subscribeToInbox()`), RLS-gated the same way `subscribeToMessages()`
already documents itself as being, triggering a full inbox re-fetch
rather than patching one row — a single new message can change both the
preview text and the sort order at once, so a full re-fetch was simpler
and no more expensive than reasoning about a correct partial update.

**Bug 3 (a correction) — Android push notifications need Firebase/FCM
configured even for a dev-client build, not just a standalone/production
one.** The 2026-08-15 entry below states "Expo's own infrastructure
handles delivery to Expo Go and dev builds without it [FCM]" — that
turns out to be wrong, at least for the current SDK/EAS/Google Play
Services generation. `push_tokens` had zero rows after logging in on the
real device; logcat showed `FirebaseApp: Default FirebaseApp failed to
initialize because no default options were found` at every app launch,
because there was no `google-services.json` in the native project at
all. Android push fundamentally routes through FCM regardless of build
type — a dev-client build still needs its own Firebase project. Fixed by
creating one (free tier), adding its `google-services.json` to
`app.json`'s `android.googleServicesFile`, and re-running
`npx expo prebuild --clean` so the Google Services Gradle plugin actually
gets applied to the regenerated `android/` project. Confirmed working:
`FirebaseApp initialization successful` in logcat, and a real
`ExponentPushToken[...]` row appeared in `push_tokens` on next login —
neither happened before this fix, both did immediately after.

**Why bundle three unrelated-looking things in one entry:** all three
were found in the same single session of doing the thing this project's
own standard has called for since Phase 1 — running the real app, on
real hardware, and not assuming a feature works because its code looks
right. None would have been caught by `tsc`/lint, and two of the three
are the same category already named in this file more than once: correct
-looking code whose failure mode only exists at a boundary this project
hadn't actually crossed yet (RLS's widened-but-still-implicit scoping;
Expo Go/dev-client vs. standalone build assumptions about Android's push
plumbing).

**Revisit when:** never, ideally, for bugs 1 and 2.

**Update, same day — bug 3's actual full fix.** Confirmed the prediction
above: token registration alone wasn't enough. The webhook's own response
(readable from `net._http_response`, the same pg_net table Phase 6's
verification used to check the send side without a device) showed every
attempt failing identically even after `google-services.json` was in
place: `"Unable to retrieve the FCM server key for the recipient's app."
"error":"InvalidCredentials"`. Expo's push relay needs a Firebase
**service account key** uploaded to the EAS project, separately from the
client-side `google-services.json` — generated from the same Firebase
project (Project Settings → Service Accounts → Generate new private
key), a real secret, gitignored (`*.jks` already covered keystores;
service-account JSON was never added to the repo at all).

Uploading it wasn't the whole fix either. The Expo dashboard's Android
credentials setup has **two visually similar but functionally different
slots**: "FCM V1 service account key" (what push delivery actually
reads) and "Google service account key for EAS Submit" (Play Console API
access, for uploading builds — unrelated to push). The same downloaded
key was accepted without complaint in the wrong slot, so the credential
existed, looked configured, and did nothing — the error message stayed
character-for-character identical before and after, which is what made
this worth spelling out rather than assuming "uploaded" meant "in the
right place." Moving it to the correct slot fixed it immediately —
verified by inserting a message directly and watching the same
`net._http_response` row flip from `InvalidCredentials` to
`{"status":"ok","id":"..."}`, then confirming a real notification banner
on the backgrounded/locked phone.

One more real hazard surfaced along the way, worth naming since it looks
identical to a credentials problem: pg_net's webhook call has its own
5-second timeout, independent of whatever the Edge Function or Expo's
API do. Under this session's heavy memory pressure (see
`docs/running-locally.md` gotcha #8), one attempt timed out
(`net._http_response.timed_out = true`) purely from system load, with a
`content`/`status_code` of null — easy to misread as "still pending"
rather than "already failed," and easy to misdiagnose as a credentials
regression if retried without checking `timed_out` specifically.

**Also needed, not part of push at all:** the Expo dashboard's Android
credentials wizard requires an upload keystore before it will accept
anything else, even though a keystore has nothing to do with push
notifications — generated one (`mobile/chasien-upload-keystore.jks`,
gitignored) with `keytool` to get past that screen. It's a real signing
key, not a throwaway, so it can legitimately become the actual Play
Store upload key whenever Phase 12 (store submission) needs one, rather
than being regenerated later.

**Revisit when:** never, ideally — but if a future push-delivery error
looks identical before and after a fix that should have worked, check
which of the dashboard's two similarly-named credential slots it
actually landed in before assuming the credential itself is wrong.

---

## 2026-08-31 — Expo Go can't do push at all since SDK 53; switched to dev-client builds

**Decision:** `mobile/src/lib/push.ts` no longer imports `expo-notifications`
statically anywhere — every use is a dynamic `import('expo-notifications')`,
guarded by a new `isExpoGo` check (`Constants.appOwnership ===
AppOwnership.Expo`) that short-circuits to a silent no-op (`null` /
`() => {}`) before that import ever runs. `mobile/app.json` gained the EAS
project id (`extra.eas.projectId`, `owner: "thenujacode"`) the 2026-08-15
entry below left pending, plus a real Android `package` name and the
`RECORD_AUDIO`/`MODIFY_AUDIO_SETTINGS`/`FOREGROUND_SERVICE*` permissions
Phase 6's voice messages need. `expo-dev-client` was added, and
`package.json`'s `android`/`ios` scripts switched from `expo start
--android/--ios` (Expo Go) to `expo run:android`/`expo run:ios`
(development build).

**Context:** the user completed the EAS project setup this entry's
2026-08-15 predecessor was waiting on. Re-testing push in Expo Go on a real
Android emulator surfaced a harder failure than expected: as of Expo SDK
53, the shared Expo Go client can no longer load `expo-notifications` at
all — not just refuse to mint a push token, but throw on the bare `import`
itself, before any of this file's own guards had a chance to run,
crashing the whole app at launch rather than just push registration.

**Why a dev-client build instead of working around it in Expo Go:** there
is no workaround — the restriction is in the shared Expo Go client binary
itself, not anything this app's code controls, and it does not apply to a
development build (`expo-dev-client`), which bundles the app's own native
modules instead of relying on Expo Go's fixed set. Since Phase 6 already
needs real push delivery verified, and that now requires a dev-client
build regardless, switching the `android`/`ios` scripts to `expo
run:android`/`expo run:ios` was the natural point to make that change,
rather than keeping Expo Go as the default and special-casing dev builds
only for push testing.

**Revisit when:** never, ideally — Expo Go's capabilities are Expo's to
change again without warning, so if a future SDK bump reintroduces a
crash-on-import somewhere else, check whether it's the same
shared-client restriction before assuming it's a regression in this code.

---

## 2026-08-15 — Push notifications need an EAS project id; that's a separate question from Firebase/FCM

**Decision:** built and verified the send side of push (Database Webhook
→ `notify-new-message` Edge Function → Expo Push API) against Expo Go
now, deferring Firebase/FCM setup to whenever a production Android build
happens. `registerForPushNotifications()` (`mobile/src/lib/push.ts`)
returns `null` and does nothing further if no EAS project id is
configured, rather than throwing.

**Context:** two genuinely separate setup questions came up while wiring
Phase 6's push notifications, and conflating them would have blocked or
over-scoped the work. Both were put to the user directly rather than
assumed.

**Why they're separate:** `Notifications.getExpoPushTokenAsync()`
requires a real EAS project id to mint a token at all — there is no way
around this, even just to test in Expo Go, since Expo's push service
needs a project to route through. Firebase/FCM, by contrast, only
matters once there's a *standalone/production* Android build; Expo's own
infrastructure handles delivery to Expo Go and dev builds without it.
So the EAS project id is required immediately; FCM is not.

**Where this stands:** the user chose to set up an EAS project
(`eas login`/`eas init`, free, tied to their own Expo account) but hadn't
completed that step as of this phase's write-up — `app.json` has no
`extra.eas.projectId` and no `eas.json` exists yet. Everything up to
that point (the webhook, the Edge Function, the push_tokens table and its
RLS, the client registration code) is built and verified independently;
actual device delivery is the one piece of Phase 6 still pending on the
user completing that one-time step.

**Revisit when:** the EAS project is set up, to verify actual push
delivery end to end on a real device; separately, whenever a production
Android build is first needed, to add Firebase/FCM.

---

## 2026-08-15 — The RETURNING/RLS-timing bug, recurring a third time, now in `start_dm()`

**Decision:** widened `conversations`' SELECT policy so a DM's own two
participants (`dm_user_a`/`dm_user_b`) can always see it, independent of
whether their `conversation_participants` rows exist yet
(`20260815021051_dm_participants_can_always_see_own_dm.sql`).

**Context:** every call to the new `start_dm()` RPC failed with `new row
violates row-level security policy for table conversations`. This is the
identical failure shape documented in the 2026-08-14 entry below ("Three
real bugs found verifying Phase 4," bug 2): `.insert(...).select()`
re-checks the SELECT policy on the just-inserted row within the same
statement, and the only path to seeing a DM was via
`conversation_participants` — populated by an `AFTER INSERT` trigger
whose own insert that same-statement recheck doesn't see yet.
Reproduced with the table's other INSERT policy temporarily dropped, to
rule out a multi-policy interaction, before concluding it was this alone.

**Why this is worth its own entry rather than just citing the old one:**
the fix from Phase 4 was already written down, in this exact file, with
the general shape of the bug spelled out — and it still cost real
debugging time to re-recognize three phases later, in a different table,
under a different symptom. The actionable lesson isn't "widen the
policy" (that was already known); it's to recognize `new row violates
row-level security policy` immediately following an
`INSERT ... RETURNING`-shaped call behind an `AFTER INSERT` trigger as
this specific, nameable failure the moment it appears, not after
re-deriving it from scratch. Fixed the same way both times: widen the
policy so the row's obvious rightful viewer can always see it, not
restructure the client into extra round trips to dodge the timing.

**Revisit when:** never, ideally — but if a future RPC creates a row
whose visibility depends on an `AFTER INSERT` trigger's own side effects
and then immediately `.select()`s it back, check this exact failure mode
first.

---

## 2026-08-15 — Chat runs on the same Supabase-Storage-now pattern as Phase 5, sharing its upload code

**Decision:** Phase 6's chat image/voice attachments use a new private
`message-media` bucket, scoped by `conversation_id` (via
`conversation_participants`) rather than by Room, since a DM has no
`room_id`. The compress/upload/sign logic itself moved out of Phase 5's
`lib/media.ts` into a new shared `lib/mediaUtils.ts`; `lib/media.ts`
(post images) and the new `lib/messageMedia.ts` (chat attachments) are
now both thin wrappers over the same internals.

**Context:** the Phase 5 entry below already decided media stays on
Supabase Storage, not R2, until Phase 11, behind a one-file seam. Phase 6
needed the identical shape — private bucket, signed reads, no `::uuid`
cast on attacker-controlled storage path segments, ownership checked
from the path — for chat attachments. Writing that RLS from scratch
surfaced that exact casting mistake again in a first draft (caught in
self-review before applying the migration, not by a failed test): a
malformed path segment cast to `uuid` raises a hard error instead of
cleanly denying, so the *known* column must be the one cast to text, not
the attacker-controlled segment cast the other way.

**Why extract shared code now instead of copy-pasting Phase 5's
`media.ts`:** the random-filename scheme, resize/JPEG-compress step, and
batched signed-URL minting are genuinely identical regardless of which
bucket a caller writes to — only the bucket name and the calling
convention differ. Copy-pasting them would have meant the next bug found
in that logic needing the same fix applied twice, correctly, in two
files that look almost but not quite alike. `lib/mediaUtils.ts` exists so
there's one place for that logic to be correct in.

**Revisit when:** Phase 11's R2 swap — both `lib/media.ts` and
`lib/messageMedia.ts` still only need their own thin wrapper updated,
same as the original one-file-seam decision anticipated.

---

## 2026-08-14 — Media runs on Supabase Storage until Phase 11, behind a one-file seam

**Decision:** Phase 5's post images upload to a private **Supabase
Storage** bucket, not Cloudflare R2. All of it sits behind
`mobile/src/lib/media.ts`, whose only exported surface is
`uploadPostImage()` / `signMediaUrls()`, so the eventual R2 swap is a
change to that file rather than to every screen.

**Context:** `architecture.md` picks R2 for media and the reasoning
holds — zero egress fees are the biggest cost lever as image volume
grows. But R2 has no local emulator and requires real credentials on a
real Cloudflare account. Adopting it now would have made Phase 5 the
first phase that could not be verified against the live local stack,
which is the standard every phase since Phase 1 has been held to.

**Why not just defer images entirely:** the phase's exit condition is
"a post with an image and a poll round-trips," so cutting images would
have gutted it. Supabase Storage already ships in the local stack, so
the whole path — pick, compress, upload, sign, render — is genuinely
verifiable today.

**What we considered instead:** provisioning R2 immediately (rejected:
needs credentials from the user, and the upload path could not be
verified locally) and text-only posts (rejected: doesn't meet the exit
condition). Phase 11's checklist already read "Cloudflare R2 bucket
provisioned for real, if Phase 5 hadn't already needed one," so
deferring was anticipated rather than improvised.

**Revisit when:** Phase 11 stands up the hosted backend. The seam keeps
that work confined to `lib/media.ts` plus a signed-upload endpoint.

**One thing deliberately not deferred:** the bucket is **private**, read
through short-lived signed URLs, rather than public. Public would have
been simpler but would quietly undo the guarantee Phases 1 and 4 spent
real effort proving — that a non-member cannot see a Room's content —
for exactly the content most likely to get forwarded around. Verified as
a negative test: a non-member can neither sign, download, nor publicly
fetch another Room's image.

---

## 2026-08-14 — Approved Room members can now see each other; the MOD badge was dead UI

**Decision:** added a third SELECT policy on `room_memberships`
(`20260814073649_members_can_see_each_other.sql`): an approved member of
a Room can read the other **approved** membership rows in that Room.

**Context:** the mock puts a MOD badge on posts, and Phase 5 ported it.
Doing so exposed that Phase 1 made `room_memberships` readable exactly
two ways — your own row, or every row if you're a moderator. So the only
people who could see who the moderators were *were* the moderators. The
badge rendered for practically nobody.

**Why widen it rather than drop the badge:** knowing who runs a Room
you're already in is ordinary, expected behaviour for a community app,
and the same visibility is needed for member lists and for Phase 6's
chat participant display. Dropping the badge would have fixed the
symptom and left the gap for the next phase to rediscover.

**Scope, deliberately narrow.** `pending` rows stay mod-only, so who
asked to join and was declined is not Room-wide gossip; `invited` rows
stay hidden, so an unaccepted invite isn't advertised; and non-members
gain nothing, since `is_room_member()` is false for them — Phase 4's
isolation guarantee is untouched. All of those were checked as explicit
negative tests, not inferred from reading the policy.

**Revisit when:** a Room ever needs a genuinely anonymous membership
mode, which nothing in the product currently calls for.

---

## 2026-08-14 — Three real bugs found verifying Phase 4, all in the parts static analysis can't see

**Decision:** three fixes, all shipped together after live verification with two
real accounts found them:

1. `service_role` had zero table grants (new migration
   `20260814044514_service_role_grants.sql`, mirroring the `authenticated`
   grant already in `20260813073524_grants.sql`).
2. `rooms`' SELECT policy now also admits a room's own creator
   unconditionally (new migration
   `20260814044612_room_creator_can_always_see_own_room.sql`), not just
   public/request visibility or an existing `room_memberships` row.
3. `fetchRoomMembers()` (`mobile/src/lib/rooms.ts`) now embeds
   `profiles!room_memberships_user_id_fkey(handle, name)` instead of a bare
   `profiles(handle, name)`.

**Context:** the `room-membership` Edge Function (join/approve/invite/
role-change) and the Room Settings member list both typechecked and linted
clean, then failed on nearly every live action when actually exercised
end to end with two accounts — 5 of 7 test scenarios failed on the first
verification pass.

**Bug 1 — service_role has BYPASSRLS, not automatic table grants.** Every
`room-membership` action uses a service-role client specifically because
`room_memberships` has zero client write policies by design (Phase 1) —
but BYPASSRLS only skips *row-level security policy* checks, a completely
separate Postgres layer from ordinary table-level GRANTs, which are still
enforced regardless. `service_role` was never granted anything on
`public` — the same exact bug `20260813073524_grants.sql` fixed for
`authenticated` during Phase 1, just undiscovered for a different role
until an Edge Function actually ran against a live database. Surfaced as
misleading 404s ("Room not found") on join/approve/invite/role-change,
since the handlers treat any query failure as "not found" rather than
distinguishing a privilege error.

**Bug 2 — INSERT...RETURNING re-checks the SELECT policy in the same
statement a trigger populates.** Creating an invite-only Room failed with
`42501` every time, only for `invite` visibility. The owner's
`room_memberships` row (which the original SELECT policy needed to admit
the room to its own creator) is created by an AFTER INSERT trigger
(`add_owner_membership_on_room_created`, Phase 1) — but
`.insert(...).select().single()` (`createRoom()`,
`mobile/src/lib/rooms.ts`) asks Postgres to also evaluate the SELECT
policy on the newly-inserted row as part of the same statement, and that
recheck didn't see the trigger's own insert. Public/request rooms never
hit this, since their SELECT policy already admits any authenticated
user unconditionally. Fixed at the policy level, not by restructuring the
client into two round trips — a room's creator being unable to see their
own room even transiently was the actual bug, and "always visible to your
own creator" is a correct policy on its own merits, independent of this
specific timing quirk.

**Bug 3 — `room_memberships` has two foreign keys to `profiles`.**
`user_id` and `invited_by` both reference `profiles(id)`, so PostgREST's
implicit embedding (`profiles(handle, name)`) can't tell which
relationship to follow and rejects the query outright (`PGRST201`) for
every room, regardless of data — this made Room Settings' "Requests to
join" and "Roles" sections permanently unable to load. Naming the
specific foreign key constraint in the embed
(`profiles!room_memberships_user_id_fkey(...)`) resolves the ambiguity.

**Why this is worth restating precisely:** none of the three would have
been caught by `tsc --noEmit` or `expo lint`, both of which passed clean
immediately before and after. All three are the same category of thing —
correct-looking code whose failure mode only exists at the boundary
between two systems (Postgres privileges vs. RLS; a trigger vs. the
statement that fired it; a foreign key vs. PostgREST's embedding
inference) — which is exactly what this project's phase-by-phase
verification standard (docs/roadmap.md) exists to catch.

---

## 2026-08-14 — Added an explicit "Production backend & real email" phase

**Decision:** inserted a new Phase 11 in `docs/roadmap.md` — create a
hosted (free-tier) Supabase project, run every migration against it,
wire up a real SMTP provider for Auth emails, and re-verify the full
auth flow against that hosted project specifically. The former Phase
11 (Store submission prep) and Phase 12 (Beta & post-launch) shifted to
12 and 13.

**Context:** asked directly what phase real accounts with real email
delivery and Room creation would actually work by. Room creation has a
clear answer (Phase 4). Real email didn't: every phase through 10 only
ever gets verified against `supabase start` — a local Docker stack on
one machine, with confirmation emails intercepted by a local fake inbox
(Mailpit) instead of delivered anywhere. Nothing in the roadmap said
when that changes, even though later phases quietly assume it already
has — Phase 12 (old 11)'s "TestFlight / Internal testing track with a
small real beta group" cannot work against a backend only this laptop
can reach.

**Why its own phase instead of folding into Store submission prep:**
the two are genuinely different kinds of work — this one is "the
backend works for a stranger" (free, no store involvement), the other
is "the packaging and store accounts are ready" (the first phase that
spends real money). Keeping them separate means a hosted backend with
real email doesn't have to wait on a $99 developer account decision to
get started, and store prep doesn't silently inherit an unverified
backend as a hidden dependency.

---

## 2026-08-13 — Dropped the web-specific `Fonts` CSS-var indirection; it never matched the loaded font names

**Decision:** `constants/theme.ts`'s `Fonts` export is no longer
`Platform.select`-split. It's one plain object (`Caprasimo_400Regular`,
`Figtree_400Regular`, etc.) used on every platform, and
`global.css`/`--font-heading`/`--font-body` are deleted.

**Context:** found in the same live-verification pass as the entries
above — on web, the brand heading rendered in the fallback serif, not
Caprasimo. `Fonts.heading` on web resolved to `var(--font-heading)`,
defined in `global.css` (written in Phase 0, before any real font-loading
existed) as `'Caprasimo', ui-serif, Georgia, serif`. But `useFonts()` in
`app/_layout.tsx` (added this phase) registers the loaded webfont under
the exact object key passed to it — `'Caprasimo_400Regular'` — on every
platform, web included. `'Caprasimo'` was never a font that existed
anywhere, so the CSS var fell through its own fallback chain every time.
`global.css`'s vars had no other consumer, so there was nothing to
preserve by keeping the indirection instead of just removing it.

---

## 2026-08-13 — Correction: the web SecureStore fallback collided with AsyncStorage's own key

**Decision:** the web branch of `LargeSecureStore` now stores its AES key
under `` `${key}-secure-store-key` `` in `localStorage`, not `key` itself.

**Context:** re-verifying the entry below (same session) by actually
logging in on web again surfaced a second, self-inflicted bug: writing the
encryption key to `localStorage.setItem(key, ...)` used the *same* key
`AsyncStorage.setItem(key, encrypted)` writes to two lines later —
`@react-native-async-storage/async-storage`'s web backend is a thin
wrapper directly over `localStorage` with no prefix of its own. The second
write silently clobbered the first, destroying the encryption key the
instant it was used. Any later reload tried to decrypt the session using
the leftover ciphertext as if it were the key, throwing `invalid key size`
from `aes-js` and blanking the whole app behind Expo's uncaught-error
overlay — worse than the original crash, since it now happened on almost
every reload instead of only on web login.

**Why this is left in this file rather than just fixed silently:** this
phase's own standard is "verify by hand, don't assume it compiles" — the
first fix passed typecheck and lint clean and still shipped a crash: a
useful reminder that a same-tick key collision like this needs an actual
runtime run to catch, not static analysis.

---

## 2026-08-13 — LargeSecureStore crashed on web; given a web fallback rather than left broken

**Decision:** `LargeSecureStore` (mobile/src/lib/supabase.ts) now branches on
`Platform.OS === 'web'`, storing its AES encryption key in `localStorage`
instead of calling `expo-secure-store` there. Everything else — the
AsyncStorage-held ciphertext, the encryption itself — is unchanged.

**Context:** found while verifying Phase 3's new navigation by actually
driving the app in a browser (`expo start --web`) — the same "run it, don't
assume it compiles" standard every phase so far has used. Login crashed
immediately with `ExpoSecureStore.default.setValueWithKeyAsync is not a
function`: `expo-secure-store` has no web implementation at all (there's no
Keychain/Keystore equivalent in a browser), and `LargeSecureStore` had no
web branch, so every call there threw. This blocked verifying every
authenticated screen — not just the ones Phase 3 added.

**Why fix it here instead of just noting it as a known gap:** Chasien ships
mobile-only (see "Zero-budget stack finalized" below), so this was never a
production security concern — but `web.output` is deliberately kept
buildable for local dev (see the "Phase 2 web output" entry below), and a
dev target that can't even log in isn't useful. `localStorage` is no more
or less secure than the plaintext AsyncStorage-on-web this pattern was
built to avoid on *native* — web was never the protected target, so this
doesn't weaken anything the original design was actually defending.

---

## 2026-08-13 — Three real bugs found verifying Phase 2, none of them where expected

**Decision:** switched `mobile/app.json`'s `web.output` from `static` to
`single`; fixed two assertions in the auth verification script itself
(not the app) that were producing false failures.

**Context:** `expo export --platform web` failed outright —
`ReferenceError: window is not defined` — inside the new auth code.
Separately, a first pass at verifying auth server-side produced 5 "FAIL"
results out of 14 checks.

**Bug 1 — real, in app config:** Expo Router's default web output
(`static`) pre-renders every route to HTML using Node.js at build time,
which has no `window`/DOM. `LargeSecureStore` (and `AsyncStorage`'s web
implementation under it) assumes a browser. Chasien is a mobile app
first — there's nothing behind a login gate worth statically
pre-rendering for SEO anyway — so `single` (plain SPA, everything
rendered client-side, no Node-side pass) is the correct mode, not a
workaround.

**Bug 2 — not a bug, a wrong assertion:** the verification script
asserted a freshly created account's profile query returned exactly one
row. It returned eight — every profile in the seed data, because
`profiles` is readable by any authenticated user by design (Phase 1,
deliberately: handles need to be visible for Discover/Search/authorship
to work at all). The trigger had, in fact, worked correctly; the test
asked the wrong question. Fixed by filtering the query to the specific
handle under test instead of counting all rows.

**Bug 3 — not a bug, a flawed tampering method:** a "tampered token"
test flipped the last character of a JWT signature's base64url encoding
and got back a 200 (looked, briefly, like signature verification wasn't
being checked at all — which would be a severe, well-known-by-now
Supabase vulnerability, and so an extremely unlikely explanation on its
own). The actual cause: the last character of a base64url segment can
encode partly-unused padding bits depending on the encoded length modulo
3, so flipping it doesn't always change the decoded bytes. Fixed by
flipping a character in the *middle* of the payload and, separately, the
middle of the signature — both correctly rejected with 401 once the test
was actually testing what it claimed to.

**Why this is worth recording, not just fixing quietly:** two of these
three "bugs" were in the verification code, not the system — worth
naming precisely which, since silently patching a test until it passes
is how false confidence happens. The instinct that mattered here wasn't
"trust the first result," it was "an alarming result needs a more
alarming explanation to actually be believed" — a 200 where a 401 was
expected demands checking the test before writing up a vulnerability
that, on reflection, was implausible.

---

## 2026-08-13 — Phase 2: session storage, email confirmation, and scope cuts

**Decision:** sessions are stored via a `LargeSecureStore` (AES-256-CTR
encrypted blob in AsyncStorage, key in `expo-secure-store`/Keychain-
Keystore) — Supabase's own documented pattern for Expo, reproduced from
their docs rather than improvised. Email confirmation is required before
login (`enable_confirmations = true`, was `false` by default). Apple/
Google sign-in buttons and the "Forgot password?" link from the mock are
left out of the real screens — neither has a backend yet, and a button
that does nothing on tap is worse than not showing it.

**Context:** Phase 2's stated goal is "real accounts, sessions that don't
leak" — explicitly named by the user as the most security-sensitive
phase so far, since it's the first one handling real user credentials
rather than just data shape.

**Why `LargeSecureStore` specifically:** plain `expo-secure-store` caps
individual values around 2048 bytes, which a full Supabase session
(access token + refresh token + user object, one JSON blob) can exceed.
Plain `AsyncStorage` has no such cap but stores plaintext — exactly what
"not AsyncStorage in plaintext" (docs/roadmap.md Phase 2) rules out. The
hybrid — a fresh AES key per write, held in SecureStore; the ciphertext,
unreadable without that key, held in AsyncStorage — gets both: no size
ceiling, and nothing sensitive sitting in plaintext even if the device's
storage were read directly. Verified this actually round-trips (and that
tampering/wrong-key attempts don't recover the original) with a
standalone Node script exercising the exact same AES logic — see
docs/phase/phase02.md §4.

**Why email confirmation on:** prevents signing up with an email address
you don't control — a real account-security property, not just UX
polish, and directly in scope given the "involves user data" framing.
Locally, confirmation links land in Mailpit
(`http://127.0.0.1:54324`), not a real inbox — reachable without SMTP.

**Scope deliberately cut, not silently dropped:** the mock's Login
screen shows Apple/Google buttons and a password-reset link; SignUp
shows a "2 of 3" step indicator implying a 3-step wizard whose other two
steps don't exist anywhere in the mock. None of this is built yet:
OAuth needs a registered provider app (real cost/setup, out of scope for
zero-budget Phase 2); password reset needs a deep-link-handling screen;
the exact 3-step wizard has nothing to port for two of its three steps.
A single functional screen (email, handle, display name, password,
agree-to-guidelines) covers the same fields the mock actually specifies,
without shipping UI that does nothing when tapped.

**Revisit when:** Phase 3 (App shell), if the multi-step wizard specifically
is wanted for polish; whenever OAuth or password reset actually get
planned, matching the roadmap's own "plan Sign in with Apple, don't build
yet" note.

---

## 2026-08-13 — Two real bugs found by actually running Phase 1's migrations

**Decision:** added `supabase/migrations/20260813073524_grants.sql`
(table-level `GRANT`s to `authenticated`, missing entirely before this)
and replaced a self-referential `EXISTS` subquery on
`conversation_participants` with a `security definer` helper function
(`is_conversation_participant`), matching the pattern already used for
every room-membership check.

**Context:** `docs/roadmap.md`'s Phase 1 exit condition says "verify this
by hand, don't assume the policy is correct because it compiles." Taken
literally: after `supabase start` finally applied all 8 migrations
cleanly, every RLS-simulated query (`SET ROLE authenticated; SET
request.jwt.claims ...`) failed immediately with `permission denied for
table X` — not an RLS rejection, a plain missing `GRANT`. Postgres checks
ordinary table privileges *before* RLS policies are ever evaluated; a
table can have flawless policies and still deny everyone, because nothing
granted the `authenticated` role permission to touch the table at all.
Separately, `conversation_participants`'s "see other participants in my
conversations" policy — the one place a self-referential `EXISTS` against
its own table got used instead of a helper function — failed with
`infinite recursion detected in policy`: RLS on the inner subquery's scan
of the same table re-triggers the same policy, which scans the table
again, and Postgres detects the cycle rather than looping forever.

**Why this matters beyond the immediate fix:** every other membership/
moderator check in the schema already went through a `security definer`
SQL function (`is_room_member`, `is_room_moderator`, `is_room_owner`) —
not because recursion was anticipated there, but because it was the
natural way to avoid repeating the same subquery a dozen times. That
habit happened to also be the fix for a bug that only showed up in the
one place a check was written inline instead. Consistency turned out to
double as a defense.

**Revisit when:** never, ideally — but if a future table's RLS policy
needs to reference rows in its own table, use a `security definer` helper
from the start rather than an inline self-join, now that the failure mode
is known rather than theoretical.

---

## 2026-08-13 — Correction: partial unique indexes can't be deferrable constraints

**Decision:** `one_owner_per_room` (identity_and_rooms migration) is a
plain partial unique index, not a deferrable constraint. Ownership
transfer must demote the old owner before promoting the new one, in that
order, within the transaction.

**Context:** the earlier same-day entry below ("Phase 1 schema") describes
this as `DEFERRABLE INITIALLY DEFERRED` — that was wrong, and only found
out by actually running the migration against a real local Postgres
instance rather than trusting that it compiled: Postgres rejects
converting a *partial* unique index into a deferrable table constraint
(`SQLSTATE 42809` — deferrability is a table-constraint property, and a
constraint by definition can't be partial). Left uncorrected below, since
this file is a log of what was decided when, not a document to rewrite —
this entry is the correction.

**Why this still works:** a non-deferred partial unique index only checks
uniqueness at the end of each individual statement, not each row. Two
sequential `UPDATE`s in one transaction — demote, then promote — never
has both rows claiming `role = 'owner'` at the same checked instant, so
the plain index is sufficient. The failure mode this leaves open is
ordering: promoting the new owner *before* demoting the old one would
transiently violate the index and get rejected. Worth a code comment at
the call site when the Phase 4 Edge Function is written, not just here.

---

## 2026-08-13 — Phase 1 schema: unified chat sync, hardened polymorphic trust & safety tables

**Decision:** `conversation_participants` is the *only* table any RLS
policy checks for chat read access, for both Room channels and DMs — no
policy branches on `conversations.kind`. For Room channels, rows in it are
never written by clients; three triggers keep it in sync with
`room_memberships` automatically (on approval, on new channel creation, on
leave/removal). `reports` and `moderation_actions` keep their polymorphic
`target_type`/`target_id` design rather than splitting into one table per
reportable type, hardened with UUID PKs everywhere, a `content_snapshot
jsonb` captured at write time, and an insert-time trigger that rejects a
target that doesn't exist.

**Context:** first-pass schema proposal was reviewed line by line before
any SQL was written. The two flagged risks: (1) conversation_participants
meaning "the membership" for DMs but only "preferences layered on
Room-membership" for channels is an asymmetry that would force every
chat RLS policy to branch on kind — exactly the kind of conditional check
that's easy to get subtly wrong on the one table where a bug is a real
privacy leak, not a UI glitch. (2) a polymorphic target on a trust & safety
table has no real foreign key, so a bad insert can create a dangling
reference, and reported content deleted after the fact leaves a reviewer
with nothing to look at.

**Why this resolution over the alternatives:** for (1), splitting DMs and
Room channels into two separate systems would have avoided the asymmetry
but broken the single unified inbox the mock's `Chats.jsx` depends on.
Instead, the asymmetry was resolved rather than avoided: triggers make
Room-channel participation *always* materialize as real
`conversation_participants` rows, so by the time any RLS policy runs,
there is no asymmetry left to branch on — one check, no kind conditional,
anywhere in the chat schema. For (2), four separate typed report tables
would have real foreign keys but turn "show me all open reports" into a
permanent four-way UNION, and grow by one table every time a new
reportable thing is added. UUID PKs make a wrong-table collision
essentially impossible (fails as "not found," never as "resolves to the
wrong content"); the snapshot means a reviewer's job never depends on the
original row still existing, which is a stronger guarantee than a foreign
key gives you anyway, since a moderator legitimately deleting the reported
content shouldn't also delete the evidence of what was removed.

**Also decided, same session, each previously left implicit:** delete
behavior is explicit per relationship (user deletion anonymizes their past
content via `SET NULL` rather than leaving holes in other people's
threads; deleting a Room cascades its contents, since the product frames a
Room as self-contained); moderation removal is a soft delete
(`deleted_at`/`removed_by`/`removal_reason`), never a SQL `DELETE`, so
there's always a row for the audit trail to point at; exactly one owner
per Room is a database constraint (`UNIQUE ... WHERE role = 'owner'`,
deferrable for ownership-transfer transactions), not an assumption; Room
channel names and DM pairs both have real uniqueness constraints; comment
nesting is capped at one level by a trigger, not just app-code discipline;
and a `pending` join request gets zero content access, identical to a
non-member, until approved — the more conservative of the two readings,
deliberately, since loosening a restriction later is safe and tightening
one after the fact is not.

**One more write path locked down beyond what was originally asked:**
`room_memberships` — the single table everything else's access derives
from — has RLS read policies but *no* write policies for regular users at
all. Every write (joining, approving, inviting, changing roles) goes
through an Edge Function using the service role, not a client-side insert
gated by an RLS `WITH CHECK` expression. A complex write policy on this
specific table was judged higher-risk than pushing that logic into
application code, where it's testable and where "an owner can't leave
without transferring first" is an easy sentence to write, but an
awkward one to express as a boolean.

**Revisit when:** Phase 4, when the Edge Functions that actually perform
these room_memberships writes get built — this decision predicts their
shape (join, approve, invite, change-role, leave) but doesn't build them.

---

## 2026-08-13 — Phase 0 scaffold: Expo Router, single dark theme, no demo screens

**Decision:** `mobile/` was created via `create-expo-app`'s default template
(Expo Router + TypeScript, SDK 57). Kept Expo Router rather than switching
to plain React Navigation. Ported `app_reference/src/styles/tokens.css`
into `mobile/src/constants/theme.ts` as a single flat palette — no
`Colors.light`/`Colors.dark` split. The template's demo screens (Welcome/
Explore tabs, `ThemedText`, `Collapsible`, etc.) were moved to
`mobile/example/` (reference only, excluded from lint/typecheck) rather
than patched, since they'd be deleted in Phase 3 anyway.

**Why Expo Router:** it's file-based routing, and the mock's routes
(`/c/:communityId`, `/chats/:chatId`, `/u/:userId`, ...) already read like
file paths — `app/c/[communityId].tsx` etc. map on almost directly. Also
Expo's own current default, so it's the well-trodden path, not a niche
choice a solo dev has to fight the tooling for.

**Why single dark theme, not light/dark:** `tokens.css` only ever defined
one palette (the "Organic" system) with no `prefers-color-scheme`
alternative — the mock was never designed with a light mode. Following the
template's default light/dark split would mean inventing a light palette
that doesn't exist anywhere in the source of truth. `_layout.tsx`'s
navigation chrome is tinted from these tokens directly rather than
switching with the OS scheme.

**Why move demo screens instead of updating them:** they only exist to
show off the template, reference colors/spacing in the old light/dark
shape, and get replaced wholesale in Phase 3 by real Chasien screens.
Patching them to compile against tokens they'll never really use would be
throwaway work.

**Revisit when:** Phase 3 (App shell & navigation) — that's where the real
route tree, the reusable components, and actual font loading
(`@expo-google-fonts/caprasimo` + `@expo-google-fonts/figtree`, referenced
but not yet installed) get built.

---

## 2026-08-13 — Moderation (report/block) and account deletion promoted to day-1 requirements

**Decision:** `Report`, `Block`, and a moderation action log join the core
data model backlog alongside Room membership, not as later polish. In-app
account deletion and Sign in with Apple parity (if Google/Facebook login is
offered on iOS) are treated as required flows, not launch-week paperwork.

**Context:** Repo was pushed to GitHub
(`https://github.com/Thenuja-Hansana/Chasien`); prompted a question about
whether app structure/flow could get the app rejected from the App Store /
Play Store.

**Why:** Store review doesn't see repo/folder structure at all — that part
of the concern doesn't apply. But Chasien is a UGC app (posts, comments,
chat, Rooms), and both Apple (Guideline 1.2, 5.1.1(v), 4.8) and Google
(Play UGC policy, User Data policy) have hard requirements for report/block
mechanisms and in-app account deletion. These touch the data model
directly, so designing them alongside Room membership is far cheaper than
retrofitting after the schema is settled. Full detail in
`store-compliance.md`.

**Revisit when:** close to actual store submission — re-verify against
current guidelines, since store policies do change.

---

## 2026-08-13 — Zero-budget stack finalized

**Decision:** Supabase (Auth + Postgres + Realtime) + Supabase Edge Functions
for authorization logic + Cloudflare R2 for media + Expo/EAS + GitHub
Actions. All free-tier.

**Context:** No funding, solo/indie, pre-launch. Need a stack that's
genuinely $0/month through development and early beta, without boxing us
into an architecture we'll have to tear up at the first real user.

**Why this over alternatives:**
- A dedicated always-on Node API server (the original plan, see entry
  below) isn't actually free — something has to keep it awake, and free
  hosts either sleep on idle (cold starts) or cap hours. Serverless (Edge
  Functions) has no idle cost and no cold-start-sleep problem.
- Cloudflare R2 over S3/Supabase Storage specifically for its **zero
  egress fee** — bandwidth, not storage size, is what actually costs money
  for a media-heavy app, so this one choice buys the most runway.
- Kept Supabase (rather than switching to pure Firebase) because Postgres +
  RLS + Edge Functions gives more precise control over the Room
  membership/permission model than Firestore's document model would.

**Revisit when:** realtime concurrent connections approach the ~200 free
cap, DB approaches 500MB, or R2 storage approaches 10GB — i.e. when there's
an actual user base, which is also when there'd be a case for monetization
to fund the next tier.

---

## 2026-08-13 — Backend approach: managed primitives + own authorization layer

**Decision:** Don't let clients talk to the database directly. All
permission checks (Room membership, role, visibility) live in server-side
code we control, not client-enforced database rules alone.

**Context:** Chasien's core promise is that Rooms are properly isolated —
no accidental cross-Room data exposure. Considered three options: pure BaaS
(client → DB directly, permissions as DB rules only), a fully custom
backend from scratch, or managed primitives with a thin authorization layer
on top.

**Why:** Pure BaaS puts the entire "no data leak" guarantee on database
security rules, which is exactly the kind of thin, easy-to-misconfigure
layer that causes cross-tenant leaks in stateful, role-heavy apps. A fully
custom backend gives full control but means hand-rolling auth/session
security alone as a solo dev — the other common indie-app breach vector.
Managed primitives (DB, auth, realtime, storage) plus our own authorization
code gets the safety of "we wrote and can test the permission logic"
without owning ops for all of it.

**Superseded by:** the zero-budget entry above, which changed *where* that
authorization code runs (Edge Functions instead of an always-on server) but
not the underlying principle.

---

## 2026-08-13 — Product concept & data model hints extracted from UI mock

**Decision:** Treat `app_reference/` (the React/Vite mock) as the source of
truth for product scope, not just visual style.

**Context:** The mock already encodes real product decisions: Rooms with
three visibility modes (public / request-to-join / invite-only), roles
(owner/mod/member), reverse-chron-only feed (no algorithm, by design), posts
with images/polls/comments, ephemeral per-user stories, a unified chat inbox
mixing Room group-chat and 1:1 DMs, and a notifications feed mixing several
event types (replies, likes, join requests, mentions).

**Why it matters:** This means the data model isn't a blank-slate design
exercise — it should be derived from what the mock already implies, then
hardened (permissions, indices, retention rules) rather than reinvented.

**Next:** Full schema design — starting with Room membership, since every
other entity's access control depends on it.
