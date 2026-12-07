# Chasien — work journal

What we did, session by session, newest on top. It's Thenuja's working
log, written for someone getting to know the codebase. The project keeps
its own history in `docs/` (roadmap, decision-log, phase write-ups). When
something we do here changes the project, it also goes into those docs.

**Where this file lives:** `notes/journal.md` in the Chasien repo, since
2026-11-29. Until then it sat next to the repo folder on the second
laptop, and it moved in so it travels between laptops with `git pull`.
**The repo is public, so this file is too.** Never write a key, a
password, a token or personal details here.

**Old commit ids:** on 2026-12-01, five commits got new ids (messages
only, same files). Entries before then use the old ids. The old → new
table is in that day's item 5.

---

## 2026-12-07 — Where things stand

### 1. What's next
**You asked** what the next step is. Checked first:
- **Nothing new on production since the APK** (read-only): no file
  uploaded after 2026-12-03 10:50. So compression hasn't been tried on
  the standalone APK yet.
- **The A14 isn't plugged in,** so I couldn't see which build it has.
- **Problem hit:** the Supabase CLI is now 3.5.0 when fetched through
  `npx`, and it crashed at start with "Failed to start inspector … Is
  port 9220 in use?". The terminal Claude runs in sets `BUN_INSPECT`,
  and this CLI version is a Bun program that obeys it. Fixed by running
  it with that variable removed (`env -u BUN_INSPECT npx supabase …`).
  Not a problem in your own terminal.

**The order from here:** test the APK (item 5 of 2026-12-03), then
docs and a commit, then the APK Beta Phase items that come before
friends get it (notification channels and icon, a release smoke test,
a smaller APK, crash reports, backing up the signing key).

### 2. The camera, on the standalone APK
**You found:** in New Post, taking a photo with the in-app camera
doesn't work, and neither New Post nor New Story can record a video.
Found so far, before changing anything:
- **Not a missing permission.** The release APK asks for exactly what
  the dev build does, camera and microphone included (`aapt2 dump
  permissions` on both).
- **Not this round's changes.** None touched capture code. New Post's
  camera (`components/create/MediaGridPicker.tsx`) was last changed in
  October.
- **New Story: found.** "Take photo or video" calls
  `captureImageOrVideo()` (`lib/media.ts`), which opens the phone's own
  camera app through expo-image-picker. With both photos and videos
  allowed, expo-image-picker sends Android's take-a-picture request
  (`ACTION_IMAGE_CAPTURE`, `ImagePickerOptions.kt`), because Android has
  no request for both. So the camera opens in photo mode and can't
  switch to video. It has been like this since the button was added.
- **New Post: not found yet.** Its camera is the live preview from
  expo-camera. Both capture calls swallow every error (`catch {}`), so a
  failure shows nothing. A photo or clip that does work isn't shown
  either: it only turns on "Next". Phone logs are needed to tell
  these apart.

### 3. New Post's camera works; nobody can tell
**You:** the photo is taken, but it doesn't show anywhere until the
posting step; only "Next" turns on, so people don't know the app took
it. You asked for the shot to become the main screen, as in Instagram,
with a way to add or take another.

**Proposed** (waiting for your choices):
- **New Post:** a shot goes straight to the review screen, opened on
  that photo, with an "Add more" button back to the camera and gallery.
  The same after a clip recording stops. A failed shot says so.
- **New Story:** "Take photo" and "Record video" instead of the one
  button.
- **Open:** whether the Post tab's camera should record video too (today
  that's the Clip tab), and whether stories should get the in-app
  camera instead of the phone's camera app.

### 4. Built: a shot opens on review, stories record, Post tab records
**You chose:** 1 A (straight to review, with "Add more"), 2 A (two
camera buttons in New Story), 3 B (a Photo | Video switch on the Post
tab's camera). All in the app's screens; no backend change.

Read in this order:
1. **`lib/media.ts`:** `captureImageOrVideo()` became
   `captureWithCamera('image' | 'video')`, so each call asks Android's
   camera app for exactly one kind. A video longer than 60 s is refused
   as a gallery pick is, in case a camera app ignores the limit.
2. **`app/c/[communityId]/create-story.tsx`:** "Take photo" and "Record
   video" (a new `video` icon in `components/Icon.tsx`), then "Choose
   from gallery".
3. **`components/create/MediaGridPicker.tsx`** (New Post's camera and
   gallery):
   - **A shot confirms by itself.** After a photo, or when a recording
     stops, the grid hands the parent the post's whole list with the
     shot last, and a flag saying a shot was taken. The hidden list the
     shots used to go into is gone.
   - **The Post tab's Photo | Video switch** sits above the shutter
     (hidden while recording). On Video the shutter records, tap to
     start and tap to stop, as on the Clip tab. The microphone is asked
     for only once Video is chosen.
   - **Without microphone permission a video records silent** instead
     of failing (`mute`).
   - **A failed shot says so** on the camera: "Couldn't take the photo.
     Try again." or "Couldn't record the video. Try again."
   - **"Next" during a recording stops it** and goes on with the video.
     The grid is locked while a shot is being taken. A recording that
     ends after the grid has closed (a tab switch) is dropped.
4. **`components/PostMediaCarousel.tsx`:** an optional `initialIndex`,
   so a carousel can open on a later slide. Only the composer passes
   it; the feed is unchanged.
5. **`components/create/PostTabFields.tsx`** (the review screen): opens
   on the shot just taken, and has an **"Add more"** button under the
   media (hidden at 10 items) that goes back to the camera and gallery
   with everything kept.
6. **`app/c/[communityId]/create-post.tsx`:** the wiring, and a size for
   a lone video recorded on the Post tab (taken from the player, long
   side as height, the way the Clip tab already sizes its recordings),
   so it shows in the feed at the right shape.

**Checks:** typecheck, lint and the React Compiler check pass (127
components, none skipped). Next: try it on the A14.

### 5. Trying it: "the app is stuck"
**On the A14** (development build again: the standalone app
uninstalled, the 12-03 dev build installed, Metro over USB):
- **New Story → Record video works.** The camera opened in video mode.
- **"Stuck" was the USB link dropping.** adb had lost the phone while
  Windows still showed it. The dev build loads the compression code
  from Metro the first time it's needed (a dynamic `import()`), so that
  load hung. After restarting adb, the load failed, and the story went
  up uncompressed (13 MB), as agreed for a failed compression. The
  standalone APK has the code built in, so it can't happen there.
- **Production (read-only):** the two post videos from the standalone
  APK at 08:40 and 08:41 came to 1.47 MB and 0.96 MB, so compression
  works in the release build.

### 6. Four more issues: what's behind each
**You listed four:**
1. **A new profile photo doesn't show on your posts and stories.**
   Posts, the clips viewer, the story bar and viewer, comments, likes
   and chat all draw a letter avatar (`components/Avatar.tsx` without
   `imageUrl`). Only the profile page and its edit screen load the
   photo. The data is there to use: every signed-in user may read
   `profiles.avatar_url` and any profile photo (`media_access()`), and
   each new photo gets a new file name, so the image cache can't show
   an old one.
2. **Explore: "Open" on a Room you're in says you're already a
   member.** The button reads "Open" but runs the join action
   (`handleJoin` → `joinRoom()`), so the server refuses
   (`app/discover.tsx`).
3. **Chat uses colour emoji as icons.** The chat lists show "📷 Photo"
   and "🎤 Voice message" (`app/chats/index.tsx`,
   `app/c/[communityId]/chat/index.tsx`). The same appears as "📊
   Poll" on a profile and its preview card, and a "📷" prefix in Home's
   latest-post line (`lib/posts.ts`).
4. **No warning before removing a photo or video from a post draft.**
   The review screen's × removes at once (`PostTabFields.tsx`). A photo
   taken with the in-app camera isn't saved anywhere else, so it's
   gone.

**Proposed:** a fix for each, waiting for your go-ahead.

### 7. Built: removing from a draft asks first
**You chose** the recommended fix. In `components/create/PostTabFields.tsx`
(the review screen) the × is now a trash icon, and it opens a warning
(`ConfirmModal`) before anything is removed, one photo or many:
- **From the gallery:** "Remove this photo? It comes out of this post.
  It stays in your gallery."
- **Taken in Chasien:** "You took this photo in Chasien, so it isn't
  saved anywhere else. Removing it deletes it."

The app can tell the two apart because a gallery item carries the
gallery's id (`assetId`) and a shot from the in-app camera doesn't.

### 8. Built: Explore shows "Joined"
**You chose** the fix. In `app/discover.tsx`, a Room you're already in
shows a grey **Joined** button that can't be tapped, instead of "Open"
running the join action. `app/search.tsx` had the same button and got
the same change. Opening the Room is still a tap on its card.

### 9. Built: grey icons instead of colour emoji
**You chose** the recommended fix, everywhere it appeared:
- **`components/PreviewLine.tsx` (new):** one line of preview text with
  an optional small grey icon in front, and room for a name before it
  ("Nadia: ").
- **`lib/chat.ts` → `messagePreview()`:** what a chat row's last line
  says: the text, or a camera icon with "Photo", or a microphone with
  "Voice message". Both chat lists use it
  (`app/chats/index.tsx`, `app/c/[communityId]/chat/index.tsx`).
- **Home's latest-post line:** `lib/posts.ts` now says which icon goes
  with the post (camera for a photo, video for a clip) instead of
  putting "📷" in the text; `app/index.tsx` draws it with `PreviewLine`.
- **A poll on a profile and its preview card:** the app's chart icon
  and "Poll" (`app/u/[userId]/index.tsx`,
  `components/UserPreviewCard.tsx`).

Emoji reactions in chat stay: those are what people chose to send.

**Checks for 7–9:** typecheck, lint and the React Compiler check pass
(128 components, none skipped).

### 10. Building: profile photos everywhere a person appears
**You chose** option B: the real photo wherever a person shows, not
just on posts and stories. How it moves through the layers, in reading
order:
1. **`lib/posts.ts`, `lib/stories.ts`, `lib/chat.ts`,
   `lib/notifications.ts`, `lib/friends.ts`, `lib/blocks.ts`:** each
   query that reads a person's handle and name now reads
   `profiles.avatar_url` too: post and clip authors, tagged people,
   likes, comments, Room members you can tag, stories, chat messages,
   notifications, friends, blocked people. That's the photo's storage
   path, not a picture. Any signed-in person could already read it
   (20261002130000), so no database change is needed for these.
2. **`lib/avatars.ts` (new):** turns paths into signed URLs through the
   `media` function and shares them. Every avatar that appears in the
   same moment is signed in one request, and a face signed once is
   reused by every screen after it, so scrolling a feed doesn't sign
   the same photo for every post. URLs last an hour; it signs again
   after 45 minutes.
3. **`components/Avatar.tsx`:** a new `photoPath` prop. The letter shows
   until the photo arrives, and stays for someone with no photo.
4. **The screens** pass the path: `PostCard`, the clips viewer, the
   story bar and viewer, the post screen and its comments, the likes
   sheet, the tag-people sheet, chat messages, notifications, friends,
   blocked, the preview card.
5. **Two places read people through the database,** so they need a
   migration,
   `supabase/migrations/20261207100000_profile_photos_in_search_and_inbox.sql`:
   - `search_profiles()` (Search's people) returns `avatar_url` as well.
     Adding a column means dropping the function and creating it again,
     so its grant is given back in the same file.
   - The `my_inbox` view adds each DM person's photo path, for the
     Chats list and the chat header.

   Until it's on production, the app works as before there: those two
   show the letter.

**Why a new photo now shows everywhere:** posts and stories don't keep a
copy of the photo. They're read with the author's current
`avatar_url`, and each upload gets a new file name, so nothing cached
can stand in for the new photo.

**Checks:**
- **The app:** typecheck, lint and the React Compiler check pass (129
  components, none skipped).
- **Local stack:** Docker Desktop was off. Started it, then
  `supabase start`. The edge runtime came up `Exited`, as the runbook
  warns (step 3), and `docker start` fixed it. Applied the migration
  locally.
- **Security re-check** (`node supabase/tests/run.js --live`): 662 of
  662 pass. It flagged files 7 → 6: the cleanups the live tests run
  also removed one old local file whose time was up (an expired story,
  or an upload nobody attached for over a day). It went down, not up,
  so no test left anything behind. Local data only.
- **The function and the view, as a signed-in user** (in a transaction,
  rolled back): a photo path given to the other person in a DM came
  back in `my_inbox` and in `search_profiles()`. Signed out, nobody can
  call `search_profiles()`. It's still SECURITY INVOKER with
  `search_path` set.
- **Every new query, through the real API, as test users:** posts,
  tags, likes, comments, taggable members, stories, messages,
  notifications, friends, blocked, the inbox, search: all accepted, all
  carry `avatar_url`. Someone in no Room still gets zero posts,
  messages and stories.
- **Production, read-only** (`db push --dry-run`): this migration is
  the only one it doesn't have.

**Next:** try it on the A14 (it isn't plugged in), then your OK to push
the migration to production.

### 11. On the A14
**You plugged the phone in.** adb first showed it `offline`, then not at
all; a second adb restart brought it back. Tunnels set
(`adb reverse` 8081 and 54321), the development build opened on Metro.

**This build talks to production,** not the local stack:
`mobile/.env.development.local` names the hosted project and wins over
`.env.local`. So on the phone I only looked: no posting, joining,
deleting, and no opening chats or stories (that marks them seen).

What it showed:
- **Fix 2, Explore:** "Joined" was there, but read as plain grey text:
  its fill was `colors.surface`, the same as the card. Now
  `colors.divider`, a visible grey pill. Tapping it then **opened the
  Room**: a `disabled` Pressable lets the tap through to the card around
  it. Now the button is never `disabled`; when it can't act it takes
  the tap and ignores it, and tells screen readers it's disabled. Tapped
  again: nothing happens. Same change in `app/search.tsx`.
- **Fix 1, photos:** your photo shows in the story bar and on your posts
  in Moggers. For a moment after opening the Room the letter shows, then
  the photo: the fallback working as meant.
- **Fix 3, icons:** Home's "Theuja: Photo" and "Thenuh: Photo" lines and
  the Chats list's "Voice message" have the grey icons.
- **Not tried yet:** fix 4 and the camera. The build was reinstalled
  this morning, so it has no camera or photos permission; that's yours
  to give on the phone. Comments and likes sheets: the posts here have
  none. DMs: this account has none, and they need the migration anyway.

**Checks:** typecheck, lint, React Compiler (129, none skipped) pass.

### 12. You tested it all: it works. Docs, then a commit
**You tested** fix 4 and the camera yourself and said everything works,
and asked for a commit without a co-author line.

**Docs written first,** since the last commit (2026-12-02) none had
been:
- **`docs/decision-log.md`:** four entries: clip compression
  (2026-12-02), the first standalone APK on EAS with the `.easignore`
  workaround (2026-12-03), the camera changes and the four fixes
  (2026-12-07).
- **`docs/roadmap.md`:** the clip item, `eas.json` and version numbering
  ticked; a note on the signing key (EAS signs with the Phase 6 key;
  the backup is still to do); a done item for what testing found; the
  current focus brought up to date.
- **`docs/architecture.md`:** compression in Limits; the clip bullet
  under free tiers (it still said no cache, no compression); profile
  photos wherever a person appears.
- **`docs/running-locally.md`:** gotchas 18 (eas-cli ignores
  `mobile/.gitignore` on Windows), 19 (adb `offline`), 20 (the Supabase
  CLI and `BUN_INSPECT`).
- **`SETUP.md`:** how to build the standalone APK on EAS.

**Not done:** the migration isn't on production. Until it is, search
results and DM rows show the letter there.

**Committed** as `d845565`, under your name only. Not pushed to GitHub.

### 13. The migration on production
**You said:** push the migration to production. In order:
- **Dry run:** `20261207100000` was the only migration production
  didn't have.
- **Read-only, before:** `search_profiles()` returned id, handle, name;
  `my_inbox` had 27 columns and no photo columns; only signed-in users
  could call the function.
- **Pushed** with `db push --remote`.
- **Read-only, after:** the function returns `avatar_url` too, is still
  SECURITY INVOKER with `search_path` set, callable signed in only;
  `my_inbox` has 29 columns, both DM photo columns among them, still
  `security_invoker`, readable signed in only. Nothing left to push.
  The security advisor (`db advisors --remote`) listed nothing.
- **On the A14:** a search for "the" shows Thenuh's photo; ThenujaCodes,
  with no photo, keeps the letter.

The roadmap and decision-log now say it's on production. Those two
small doc changes and this entry aren't committed yet.

---

## 2026-12-03 — Clip compression: the first native build on this laptop

### 1. Last night's build, and where it stopped
**You asked for the status.** The build from yesterday (2026-12-02,
item 34) never finished:
- **The Gradle download** stalled at about 85%, and the wrapper gives up
  after 10 seconds of silence. Finished it with `curl` (it resumes and
  retries) and checked it against gradle.org's published SHA-256. It
  matched.
- **Gradle then downloaded a JDK 17 by itself** (about 190 MB from
  GitHub): React Native's build plugin asks for Java 17
  (`jvmToolchain(17)`), and this laptop has only 8, 21 and 25.
- **The connection runs at about 0.1–0.27 MB/s,** so the libraries took
  hours. The build was started with longer Gradle network timeouts and
  more retries, on its command line only.
- **It stopped at 23:18** when the session ended, still configuring
  `:app`. No APK. 1.6 GB of downloads stay in Gradle's cache, so nothing
  is lost.

**Restarted** as a process of its own, logging to a file, so it no
longer dies with the session. The phone isn't plugged in; the build
doesn't need it, the install will.
- **The 08:31 start failed at once:** "'gradlew.bat' is not
  recognized". This shell doesn't look in the current folder for
  programs, so `gradlew.bat` needs its full path. The watch on the log
  missed it, because it only looked for Gradle's own error lines.
- **Started again at 08:36** with the full path. The watch now also
  reports when the build process ends, whatever the reason.

### 2. The build is done, and the APK is in Downloads
**Built at 09:06,** after 30 minutes ("BUILD SUCCESSFUL", 588 tasks).
Everything it downloaded was already cached, so this run was all
compiling. The log's warnings are only deprecations inside Expo's own
Kotlin code. The new compressor library compiled with the rest.
- **The APK:** about 105 MB, ARM64 phones only (the A14 is one).
- **You asked** for it on the PC so you can move it to the phone
  yourself, because the phone isn't plugged in. It's copied to the
  laptop's Downloads folder as `chasien-dev-2026-12-03.apk`, checked
  identical to the build output (same SHA-256).
- **This is a development build.** It loads the app's code from Metro on
  this laptop, so it only works while the phone can reach the laptop:
  over USB with `adb reverse`, or on the same Wi-Fi. It isn't the
  build for the friends' beta. That needs a standalone release build,
  made after compression is tested.
- **Metro is running** with a cleared cache (`npx expo start
  --dev-client --port 8081 --clear`). It answers on the laptop's Wi-Fi
  address too. Windows Firewall already lets Node in on this network,
  which is set to Public.

**What's next:** install the APK on the A14, connect it to Metro, sign
in again, then test the clips (60 s clip, story video, mixed post).

### 3. A standalone APK instead
**You asked** why the phone needs the same Wi-Fi, then: "we need a full
.apk that can use any internet service". That's a release build, with
the app's code inside, which is the APK Beta Phase's `eas.json` item.
Found while checking:
- **A release build made on this laptop would point at the local
  stack.** Expo reads `.env.local` for a release build, and that file
  says `localhost:54321`. `.env.development.local` (production) is read
  only in development.
- **EAS (Expo's cloud build) already has a signing key:** the upload
  key made in Phase 6 to get past Expo's credentials screen (decision-log,
  the push entry). The key file itself isn't on this laptop.
- **`google-services.json` is in git,** so a cloud build gets it.
- **The tracked files come to a few MB,** so uploading the project to
  EAS is quick even on this connection.
- **This laptop is signed in to a different Expo account,** one with no
  access to the project. A cloud build needs a sign-in with the account
  that owns it (`npx eas-cli login`, which only you can type).

**Proposed:** build the APK on EAS, not on this laptop. Waiting for your
go-ahead.

### 4. The first EAS build
**You signed in** to Expo as the account that owns the project, which
answered the question above.
- **Checked first, read-only:** EAS holds the Phase 6 upload key as the
  project's default Android key (alias `chasien-upload`, made
  2026-09-01), plus the push credential. No build settings existed yet.
- **`mobile/eas.json`** (new), with two profiles:
  - `apk`: an APK for sideloading;
  - `production`: an AAB for Play later.

  Both pin Node 24.23.0, CI's major version (EAS refuses `24.x`; it
  wants an exact version). Each build gets the next `versionCode` from
  EAS (`appVersionSource: remote`, `autoIncrement`).
- **EAS environment variables:** `EXPO_PUBLIC_SUPABASE_URL` (plain text)
  and `EXPO_PUBLIC_SUPABASE_ANON_KEY` (sensitive), in `preview` and
  `production`, copied from `.env.development.local` without printing
  them. Both end up inside the app anyway: the anon key is public by
  design, and Row Level Security protects the data.
- **The first upload failed:** 411 MB, cut off at 350 MB. It also warned
  that `google-services.json` "is not checked in", though git tracks
  it.
  - **The cause is in eas-cli 27, on Windows.** It reads each folder's
    `.gitignore` but compares the folder `mobile/` with Windows paths
    like `mobile\android`, so `mobile/.gitignore` never applies, and
    `mobile/android` (about 3 GB of native build output) went in.
  - **The fix:** a root `.easignore`. While it exists, eas-cli uses it
    instead of every `.gitignore`, from the repo root, so the slashes
    don't matter. It repeats all four `.gitignore` files, so it has to
    change when they do.
  - **Checked before uploading again,** by running eas-cli's own filter
    code over the repo: 349 files, about 5 MB. That's git's own set. No
    env file, key, `node_modules` or `android/` is in it.
- **Second try:** 4.8 MB, uploaded in 2 seconds, signed with the
  default key, `versionCode` 3 (the failed try used 2).

### 5. The standalone APK is in Downloads
**Built in 25 minutes** on Expo's free tier (10:26–10:51), queued for
under a minute. Downloaded to the laptop's Downloads folder as
`chasien-2026-12-03.apk`. Checked on the file itself:
- **153 MB, the full size.** It carries native code for all four chip
  types (`arm64-v8a`, `armeabi-v7a`, `x86`, `x86_64`). Trimming to the
  two ARM ones would make it smaller; that's for later.
- **Signed with the Phase 6 upload key:** `apksigner` shows the same
  SHA-256 certificate fingerprint EAS lists for the project's default
  key.
- **A release build:** `versionCode` 3, version 1.0.0, not debuggable.
- **Points at production:** the bundled code contains the hosted
  project's address once, and `localhost:54321` nowhere. The
  compressor is in it too.

**What's next:**
- Uninstall the dev client on the A14 (different signing key), install
  this APK and sign in.
- Test the clips (60 s clip, story video, mixed post), then the release
  smoke test (APK Beta Phase item).
- Docs once tested: decision-log, roadmap ticks (`eas.json`, version
  numbering), the eas-cli gotcha in running-locally.

---

## 2026-12-02 — Slice 6 begins: R2, step 6.1

### 1. The plan's shape is agreed
**You said:** "this shape is ok" (the four sub-slices, 2026-12-01 item
33).
- **`docs/roadmap.md`:** slice 6 now lists 6.1–6.4 as sub-items, each
  with what it touches.

### 2. Starting 6.1
**Overnight:**
- Metro stopped with the previous session.
- `mobile/.env.development.local` still points at production; you
  chose that.
- **Docker wasn't running** (the laptop restarted).
  - Docker Desktop isn't in Program Files on this laptop. It's under
    the user's local programs folder.
  - Started it, then `supabase start -x vector`, for the local half of
    the test run.

**`supabase/.env.r2.local` created**, with placeholders for the
Cloudflare values:
- `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, and
  `R2_BUCKET=chasien-media`;
- gitignored (`supabase/.gitignore`: `.env.*.local`). Checked with
  `git check-ignore`;
- you paste the real values. They never go in the chat or the journal.

### 3. The test run on the local stand-in: 12 of 12
**Local stack:**
- `supabase start -x vector` returned "db not ready" too early, but
  every container came up healthy shortly after;
- the Edge Function runtime had stopped again (`Exited (255)`).
  `docker start supabase_edge_runtime_chasien`, the runbook's fix.

**The script** (`spike.mjs`, in Claude's temporary folder, not the
repo):
- it uses `aws4fetch` 1.0.20 (MIT, no dependencies), the library
  Cloudflare's docs show and the one the Edge Function will use;
- the local keys come from `supabase status -o env`, and nothing secret
  is printed;
- it writes under `zz-spike/` in the local `post-media` bucket and
  deletes everything it made.

**Results:**
- **The upload link signs `content-length;content-type;host`.**
  - The exact file: `200`.
  - **A bigger file: `403`.** So the size can be locked into the link,
    and no "confirm upload" step is needed, at least here.
  - The wrong type: `403`.
- **The view link:**
  - same bytes, `200`;
  - a range request, `206` (video seeking works);
  - the link edited to point at another file, `403`;
  - an expired link, `400 ExpiredToken`. My first check expected `403`;
    the error code shows it's the expiry refusal, so the check now
    accepts any refusal whose code says "expired".
- **The server can read a stored file's size** (`HEAD`, `200`).
- **The delete link:** `204`, then `404`. Nothing left behind.

**Still to prove on R2 itself:** the same 12, above all the size lock.
The docs don't promise it.

### 4. Cloudflare set up, and 6.1 done: R2 passes the same 12
**Your part:**
- a Cloudflare account, R2, and the bucket `chasien-media`;
- an **account** API token (your screenshot showed Account vs User
  tokens; Account, because a user token stops working if that user
  leaves), Object Read & Write on that bucket only.

**One slip, caught before use.** The first check of `.env.r2.local`
(shapes and lengths only, no values shown) found a 32-character
secret. R2's is 64. A second check showed it was identical to the
Access Key ID, pasted twice. You fixed it: account ID 32, key ID 32,
secret 64, all hex, the secret distinct.

**`node spike.mjs r2`: 12 of 12**, the same as the local run:
- **a bigger file than the link allows: `403`.** The size lock holds
  on R2 too, though Cloudflare's docs don't promise it;
- an expired link: `403 ExpiredRequest` (locally it was
  `400 ExpiredToken`);
- nothing left in the bucket.

**Docs:**
- **`docs/decision-log.md`:** "2026-12-02 — Slice 6.1". No confirm
  step needed; Supabase's S3 endpoint is the local stand-in; one bucket
  with prefixes is *proposed*, not yet agreed.
- **`docs/roadmap.md`:** 6.1 ticked.
- **`docs/hosting.md`:** a new step 10 (R2: account, bucket, account
  token, `.env.r2.local`), and a line under "What only Thenuja can do".
- **`SETUP.md`:** `supabase/.env.r2.local` added to the gitignored
  files table.

### 5. A card, and one bucket
- **Cloudflare asked for a payment card** to switch R2 on, even on the
  free plan. Now in `docs/hosting.md` step 10 and the decision-log.
- **One bucket, `chasien-media`:** "lets go with the best option". The
  five old bucket names become key prefixes inside it. The decision-log
  says "agreed" now.

### 6. 6.2 planned
**Read for it:**
- **Path formats:**
  - `<room>/<user>/<32 hex>.jpg|.mp4` (posts, stories, Room pictures);
  - `<conversation>/<user>/<32 hex>.jpg|.m4a` (chat);
  - `<user>/<32 hex>.jpg` (profile pictures).

  `randomId()` is 16 random bytes in hex. So the server can check the
  shape strictly.
- **`room_rank(room, user)`:** 3 owner, 2 admin, 1 mod, 0 member,
  -1 not a member; approved memberships only. Service role only, for
  asking about someone other than `auth.uid()`.
- **Local Edge Functions fall back to code defaults** when a setting
  isn't set (`SMTP_HOST` → `inbucket`, `PUBLIC_FUNCTIONS_URL` →
  `127.0.0.1:54321`).

**Plan given in the chat.** 6.2 is additive only: nothing the app uses
changes yet. The quota, cleanup and account-deletion rewrites move to
6.3, which is the switch.

### 7. 6.2 built: the gate, local only
**You said:** "build 6.2".

**Built:**
- **Migration `20261202120000_media_gate.sql`:**
  - the `media_files` table;
  - `media_access()`: the 18 rules, using `room_rank()`;
  - `authorize_media_upload()`: shape, type, size, rule, 50 a day,
    then the row.
- **`supabase/functions/_shared/storage.ts`:** the S3 signing.
- **`supabase/functions/media/index.ts`:** sign upload, sign read,
  delete.
- **`seed.sql`:** the local `chasien-media` bucket.

**Problems hit, and how they were fixed:**
1. **The first local apply failed:** "syntax error at end of input" at
   statement 6.
   - Applying the file through `psql` in a rolled-back transaction
     showed the real place.
   - A `CASE … WHEN … THEN` inside an `IF` condition: PL/pgSQL ends the
     condition at the first `THEN`.
   - Fixed by working the type out first. The failed apply had rolled
     back.
2. **`media` answered `404`.** The local runtime's list of functions
   is fixed when its container is created
   (`SUPABASE_INTERNAL_FUNCTIONS_CONFIG` listed the old nine).
   - A local `pg_dump` first, as insurance.
   - Then `supabase stop`, then `supabase start -x vector`.
     - It pulled one image, `logflare`, which has no pin;
     - Studio came up too this time;
     - the data came back (3 Rooms, 7 accounts).
3. **Delete failed with `500`, and no log line appeared.**
   - The REST call to `media_access` worked for all three actions, so
     it wasn't the database.
   - **Edits never reach the runtime on this laptop** (no file events
     through Docker Desktop). `docker restart
     supabase_edge_runtime_chasien` after every edit.
   - Then the log said `403 SignatureDoesNotMatch`. A probe signed the
     same delete for four hosts: `kong:8000` refused,
     `host.docker.internal:54321` accepted.
   - The local default changed to that.
4. **An empty file said "too big".** It got its own message. The
   migration was undone locally and applied again from the file.
5. **The live script's invite-only Room** failed RLS on
   `return=representation` (its creator can't see it yet). It uses a
   request Room.

**Checked:**
- `phase11_slice6_suite.js`: 65 of 65.
- `phase11_slice6_live.js`: 23 of 23.
- **`run.js --live`: 645 of 645.**
  - The first full run showed 4 Rooms before and 3 after. The
    difference was my own earlier manual run's `zz-live11-6`, which
    `run.js` then removed.
  - Run again: 3 and 3; no `zz` Room, `media_files` row or file left.

**One rule changed on purpose:** a chat file needs an approved,
unbanned participant. The old policy took any participant row, so a
banned or pending sub-group member still got its files.

**Docs:**
- decision-log, "Slice 6.2";
- roadmap: 6.2 ticked, and 6.3 gains the moved items;
- architecture: the media row;
- running-locally: gotcha 13 sharpened, 17 new;
- the tests README: 645 checks.

### 8. Committed and pushed 6.1 and 6.2
- **Commit `8433bcb`,** "Phase 11 slice 6.1 and 6.2: R2 set up, and
  the file gate built beside Supabase Storage". 17 files.
- **No co-author line. Pushed:** `main` = `origin/main`.
- **Scanned first:**
  - none of the three R2 values appears in any of the 17 files (checked
    by comparing, without printing them);
  - the only matches were the local stack's `supabase-demo` keys and the
    seed's `password123`, which the other live tests already carry.
- **`supabase/.env.r2.local`** and `mobile/.env.development.local`
  stay ignored.
- **No CI run:** `mobile-ci` runs only on changes under `mobile/`.
- **The stricter chat-file rule:** asked to confirm. Kept as built
  unless you say otherwise.

### 9. The stricter chat-file rule, confirmed
**You said:** "im ok with the decision". So these stay:
- chat files need an approved, unbanned participant;
- only `.jpg`, `.mp4` and `.m4a`.

The decision-log entry for 6.2 says so.

### 10. 6.3 planned
**You said:** go ahead with the plan.

**What still touches Supabase Storage directly:**
- **The app:** only `lib/mediaUtils.ts`, `lib/media.ts` and
  `lib/roomMedia.ts`. Nothing in screens or components.
  - `lib/supabase.ts`'s `fetchWithTimeout` gives a 5-minute timeout
    only to Storage-shaped upload URLs (`/storage/v1/object/…`). A
    presigned PUT needs it too.
- **The database:** `account_storage_paths()` (`20260922120000`), the
  quota policy with `within_upload_quota()` (`20261002140200`),
  `unused_media()` (`20261002140300`), and the 18 policies on
  `storage.objects`.
- **Edge Functions:** `cleanup-expired-stories`,
  `cleanup-unused-media`, `delete-account`, `moderate`.
- **Tests:**
  - `phase10_slice2_live.js` (upload and sign, member against
    outsider);
  - `phase10_slice6_suite.js` (the quota on `storage.objects`, the
    unused files);
  - `phase10_slice6_live.js` (26 MB refused, the 51st upload refused,
    the allowance back after deleting);
  - `security_invariants.js` ("uploads are capped by a restrictive
    policy", and `within_upload_quota` in the app's function list).

**Plan given in the chat.**

### 11. 6.3 built, and checked on the local stack
**You said:** "ok, build 6.3".

**A correction first.** `storage.objects` had **16** policies, not
18: 15 rules (5 kinds × read, upload, delete) and the daily limit. The
"18" came from counting policy lines across old migrations, one of them
a drop. Fixed in the decision-log, roadmap, the 6.2 migration's
comment, the suite and the tests README. The older journal entries keep
the old number.

**Migration `20261202130000_media_switch.sql`:**
- `unused_media()` and `account_storage_paths()` read `media_files`,
  with the same rules, returning `(kind, path)`.
- The 16 policies on `storage.objects` are dropped, and
  `within_upload_quota()` with them.
- Tested in a rolled-back `psql` transaction first, then applied
  locally: 0 policies left.
- Checked first that nothing else reads `storage.objects`.
  `create_post` checks only a path's shape.

**Edge Functions on `_shared/storage.ts`:**
- **`cleanup-expired-stories`:** deletes the files, then the stories,
  then the rows.
- **`cleanup-unused-media`:** per file, the file then its row. A failed
  one keeps its row for tomorrow.
- **`delete-account`:** the files, then their rows. A failed one keeps
  its row, and the daily cleanup retries.
- **`moderate`:** returns a full presigned URL (10 minutes) per file
  that still has a row. It used to return a Supabase path for the app
  to finish.
- **`presignRead`** takes an optional time-to-live.

**The app:**
- **`lib/supabase.ts`:** `fetchWithTimeout` is exported, and a PUT to a
  presigned URL counts as an upload (5 minutes).
- **`lib/mediaUtils.ts`:**
  - `callMedia()`: an HTTP refusal becomes its sentence; a fetch error
    is rethrown as it is, so `errorMessage()` still says "No
    connection";
  - `uploadBase64` and `uploadLocalFile` sign, then PUT the bytes;
  - `signBucketUrls` goes in chunks of 100;
  - `cachedImageSource` matches the presigned URL;
  - the new `deleteMedia()` never throws.
- **`lib/media.ts`, `lib/roomMedia.ts`:** the deletes go through it.
  Neither imports `supabase` any more.
- **`lib/reports.ts`:** uses the full URL as it comes.
- **Checks:** typecheck and lint clean; the compiler check shows 123
  components, 0 skipped.

**Tests:**
- **`security_invariants`:** "no policy on `storage.objects`" replaces
  "uploads are capped by a restrictive policy", and
  `within_upload_quota` is out of the app's list.
- **`phase10_slice6_suite`:** the quota checks moved to the 6.2 suite
  (61 → 58), and the unused-file checks insert into `media_files`.
- **`phase10_slice2_live`:** upload and read through `media`, and
  account deletion now also checks the file is gone (`404`), with its
  row (19 → 22).
- **`phase10_slice6_live`:** 26 MB, the 51st upload (`429`) and the
  allowance back after deleting, all through `media`.
- **`phase11_slice6_live`:** the daily cleanup, the story cleanup and
  an admin's evidence URL (23 → 33).

**A slip of mine, caught:**
- One diagnostic command ran each live script twice. The second runs
  collided with the first runs' Rooms (duplicate slug) and looked like
  failures.
- After cleaning up, each ran once and passed. The leftover throwaway
  account from that double run had gone by the time I checked.

**`run.js --live`: 655 of 655,** with the data before and after the
same.

**Moving to the A14:**
- `mobile/.env.development.local` renamed to `.env.hosted.local`: still
  gitignored, and Expo doesn't load it. So the app uses `.env.local`,
  the laptop. To go back to production, rename it back.
- Metro started with `--clear`.
- The phone wasn't connected.

### 12. On the A14: 4 of 9 kinds tested so far, and a feed request
**Set up:** `adb reverse` for 8081 and 54321, the app restarted, and
the bundle built in 68 s against the local stack.

**You:** "everything works". The database shows:

| Account | Kind | Type | When |
|---|---|---|---|
| maraclimbs | post-media | jpeg | 11:59 |
| maraclimbs | post-media | mp4 | 12:00 |
| maraclimbs | room-media | jpeg | 12:01 |
| maraclimbs | room-media | jpeg | 12:01 |

- The files are in the local `chasien-media` bucket.
- 0 new files in the old buckets, so nothing went round the gate.
- **Not yet tried:**
  - a story (0 new);
  - a chat photo or voice note (0 new);
  - a profile picture (mara's avatar is unset).

  Each of those runs under a different rule, chat under the stricter
  one.

**Your request:**
- feed videos play by themselves;
- a mute button at the bottom right;
- a tap still opens the clips viewer (that works).

**Today:** a feed clip sits paused on its first frame, with no
controls (`videoControls` off for clips), and a tap opens the clips
viewer. `CarouselVideoSlide` in `components/PostMediaCarousel.tsx`
pauses it whenever its slide isn't the active one.

**Read for a plan:**
- **The feed** (`app/c/[communityId]/index.tsx`) has no "which post is
  on screen" tracking yet. Only `clips.tsx` and the carousel itself use
  `onViewableItemsChanged`.
- **The icon set** (`components/Icon.tsx`) has no speaker icons.
- **Buffering:** `VIDEO_BUFFER_OPTIONS` caps it at 5 s ahead and 16 MB.
- **There's no video cache yet.** That's the APK Beta Phase's first
  item. So a clip scrolled past downloads again, and a looping clip
  downloads again on each loop.

**Plan given in the chat.** No backend change.

### 13. Autoplay: option A
**You chose A:** build autoplay together with the clip cache, after
6.4. Option B (now, playing once until the cache) was set aside.
- **`docs/roadmap.md`:** the APK Beta Phase's clip item gains "Autoplay
  in the feed, built with the cache", with the behaviour, the files and
  the reason.

### 14. The rest of the kinds, on the A14
**You:** "i tried all the three". The database shows:
- `story-media`: a photo (183 KB);
- `message-media`: a voice note (`audio/m4a`, 55 KB);
- `profile-media`: a banner (3 KB).

So all five kinds went through the gate, all under `chasien-media`,
and none into the old buckets.

**Not tried:** a story video, a chat photo, a profile picture. Each
uses the same code path as one that passed:
- a story video goes through `uploadLocalFile`, like the post clip;
- a chat photo through `uploadBase64`, like the post photo;
- a profile picture through the same function as the banner.

**Docs for 6.3:**
- **`CLAUDE.md` "Media":** the `media` function, the gate, the local
  stand-in, and production on R2 from 6.4.
- **The decision-log:** "Slice 6.3".
- **The roadmap:** 6.3 ticked.
- **Architecture:** the media row.
- **The tests README:** 655 checks; four rows updated.

### 15. 6.4 started: the read-only checks
**You said:** "start the 6.4" (the plan in the chat).
- **`db push --remote --dry-run`:** exactly `20261202120000_media_gate`
  and `20261202130000_media_switch`, no seeds.
- **Production (read-only):**
  - 92 migrations, the newest `20261201120000`;
  - **0 files in Supabase Storage**, so nothing to move;
  - the 16 old `storage.objects` policies still there;
  - 2 accounts, 0 Rooms.
- **Function secrets (names only):** no `STORAGE_S3_*` yet, so nothing
  is overwritten.
- **6.3 isn't committed yet.** Asked again whether to commit it before
  production.

### 16. The three production writes
**You said:** "do the three production writes". 6.3 stays uncommitted
for now, by your choice.
1. **The R2 settings.**
   - A temporary file in Claude's temporary folder was built from
     `supabase/.env.r2.local` without printing a value:
     `STORAGE_S3_ENDPOINT` (`https://<account id>.r2.cloudflarestorage.com`),
     `STORAGE_S3_REGION=auto`, `STORAGE_S3_ACCESS_KEY_ID`,
     `STORAGE_S3_SECRET_ACCESS_KEY`, `STORAGE_S3_BUCKET=chasien-media`.
   - `supabase secrets set --env-file … --remote --yes`: 5 set.
   - The file was deleted straight after.
2. **`supabase db push --remote --yes`:** applied `20261202120000` and
   `20261202130000`.
3. **`supabase functions deploy media cleanup-expired-stories
   cleanup-unused-media delete-account moderate --use-api --remote
   --yes`:** each bundled with `_shared/storage.ts`.

**Checked read-only afterwards:**
- 94 migrations, the newest `20261202130000`;
- 0 `storage.objects` policies, and `within_upload_quota()` gone;
- `media_access()` and `authorize_media_upload()` run for the service
  role only;
- `media_files` exists, with 0 rows;
- over HTTPS, `media` answers `401` to no key and to the anon key with
  no session.

**The app back on production:**
- `.env.hosted.local` renamed back to `.env.development.local`;
- `adb reverse tcp:54321` removed, so the phone can't reach the laptop
  by mistake;
- **the old Metro survived `TaskStop`** (its `node` child, process 9332,
  kept port 8081). Checked it was Metro's command line, then stopped
  it;
- Metro restarted with `--clear`, loading `.env.development.local`
  first. The bundle built in 37 s.

**R2 before the test** (`list.mjs`, read-only, in Claude's temporary
folder): **0 files.**

### 17. The production test so far, and a layout bug in posts
**You tested as `thenuja`, in a public Room "Test",** not with a `+test`
account.
- **Production (read-only):**
  - 2 posts by `thenuja`: a clip, and a video plus a photo;
  - 3 rows in `media_files`;
  - **R2 holds 3 files, 1,608 KB** (`list.mjs`).
- **So uploads to R2 work on production.**

**"No notifications on the phone":**
- production had created **0 notifications** in 3 hours, so there was
  nothing to send;
- the phone's push token belongs to `thenuja` (12:15:55);
- the app shows notifications even in the foreground
  (`shouldShowBanner: true`).

Notifications come from *other people's* actions. `thenu` asking to
join a Room of yours would make one.

**"didnt you fix the autoplaying":** not yet, by your choice A (with the
clip cache, after 6.4).

**"the size seems broken" — the bug** (in the screenshot):
- the two-item post's box was a narrow column at the card's left edge;
- **cause, in `PostMediaCarousel.tsx`:** the box was `width: '100%'`
  plus `aspectRatio` plus `maxHeight`. A video in a regular post keeps
  its own shape (it isn't cropped to a feed shape), and a screen
  recording is about 1 : 2.2. Once the cap bit, the layout engine kept
  the ratio and gave up the width;
- **old, and not R2's doing:** any portrait video in a regular post,
  and portrait photos on short screens;
- **fixed (you OK'd it):**
  - the box measures its width and sets height = min(width ÷ shape,
    cap);
  - before the first layout it uses the ratio alone (no cap), so the
    first layout measures the full width;
  - the `cardHeight` state is gone (the height is computed);
  - a video's stored `videoAspect`, when there is one, now wins over
    its raw track size;
- **checked:** typecheck and lint clean, compiler 123/0. Screenshots on
  the A14 after Fast Refresh: the clip post full width as before; the
  two-item post full width, the video letterboxed with dark side bars.

**The "Test" Room:** you chose invite-only. You'll switch it in its
settings, and Claude checks it read-only.

**A web error, open:**
- Metro's log has `Web ERROR` with an empty message, its code frame on
  the carousel's `FlatList` (`PostMediaCarousel.tsx:223`), from
  `RoomHome` in the browser;
- **not CORS:** on the web, expo-image only `fetch()`es an image that
  has headers (`node_modules/expo-image/src/web/hooks.ts`). Ours have
  none, so it uses a plain `<img>`;
- **not yet known** whether it came before or after the layout change.

### 18. The production test finished, and slice 6 closed
**You:** "I tested all the things". Production (read-only):

| Kind | `media_files` | R2 |
|---|---|---|
| post-media | 4 (jpeg, mp4) | 4 files, 1,674 KB |
| message-media | 2 (jpeg, m4a) | 2, 96 KB |
| profile-media | 2 | 2, 60 KB |
| room-media | 1 | 1, 17 KB |
| story-media | 1 | 1, 88 KB |

- **"Test" is `invite` now.** Its banner is set, its picture isn't;
  `thenuja`'s profile picture and banner are both set.
- **4 notifications, all for `thenu`** (3 `new_post`, 1 `new_story`),
  plus 2 chat events. Each push call answered "no registered devices":
  `thenu` is on the web, and the phone is registered to `thenuja`.
  Correct behaviour.
- **The web error didn't come back.** Metro shows the web app
  reloading with the fix (lines 45–51) and no `ERROR` after it.

**Docs:**
- **`CLAUDE.md` "Media":** production on R2 since 2026-12-02.
- **`docs/architecture.md`:** the media row rewritten for R2.
- **`docs/roadmap.md`:**
  - "Current focus" says Phase 11 is done (one put-off check), next the
    APK Beta Phase;
  - slice 6 and 6.4 ticked, with the details;
  - "R2 bucket provisioned" ticked.
- **`docs/hosting.md` step 10:**
  - done;
  - the five secrets, the push-then-deploy order, "CORS not set" and
    why;
  - how to list the bucket, and how to rotate the key.
- **`docs/decision-log.md`:** "Slice 6.4", with the layout bug.

**One slip:** a `node -e` edit of the roadmap broke on apostrophes
inside bash single quotes, and changed nothing. The same edits were
made with the editor instead.

### 19. "When will we do the autoplay?", and the commit
**Autoplay: next.** It's the APK Beta Phase's first item, with the clip
cache (option A).
- **Suggested split:** do the cache and autoplay first (no new native
  library). Compression needs one, and so a new dev client, so it comes
  separately, with your OK.

**You said:** "Commit and push".
- **Scanned:** none of the three R2 values or the production anon key
  appear in any of the 26 files (compared, not printed), and no
  personal details.
- **One commit, no co-author line, pushed:** 6.3, the layout fix, the
  6.4 docs and this journal.
- **It's `9cd2000`.** `mobile-ci` on it passed: `npm ci`, lint,
  typecheck, compiler.

### 20. The clip cache and autoplay: what expo-video 57 does
**You asked for the plan.** Read first, from the installed
`expo-video` 57.0.3 (types and native source):
- **`useCaching: true` on a source** (Android and iOS, not the web).
  The cache is 1 GB by default, evicted least-recently-used first, and
  can be resized with `setVideoCacheSizeAsync()` (only while no player
  exists).
- **There's no cache-key option.**
  - **Android:** `CacheDataSource.Factory` with no key factory, and no
    `setCustomCacheKey` on the media item. So the key is the full URL,
    query included.
  - **iOS:** the cache file is a SHA-256 of `url.absoluteString`
    (`VideoAsset.pathForUrl`).
- **So a URL signed again with a new date and signature is a new cache
  entry.** Loops in one player do hit. The feed and the clips viewer,
  or tomorrow's feed, don't.

**Plan given in the chat:**
- view URLs for videos made stable for a time window, so they're the
  same URL wherever and whenever they're signed;
- `useCaching` on every stored-video player;
- the cache size;
- then autoplay.

### 21. Built: stable video URLs, the video cache, feed autoplay
**You chose:** 1a (a day-stable video URL, valid 48 h), 2a (clips and
videos in posts autoplay), 3a (a 512 MB cache). Then: build.

**Server:**
- **`_shared/storage.ts`:** `presignStableRead()`, signed as of 00:00
  UTC today for `STABLE_READ_TTL_SECONDS` (48 h). Uses `aws4fetch`'s
  `datetime` option (checked in its source).
- **`media/index.ts`:** `sign_read` uses it for `.mp4`; everything else
  stays 1 h.
- **`phase11_slice6_live.js` (+7 checks, 40 in all):**
  - two requests a second apart, and another member, get the identical
    URL;
  - `X-Amz-Date` is `20261202T000000Z` and `X-Amz-Expires` is `172800`;
  - the bytes come back, and a range request gets `206`;
  - the outsider still gets nothing, and a photo stays at 3600 s.
- Local only so far. **Production needs a deploy of `media`,** with
  your OK.

**App:**
- **`components/Icon.tsx`:** `volume` and `volumeOff`.
- **New `lib/feed-sound.ts`:** muted by default, one setting, in
  memory, via `useSyncExternalStore`.
- **New `hooks/use-app-active.ts`.**
- **New `lib/video-cache.ts`:** `setVideoCacheSizeAsync(512 MB)`,
  called once at module level in `app/_layout.tsx`, before any player
  exists, and not on the web.
- **`components/PostMediaCarousel.tsx`:**
  - an `autoplay` prop;
  - `useCaching` for http(s) sources;
  - in the feed: loop, muted, `audioMixingMode: 'auto'`, play while
    it's the post on screen, pause otherwise;
  - `FeedMuteButton` at the bottom right, raised above the native
    control bar on a video in a regular post.
- **`components/PostCard.tsx`:** passes `autoplay`; the clip's ▶ badge
  hides while it plays.
- **`app/c/[communityId]/index.tsx`:** the topmost post at least 60%
  visible (`onViewableItemsChanged`) plays, while focused
  (`useIsFocused`) and the app is active.
- **`clips.tsx`, `story.tsx`:** `useCaching: true`.
- **The profile page** shows thumbnails, not cards, so it has no
  autoplay.

**A compiler refusal, fixed:**
- `player.muted = …` in an effect hit `react-hooks/immutability`
  ("`player` cannot be modified"), which would leave the whole carousel
  uncompiled;
- the player is a native handle, changed by assigning properties, like
  a DOM node. So the assignment moved to a module-level
  `setPlayerMuted()`, with a comment;
- typecheck and lint clean; the compiler shows 126 components, 0
  skipped.

**To measure the cache:**
- the app on the local stack (`.env.development.local` parked as
  `.env.hosted.local` again);
- the previous session's Metro (process 16364, production settings)
  was still holding 8081: checked its command line and stopped it;
- Metro restarted with `--clear` (`.env.local` only); the bundle built
  in 46 s;
- a counter (Claude's temporary folder) counts the local storage log's
  GET lines for mara's 11.5 MB clip in Grit Club. Checked with one
  test request first: it counted 1. The byte field is `content_length`,
  so that was fixed. Then the baseline was reset.

### 22. The first viewing, and how a feed clip should respond to taps
**The counter's first reading: 3 requests, "22.6 MB".** It's really
one download. All three came at 10:36:13:
1. a GET of the whole file (`200`), which the player cut short once it
   had the start;
2. `bytes=11835674-11839827` (4 KB): the MP4's index is at the end of
   the file (not "faststart");
3. `bytes=40-11835673`: the rest.

My counter added up the *announced* `content_length`, not the bytes
actually sent, so 22.6 MB overstated it. Read the request times and
ranges, not the sum. The index at the end costs an extra request.
Compression (later) can write files with it at the start.

**You described the behaviour you want for a feed clip:**
- it plays by itself, with **no button shown** while it plays;
- **a tap in the middle pauses** it (and resumes it), in the feed;
- **a tap anywhere else on the video opens the clips page;**
- the mute button stays.

**Today:**
- the old ▶ badge (`PostCard.tsx`, the clip's "tap to play" hint from
  before autoplay) shows until autoplay starts;
- any tap on the clip opens the clips viewer;
- there's no way to pause in the feed.

**Plan given in the chat:** `PostMediaCarousel.tsx` gains a centre
zone and a ▶ only while you've paused it; `PostCard.tsx` loses the
badge.

### 23. Built: pause in the middle, the clips page elsewhere
**You said:** an icon only while paused, nothing otherwise. I used ▶,
the "paused, tap to play" symbol. Two bars would be a one-word change.
- **`PostCard.tsx`:** the ▶ badge shows only where cards don't
  autoplay (`autoplay === undefined`, e.g. the composer's preview).
  None in the feed.
- **`PostMediaCarousel.tsx`:**
  - `pausedByTap` state, forgotten when the post leaves the screen.
    It's reset while rendering when `autoplay` changes, React's pattern
    for state that follows a prop, not an effect;
  - `playing` also needs `!pausedByTap`;
  - a new `FeedPauseZone`: a centred square a third of the clip's
    shorter side. Its own `Pressable` takes the tap (pause and resume),
    so the card's `onPress` (the clips viewer) gets every other tap;
  - ▶ only while paused;
  - clips only: a video in a regular post keeps its native controls.
- **Checks:** typecheck and lint clean; the compiler shows 127
  components, 0 skipped.

### 24. Step B: the cache works
**You:** "B doned". The storage log for mara's clip, from the baseline
to 10:45:38 UTC:
- **only** the three 10:36:13 requests (step A's one download);
- **nothing after**, through the loops, scrolling away and back, the
  clips viewer, Home and back, and the app closed and reopened;
- Kong shows 11 calls to `media` in that time: the app signed URLs 11
  times, and the clip's was the same every time.

Before this, each of those would have been a new 11.8 MB download.

**`run.js --live`: 662 of 662** (655 plus the 7 stable-URL checks),
with the data before and after the same.

**Docs:**
- `docs/decision-log.md`: "The clip cache and feed autoplay";
- `docs/roadmap.md`: a note on the clip item (cache and autoplay built;
  left: the production deploy, and compression);
- `docs/architecture.md`: the media row (video URLs and the cache);
- `CLAUDE.md` "Media": why video URLs are day-stable;
- the tests README: 662, and the `phase11_slice6_live` row.

### 25. `media` on production, the app back on production, commit and push
**You said:** "deploy media, then commit and push".
1. **`supabase functions deploy media --use-api --remote --yes`:**
   bundled with `_shared/storage.ts`. Over HTTPS it still answers
   `401` to no key and to the anon key with no session. Production's
   video URLs are now day-stable too.
2. **The app back on production:**
   - **the local Metro's child survived `TaskStop` again** (process
     23840). Checked its command line, then stopped it;
   - `.env.hosted.local` renamed back to `.env.development.local`, and
     `adb reverse tcp:54321` removed;
   - the reverse list came back empty: the phone had reconnected, which
     drops them all. `tcp:8081` was added again;
   - Metro restarted with `--clear`, loading `.env.development.local`
     first. The bundle built in 37 s.
3. **One commit, no co-author line, pushed.** Scanned first.
   - It's `932a7d1`.
   - `mobile-ci` on it passed: `npm ci`, lint, typecheck, compiler.

**You asked why the exit-condition item isn't ticked.** Its check is a
sign-up with an address you don't control. Every one so far used your
own: your Gmail, its `+test` alias, your IIT address. Outlook and Yahoo
are untested.
- **Two ways to close it:** do the check with a friend's address, or
  accept the risk and tick it with "Outlook/Yahoo untested" noted.
- Asked which.

### 26. Phase 11 closed: a friend's Outlook-hosted inbox got the code
**You:** a friend signed up with their own address; the email reached
their inbox, and they logged in.

**Production (read-only, email domains only):**

| Account | Domain | Created | Code entered |
|---|---|---|---|
| the friend's account | `students.nsbm.ac.lk` | 16:33:44 | 16:34:12 |
| the typo account | `student.nsb.ac.lk` | 16:32:18 | never |

**MX lookups (public DNS):**
- `students.nsbm.ac.lk` → `…mail.protection.outlook.com`: Microsoft
  365, **the untested case, now passed**;
- `student.nsb.ac.lk` → **no mail servers.** A typo, so that code could
  never arrive. that account stays unconfirmed.

**Docs:**
- **`docs/roadmap.md`:**
  - the exit-condition item ticked;
  - the Phase 11 heading "✅ done (2026-12-02)";
  - "Current focus" is now the APK Beta Phase;
  - "Where Phase 11 stands" updated.
- **`docs/decision-log.md`:** "Phase 11 closed", noting that unconfirmed
  sign-ups pile up with no cleanup job.
  - My first wording also suggested showing the address on the code
    screen. `confirm-email.tsx` already does ("We sent a 6-digit code
    to …"), so that was removed.

### 27. Question: what's left to do now?
**Answered from the roadmap's open items:**
- APK Beta Phase: 10;
- Business & legal track: 16 (5 in part A);
- Phase 12: 22;
- Phase 13: 5;
- plus one old item each in the Bones Phase (image variants, blocked
  on a paid feature) and Phase 2.

The list, in the order suggested, is in the chat.

### 28. The two test accounts deleted, and Phase 11 committed
**You said:** "delete those unwanted accounts from production and
commit and push phase 11 work. can you try again". Taken as both test
accounts from the friend check: the typo account and the friend's account,
which the check's own steps say to delete afterwards.

**Read-only first:** neither had memberships, Rooms, posts, messages,
stories or files. The friend's account had 1 push token: the friend signed in on
your A14.

**`supabase db query --remote --yes`:** `delete from auth.users where
id in (select id from public.profiles where handle in (<the two handles>))`. It returned the two email domains. The Auth user's
deletion cascades the profile and the push token. There was no content,
so `delete_account_data()` wasn't needed.

**Read-only after:**
- 2 accounts, `thenu` (app admin) and `thenuja`;
- no leftover profiles;
- **0 push tokens.** The A14's registration went with the friend's account, so sign
  in on the phone again and it re-registers.

**The roadmap item** notes the deletion.

**Committed and pushed:** the Phase 11 docs and this journal.

### 29. The Phase 11 write-up
**You said:** "go ahead and do all the write ups". The only finished
phase without one was Phase 11 (`docs/phase/` has 00–10 and Bones).

**New `docs/phase/phase11.md`,** in the same shape as `phase10.md`:
1. what was produced, slice by slice;
2. twelve decisions and their reasons;
3. a code walkthrough of seven pieces;
4. the bugs and findings;
5. what was actually verified, and the known limits;
6. concepts for the APK Beta Phase;
7. what's next.

**Written from the decision-log entries for slices 1–4 and 2026-11-26,
and this week's work. Checked against the data before committing:**
- the first draft said a story video was tried on production. It
  wasn't: the stories tested were photos, on both stacks;
- corrected to say so, and that it uploads through the same function as
  the post clips that were tested.

**Pointers added:** the roadmap's "Current focus", and
`notes/notebook/README.md` (phase00 … phase11).

### 30. Questions: the image-variants item, the business track, the closed test
**"Why is the image loading/caching item unticked?"** Not missed:
- the cache policy and placeholders were done on 2026-09-15;
- right-sized variants were blocked on a paid Supabase feature;
- R2 doesn't resize either, and Cloudflare's resizing would mean public
  or custom-domain URLs, round the `media` gate;
- photos are already at most 1080 px, 10–90 KB on production.

Options given: leave it open, move it to Phase 13 (suggested), or build
upload-time thumbnails now. No answer yet.

**"Can we go to Phase 12 before the business track?"** Mostly yes:
- the next phase is the APK Beta Phase, which needs nothing from the
  track;
- **part A** must come before the $25, because the account type and
  payments country can't be changed after;
- **parts B and C** must come before the closed test;
- suggested: start part A now, alongside the APK work.

**"How do we do the 12-testers, 14-days closed test?"**
- **Read today on Google's Play Console Help** (14151465, 9845334),
  via a page reader: 12 testers opted in continuously for the 14 days
  before applying; someone who leaves doesn't count; there are three
  sets of questions after; review is usually ≤7 days.
- **Organisation accounts:** the page doesn't say they're exempt. It
  covers personal accounts only.
- **The roadmap's closed-test item** has the details.
- **The plan is in the chat:** recruit 15–20 through the APK Beta
  Phase, a Google Group, tasks and a feedback channel, an update during
  the test, notes for the questions.

### 31. Question: how does Google know the test happened?
**Because it all happens inside Google Play:**
- the closed test is a track in Play Console;
- testers opt in through Google's link with their Google accounts, so
  Google records who and when;
- they install from the Play Store;
- Play Console counts the opted-in testers and their continuous days;
- crashes reach Google through Android vitals.

**Engagement:** Google asks about it and can require continued testing.
It doesn't publish exactly what it measures. The answers to the
questions after the test are reviewed.

**For Chasien:**
- the private APK round is sideloaded, so Google never sees it, and it
  doesn't count;
- the same testers have to opt in again through Play for the 14 days
  that count.

### 32. Question: do we pay to be on Google Play?
**Google Play and the Play Store are the same thing.** Play Console is
the developer side.
- **$25, once,** for the developer account. It covers every app, with
  no yearly fee. It's needed before the closed test.
- **Publishing is free.** Google keeps 15% of subscription sales, and
  RevenueCat 1% only above $2,500 a month.
- **The private APK round is $0** and doesn't touch Play. Google's
  sideloading verification is free for up to 20 devices, and Sri Lanka
  isn't enforced yet (roadmap, APK Beta Phase).
- **Apple:** $99 a year, set aside.

### 33. Your path to Play, and the clip compression plan
**You summed it up:** a private APK for 5–6 close friends first, then
the $25 and the Play closed test with 15–20 testers. Confirmed, with
part A before the $25 and parts B and C (privacy policy, Data safety,
content rating, age) before the closed test. Asked whether to record
the 5–6 → 15–20 shape in the roadmap.

**You asked to plan clip compression.** Read first:
- **Today:** video goes up as recorded, through `uploadLocalFile`
  (post clips in `lib/media.ts`, story videos in `lib/stories.ts`).
  `MAX_CLIP_SECONDS = 60` exists only to keep a raw file under 25 MB.
  The composer already shows a status line ("Uploading…").
- **Expo 57.0.12, RN 0.86.2.** No video-compression module is in the
  app.
- **`react-native-compressor`,** from its GitHub README and releases
  (the npm page refused the fetch):
  - 2.0.6, 2026-11-02; releases in June, July, October and November
    2026;
  - "New Architecture (Turbo Module) Supported";
  - 2.0 needs `react-native-nitro-modules`, RN 0.75+, Android SDK 24+;
  - an Expo config plugin, then a new native build;
  - `Video.compress(uri, { compressionMethod: 'manual', maxSize, bitrate,
    preserveMetadata }, onProgress)`;
  - `preserveMetadata: false` drops GPS location and creation date;
  - `getVideoMetaData`, and cancellation;
  - **not stated:** the container and codecs, faststart, rotation
    handling, the licence. To check when installing and testing.
- **The plan is in the chat.** Three choices for you: quality, what
  happens if compression fails, and the clip length.

### 34. Clip compression: your choices, and the build
**You chose:** 720p at about 2 Mbit/s (about 15 MB a minute); if
shrinking fails, upload the original when it's 25 MB or less; keep
60 seconds.

**Installed** with `npx expo install`:
- `react-native-compressor` 2.0.6 and `react-native-nitro-modules`
  0.37.2 (which brings `nitro-core`). All MIT. The install added the
  config plugin to `app.json`; it turns out to do nothing at all, the
  native code is linked by autolinking.
- `expo-file-system` 57.0.7, to delete the shrunk copy after upload. It
  already came with `expo`, so nothing new in the build.
- The first `expo install expo-file-system` printed a spawn error;
  running it again finished cleanly. `npm ls` shows one copy of each.

**Read the library's Android code** to answer what its README doesn't:
- **Output:** H.264 in an MP4, then rewritten with its index at the
  front ("streamable"), so a player can start before the download ends.
- **Rotation:** for a portrait recording it swaps width and height and
  applies the rotation, so the shape should stay right. To check on the
  phone.
- **Audio** is copied as it is, not re-encoded. (An unusual sample rate
  would be dropped; phones record 44.1 or 48 kHz, which are fine.)
- **Frame rate** kept up to 60.
- **Output file:** one `.mp4` in the app's cache folder. The library's
  `clearCache()` empties a whole folder, too broad, so the app deletes
  just that file.
- **It needs a `file://` path.** The gallery grid and the camera both
  give one on Android.
- **Importing it on web throws** (it builds its native object at
  import), so it's loaded with `import()` only on the phone, like
  `expo-notifications` in `push.ts`.

**The code:**
- `lib/mediaUtils.ts`: `uploadVideoFile()` shrinks (longest edge 1280,
  2 Mbit/s, `preserveMetadata: false`, a progress event every 5%),
  uploads, then deletes the copy. If shrinking fails it uploads the
  original, or says "This video is over 25 MB and couldn't be made
  smaller" when it's over the limit. `videoStatusLine()` formats the
  progress line.
- `lib/media.ts` (`uploadPostMedia`, now with an options object) and
  `lib/stories.ts` (`createStory`) use it.
- The composers show "Preparing clip… 40%" (clip tab), "Preparing
  video… 40%" or "Preparing 2 of 3… 40%" (post tab), and "Preparing
  video… 40%" (story), then their usual "Uploading…".
- `constants/limits.ts`: `MAX_VIDEO_BYTES` and the message; the
  `MAX_CLIP_SECONDS` comment no longer says there's no compression.
- **No server change:** no migration, policy or function. Who can see a
  file is still `media_access()`.
- Typecheck, lint and the compiler check (127 components, 0 skipped)
  pass.

**Problems on the way:**
- **Metro was stale after the installs:** it said `expo-file-system`'s
  `src/index.ts` didn't exist (it does) and a web bundle request hung.
  Stopped it (its `node` process outlived the task again, gotcha 4,
  ended by hand).
- **No `android/` folder,** so `expo prebuild --platform android`
  first, then Gradle directly (gotcha 12's route).
- **The build's `JAVA_HOME`:** the runbook's Android Studio path doesn't
  exist on this laptop, and your user `JAVA_HOME` now points at JDK 8
  (Eclipse Adoptium), not the JDK 21 set up on 2026-11-24. Something
  changed it. The build uses JDK 21 for its own session only.

### What's next
- **You:** sign in on the A14 again (push re-registers).
- **Test on the A14:** a 60 s clip, a story video, a multi-item post;
  size before and after, time, quality, portrait shape, feed autoplay.
- **Your answers:** the image-variants item; starting part A; recording
  the 5–6 → 15–20 shape. Decide on a personal or organisation account
  soon (the D-U-N-S number can take 30 days).
- Commit and push when you say.

---

## 2026-12-01 — Back to building: where things stand

### 1. The question
The last session stalled. You asked for a map of where the app stands
before any building starts again.

### 2. What was checked (read-only)
- **Git:** `main` = `origin/main` at `f88bba6`. Nothing new on GitHub,
  so the other laptop hasn't pushed anything since. No stash.
- **Uncommitted:** only the 2026-11-30 study work:
  - `notes/notebook/`;
  - this journal;
  - the one-line `CLAUDE.md` change that mentions the notebook.

  **No half-finished code anywhere.** The stall left nothing broken.
- **This laptop:**
  - Docker is installed but not running, so the local stack is down.
  - Supabase CLI 3.3.0 (3.4.0 is out).
  - `mobile/node_modules` is present.
  - `mobile/.env.local` points at the local stack. There's no
    `.env.development.local`, so no dev session against the hosted
    project is set up here.
- **The code:** 91 migrations, 9 Edge Functions, 34 screens. No
  `mobile/eas.json` yet.
- **Study:** session 1 of 17 is written. Its six questions aren't
  answered yet.

### 3. Where the roadmap stands
- **Phases 0–10:** done.
- **Phase 11** (the hosted backend):
  - slices 1, 2 and 4 are done;
  - slice 3 is missing only the app admin on production;
  - slice 5 has the keep-alive. Still to do: the app against the hosted
    backend, Phase 2's auth checks there, a real domain-verification
    email, a push notification, and backups;
  - slice 6 (R2) hasn't started.
- **Next:** the APK Beta Phase (clips compressed and cached first), the
  Business & legal track alongside it, then Phase 12 (Play, and the
  subscriptions to create Rooms).

### 4. Question: does removing the co-author line remove the commits?
**No.** The code and docs in them stay exactly as they are.
- **What changes:** a commit's id (its hash) is computed from its
  message too. A new message means a new id, and every commit after it
  gets a new id as well, because each one points at the one before it.
- **So five commits would get new ids:**
  - the three with the line: `da77441`, `0c63da0` and `9665ee0`;
  - the two after them, `9f06b59` and `f88bba6`, whose messages don't
    change.

  Every file stays the same.
- **What it costs:**
  - **a force-push of `main`,** because GitHub's `main` would no longer
    match;
  - **the other laptop:** its clone still has the old ids. It needs
    `git fetch` then `git reset --hard origin/main`, with nothing
    uncommitted there first;
  - **old ids in the text:** `docs/hosting.md` cites `9665ee0` once, and
    this journal cites the five ids about 20 times. They'd point at
    commits that are no longer on `main`;
  - **the old commits don't vanish at once.** GitHub can still show them
    by their old id for a while, and any clone or fork made before keeps
    them. The repo is public.
- **Not done.** Waiting for your decision.

### 5. Removed the co-author lines, without touching the code
You said: go ahead, and don't break the codebase.

**How it was done:**
- **No other old commit had the line.** All 126 commits on `main` were
  searched. Three older ones matched "Generated with", but that was
  "regenerated with npm", not Claude.
- **Backup first:** a local branch, `backup/before-coauthor-removal`,
  at the old `f88bba6`. Not pushed, because pushing it would put the old
  commits back on GitHub.
- **Rebuilt the five commits with `git commit-tree`.** It makes a commit
  from an existing snapshot of the files, without touching the working
  folder. So the uncommitted notebook and journal stayed put. Each new
  commit has:
  - the same files;
  - the same author, committer and dates;
  - the old message, minus the `Co-Authored-By: Claude` line.

**Checked before moving `main`:**
- each pair has the identical file snapshot (the same tree id);
- `git diff` between the old and new tips: **empty**;
- the only message change is the removed line and the blank line above
  it. The two later commits' messages are byte-for-byte the same;
- no `Co-Authored-By: Claude` line left anywhere in the history.

**Then:**
- moved `main` to the new chain. `git status` was the same as before;
- pushed with `--force-with-lease`. It overwrites GitHub only if
  GitHub's `main` is still the old `f88bba6`, so nothing pushed from
  elsewhere could be lost;
- GitHub's `main` is now `b0da531`, the same as this laptop.

**Old → new ids:**

| Old | New | Commit |
|---|---|---|
| `da77441` | `58af892` | Business decisions |
| `0c63da0` | `f3adce1` | Business & legal track |
| `9665ee0` | `3be7ae5` | search_path, keep-alive, phone fixes |
| `9f06b59` | `ccfdbff` | Keep-alive live |
| `f88bba6` | `b0da531` | Journal moved into the repo |

**The old ids in older entries are left as written.** Several record
what happened on that exact commit: CI ran on `9665ee0`, the keep-alive's
first run was on `9665ee0`, and those three commits had the line. Use
the table to find the new commit.
- `docs/hosting.md`'s one mention now names both ids.

**Still to do:**
- **The other laptop:** `git status` (nothing uncommitted), then
  `git fetch`, then `git reset --hard origin/main`. A plain `git pull`
  would try to merge the two histories.
- **Two local branches still hold the old commits:**
  `backup/before-coauthor-removal` and the merged
  `docs/business-decisions`. Neither is on GitHub. Delete them once the
  other laptop is in step.

### 6. Committed the study work
- **Commit `78c9c57`,** "A study notebook, and the co-author lines
  removed from history". It holds `notes/notebook/`, this journal,
  `docs/hosting.md` and `CLAUDE.md`.
- **No co-author line. Not pushed.**
- **Scanned first,** since the repo is public: no keys, tokens, emails,
  user names or local paths.

### 7. Slice 5, planned
You said "phase 05". Taken as **Phase 11's slice 5**, because the
roadmap's Phase 5 (posts) was finished in August.
- **It's checks, not code.** It touches code only if a check fails.
- **Plan given in the chat.** Waiting for your OK on:
  - the production writes: the app admin and a test account;
  - how the anon key gets into `mobile/.env.development.local`.
- **Found while planning:** deleting an account hands each Room it owns
  to another member, or deletes the Room if nobody is left
  (`20260905140500_owner_succession.sql`). So `thenu` leaves the test
  Room before the test account is deleted. Otherwise the Room passes to
  `thenu` and stays on production, because the app has no "delete this
  Room".

### 8. Slice 5 begins: the app admin, and pointing the app at production
**You OK'd it:** "make thenu an app admin on production and create the
test account and Room". Also: push, and the A14 and Docker are ready.
- **Pushed `78c9c57`.**
- **Production before the change (read-only):** 1 account, 0 app admins,
  0 Rooms.
- **`thenu` is an app admin on production** (hosting.md step 6). Done
  with `supabase db query --remote --yes`:
  ```sql
  insert into public.app_admins (user_id)
  select id from public.profiles where handle = 'thenu'
  on conflict (user_id) do nothing;
  ```
  A read-only read-back shows the row. Slice 3 is now complete.
- **`mobile/.env.development.local` created** (git ignores it):
  - the hosted address is filled in;
  - the anon key is a placeholder for you to paste. Its value never goes
    in the chat or the journal.

### 9. The app on the A14, against production
- **You pasted the key.** Checked without printing it: role `anon`,
  project `bihcnyzempsvwhklegkl`, no stray quotes or spaces.
- **The hosted project accepts it:** a read-only call to
  `rpc/text_is_allowed` (the keep-alive's call) answered `200`, `true`.
- **`adb reverse`:** only `tcp:8081`, for Metro. `tcp:54321` (the local
  backend) isn't forwarded, so the phone can't reach the local stack by
  mistake.
- **Metro:** `npx expo start --dev-client --port 8081 --clear`.
  - It printed `env: load .env.development.local .env.local`, so the
    hosted values win.
  - The Android bundle built in 32 s with no errors.
- **The phone:** Wi-Fi is off (`cmd wifi status`), so every request to
  the backend goes over mobile data.
- **Seen, not acted on:** Expo offers 57.0.18 → 57.0.34, plus 26 other
  package updates. That's a separate job, and a new dev client may be
  needed. Not part of slice 5.

### 10. You asked me to check: the app reaches production
- **The phone:** the Home screen, signed in as `thenu`, showing "No
  Rooms yet". That's the session saved on 2026-11-11, still valid.
- **Production (read-only):**
  - that session was refreshed at 21:40 today, so the app did reach
    the hosted Auth;
  - "No Rooms yet" is a real answer, since production has 0 Rooms. A
    failed load would show the Try again screen instead.
- **Just after Wi-Fi went off, the app had no internet for a moment.**
  Metro showed:
  - `Unable to resolve host "bihcnyzempsvwhklegkl.supabase.co"`, twice;
  - the push token fetch failing with `SERVICE_NOT_AVAILABLE`.

  It had recovered by 21:40. The screenshot's status bar shows a Wi-Fi
  icon, so it isn't clear whether that recovery was over mobile data or
  over Wi-Fi.
- **The push token on production** is the one from 2026-11-11. Today's
  refresh failed with the network, and the app tries again on its next
  start.
- **Not done yet:** step 3. There's still one account on production.
- **Then the phone dropped off USB.** `adb` sees no device, which also
  cuts Metro.

### 11. Phone back on USB, over Wi-Fi
- **The A14 is back on USB,** `adb reverse tcp:8081` is set again, and
  Metro is still running.
- **Wi-Fi is on.** The phone resolves and pings
  `bihcnyzempsvwhklegkl.supabase.co`.
- **Wi-Fi doesn't weaken the test.** The app talks only to the hosted
  address (`https://…supabase.co`), never to a LAN IP. So on Wi-Fi it
  still goes over the internet. Mobile data stays an optional extra
  check at the end.

### 12. Question: how does a "+test" address get the code?
- **Gmail ignores everything from the `+` to the `@`.** So mail sent to
  `yourname+test@gmail.com` lands in the inbox of `yourname@gmail.com`.
- **Supabase sees two different addresses,** so it makes a separate
  account. One inbox, two accounts, no new email account needed.
- **The catch:** the part before the `+` must be your own Gmail name.
  The example you typed would send the code to whoever owns that other
  address, which may be a stranger.

### 13. Step 3 passed: sign-up, log in and out, and reset, on production
**You did it on the A14:** sign up, log in, log out, reset the password.

**What production recorded** (read-only, no email addresses printed):

| | `thenu` | `thenuja_test` (a `+` address) |
|---|---|---|
| created | 11-11 | 12-01 21:46:50 |
| code confirmed | 11-11 | 21:47:27, 37 s after sign-up |
| last signed in | 11-11 | 21:49:36 |
| updated | 21:40:38 | 21:49:39 |
| live sessions | **0** | 1 |

**What the times mean:**
- **Confirming needs the right code,** so the code email arrived
  within 37 s, typing included.
- **The reset:** `forgot-password.tsx` calls
  `verifyRecoveryCode()` → `verifyOtp(type: 'recovery')`, which signs
  you in (21:49:36). Then it calls `updateUser({ password })`
  (21:49:39), then `router.replace('/')`. So a reset ends signed in,
  and there's no separate log-in with the new password. Step 4's script
  does that log-in.
- **`thenu` has 0 sessions,** so logging out really ended that session
  on the server, not just on the phone.

**Can't be seen from the database:** `auth.audit_log_entries` has 0
rows today. The hosted project doesn't write the auth audit log to the
database. So the log-in and log-out in between rely on your word.

### 14. Step 4 passed: Phase 2's token checks, on production
**The script:**
- `hosted-token-check.mjs`, in Claude's temporary folder, not the repo;
- you ran it in your own terminal, so the email and password never
  passed through Claude;
- it refuses an address without a `+`, so it can't touch `thenu`;
- it logs out only its own session (`scope=local`);
- it saves results with no email, password or token.

**16 of 16 checks passed:**
- **A wrong password is refused:** `400 invalid_credentials`.
- **The new password signs in.** The token works on Auth (`200`) and on
  the database (`200`, handle `thenuja_test`).
- **A refresh gives a new token, and the new token works.**
- **Edited tokens are refused,** each a real change to the decoded
  contents (phase02.md §5.3's trap):
  - `role` changed to `service_role`: Auth `403 bad_jwt`, database
    `401 PGRST301`;
  - another user's id: `401`;
  - the signature replaced: `403` / `401`;
  - an unsigned token (`alg: none`) claiming `service_role`: `401`;
  - `not-a-jwt`: `403` / `401`.
- **Log out:** `204`. Then the refresh token is refused:
  `400 refresh_token_not_found`.

**For information:**
- **Production signs tokens with ES256,** a public/private key pair.
  The local stack uses HS256, a shared secret (its anon key says so).
- **A token lasts 3600 s.**
- **After log out, the old access token:**
  - **Auth refuses it** (`403 session_not_found`). Newer than Phase 2,
    where Auth still accepted it;
  - **the database still accepts it** (`200`) until it expires, at most
    an hour. That's as expected in Phase 2: the database checks the
    signature, not whether the session still exists.

**Watch in step 5:** every Edge Function except `verify-room-email`
has the gateway check the caller's token (`verify_jwt`, on by default
in `config.toml`). Step 5 is the first function call on production with
an ES256 user token. If the gateway can't check ES256 tokens, the call
fails with "Invalid JWT" before the function runs, so nothing is
written.

### 15. Question: what's `thenu`'s login?
- **The email:** read from production (read-only) and given in the
  chat. It's your main address, without a `+`. Not written here, since
  the repo is public.
- **The password can't be looked up.** Supabase keeps only a hash of
  it, and it isn't in the repo or the docs. If it's forgotten, use
  "Forgot password?" on the login screen, the code flow step 3 just
  checked.

### 16. Step 5 passed: a real domain-verification email
**You:** "it works fine", with two remarks: some delays, and the app
should take you in right after verifying.

**Production (read-only):**

| Time | What |
|---|---|
| 21:56:33 | `thenuja_test` creates "Slice 5 test" (`domain_verified`, `gmail.com`) and is its owner |
| 21:58:41 | `thenu` asks for the email (`request-room-verification`) |
| 21:59:46 | the link is tapped: verified, and `thenu` is a member in the same second |

- **Step 4's ES256 worry is settled.** `request-room-verification`
  checks the caller's token at the gateway, and it accepted `thenu`'s
  ES256 token.
- **(An aside:** my first two queries named columns that don't exist,
  `joined_at` and `state`. `room_memberships` has `created_at` and
  `join_state`. Reading the migration first fixed it.)

**Why the app doesn't take you in after verifying:**
1. **The link's page is a dead end.** `verify-room-email` answers in
   plain text, because hosted Supabase serves an Edge Function's HTML as
   plain text on its default domain (decision-log, 2026-11-10). So it
   can't have a button back into the app. It ends with "Reopen the
   Chasien app to see it."
2. **The app doesn't notice on its own.** `verify-email.tsx` checks the
   membership only when the screen comes into focus (`useFocusEffect`).
   Switching from Gmail back to the app doesn't count as a focus change,
   so the screen stays on "Check your inbox" until it's left and
   reopened.

**Proposed fix (app only, waiting for your OK):**
- a `useOnForeground()` hook;
- the screen re-runs its check when the app comes back to the
  foreground. That check already sends a member into the Room;
- no backend change.

**The delays:** asked where they were felt.

### 17. The delay: (c), the page after tapping the link
**Measured** by requesting the public link with a made-up token. That
does a single lookup, finds nothing, answers `404`, and writes nothing:
- **after a quiet spell:** 1.0 s;
- **warm:** 0.34–0.55 s;
- it runs in Singapore (`x-sb-edge-region: ap-southeast-1`), next to
  the database. Cloudflare's edge is Colombo (`CF-Ray …-CMB`).

**What made it slow for you, most likely:**
- **the function's very first run since it was deployed.** Today's
  21:59 call was the first real one, so it started from cold;
- **Gmail opening a browser tab;**
- **four database calls one after another** for a real verification:
  look up the token, read the Room, mark it verified, write the
  membership.

Only the last one is ours to change.

**Found while reading it** (`verify-room-email/index.ts:75-87`):
- **The two writes are separate, and neither's error is checked.** If
  the membership write fails, the page still says "You're verified!
  You've joined …". A second tap then says "Already verified. You're a
  member", which is false. CLAUDE.md says a multi-step write that must
  hold together belongs in one database function (an RPC).
- **The upsert sets `role: 'member'`.** Someone who became a member
  another way between the email and the tap, and was promoted, would be
  demoted.
- **Checked, and not a problem:** Rooms have no ban today, so a re-join
  through email can't get round one. The only bans are app-wide (Auth
  refuses sign-in) and in sub-groups.

**Proposed (waiting for your OK):**
1. The app fix from item 16.
2. **One database function**, which the Edge Function calls once. It
   does the lookup, the checks and both writes in one transaction, and
   leaves an existing role alone. On an error, it reports the error,
   not a false success. It saves about three round trips, and it needs
   a migration plus a function deploy to production.

### 18. Both fixes built, and checked on the local stack
You said: go ahead with both.

**Fix 1, the app: back in the app means into the Room.**
- **New `mobile/src/hooks/use-on-foreground.ts`:** runs a function
  each time the app returns to the foreground. It's
  `AppState.addEventListener('change')`, with the latest function kept
  in a ref, like `useOnReconnect()`.
- **`verify-email.tsx`:** on returning, if the screen is the one on
  display (`useIsFocused()`, which expo-router 57 exports) and a Room
  has loaded:
  - one `fetchMyMembership()`;
  - `approved` → `router.replace` into the Room;
  - quiet on failure.
- **Checks:** typecheck and lint clean; the compiler check shows 123
  components compiled, 0 skipped.

**Fix 2, the backend: the link's page is one transaction.**
- **Migration `20261201120000_verify_room_email_in_one_transaction.sql`:**
  `confirm_room_email_verification(p_token)`.
  - It's SECURITY DEFINER with a pinned `search_path`.
  - Execute is revoked from `public`, `anon` and `authenticated`, like
    `hit_rate_limit()`. The service role keeps it.
  - It locks the request row, makes the old checks in the old order, and
    does both writes together.
  - On conflict it sets only `join_state`, so an existing role stays.
  - It returns `invalid` / `mismatch` / `already` / `expired` /
    `joined`, plus the Room's name.
- **`verify-room-email/index.ts`:** one `admin.rpc(...)`. Each outcome
  maps to the old texts and status codes. On an error it answers `500`,
  "you haven't joined yet", not a false "joined".
- **New `supabase/tests/phase11_slice5_suite.js`** (18 checks), added
  to `run.js` and to the tests README:
  - **before the migration:** 14 fail (the 4 passes are "nobody got
    in" checks, trivially true);
  - **after:** 18 of 18;
  - **the atomic check:** a trigger made for the test refuses `mara`'s
    membership. The call reports that error, `mara`'s request stays
    unverified, and with the trigger gone the same link joins.

**Local stack:**
- `supabase migration up` applied it.
- **The Edge Function runtime had stopped** (`Exited (255)`).
  running-locally.md's fix, `docker start supabase_edge_runtime_chasien`,
  brought it back.
- **`node supabase/tests/run.js --live`: 555 of 555** (537 before, plus
  18). That includes `phase10_slice6_live.js` opening a real link
  through the new function. The data before and after matches.

**Production:**
- `supabase db push --remote --dry-run` lists only `20261201120000`, no
  seeds.
- Waiting for your explicit OK on the two production writes.

### 19. Both on production
**You said:** "yes, push the migration and deploy verify-room-email to
production".
1. **`supabase db push --remote --yes`:** applied `20261201120000`.
   Read-only afterwards:
   - 92 migrations, the newest `20261201120000`;
   - the function is SECURITY DEFINER with `search_path=public`;
   - `service_role` can run it, `authenticated` and `anon` can't.
2. **`supabase functions deploy verify-room-email --use-api --remote
   --yes`:** only that function. Checked over HTTPS, writing nothing:
   - no token: `400` "Missing verification link.", `text/plain`, still
     public;
   - a made-up token: `404` "This verification link is invalid.", in
     0.90 s cold and 0.36 s warm. That answer came through the new
     database function. A failed call would have been `500`.
3. **The app on the A14** restarted (`am force-stop`, then the dev
   client link), so it loads fix 1 from Metro.

### 20. Both fixes work on the phone, and the docs
**You:** "works fine". Production (read-only) confirms it:
- `thenu`'s membership was re-created at 22:16:58, which shows the
  leave went through `room-membership`;
- the request was verified at the same second, through the new
  function;
- `thenu` has a seat in General, and the member count is 2.

**Docs updated:**
- **`docs/decision-log.md`:** a new top entry, "2026-12-01 — Phase 11
  slice 5, first half".
- **`docs/architecture.md`:** the public function's writes are one
  transaction.
- **`docs/roadmap.md`:**
  - "Where Phase 11 stands" is updated;
  - slice 3 is ticked;
  - a slice 5 note;
  - four of the original items ticked: the functions and app admin,
    the email provider for `request-room-verification`, the app's
    hosted settings, and Phase 2 on the hosted project.
- **`docs/hosting.md`:**
  - step 6 is done (by handle, so no email address in the command);
  - notes under "Checking it".
- **`supabase/tests/README.md`:** the new suite, and 555 checks.

**Ready for step 6:**
- the phone's push token belongs to `thenu` (refreshed 22:16:04);
- Metro also serves the web app at `http://localhost:8081`, with the
  same hosted settings.

### 21. Step 6: the chat push works; the mention isn't on production
**You:** "all notification arrives roughly take 2 seconds".

**Production (read-only):**
- **One message:** `thenuja_test`, 22:23:22.
- **One Edge Function call from the database at 22:23:22, status
  `200`.** That's `notify-new-message`, so the chat push went
  trigger → `call_edge_function()` (Vault) → Edge Function → Expo → FCM
  → phone, in about 2 s.
- **The other calls in the last two hours,** at 20:30 and 21:30, are
  the hourly story cleanup (`200`).
- **But:** 0 posts, 0 comments, 0 notifications on all of production.
  So the post with `@thenu` wasn't saved, and the activity path
  (`notifications` → `notify-activity`) hasn't run.
- **Metro's log shows no error from the web app.**
- **(Aside:** a third wrong guess at a column, `recipient_id`; the
  table has `user_id`. Read the migration first.)

### 22. Step 6 passed (both push paths), and step 7 (the scheduled jobs)
**You:** "i created a poll and it works fine". The earlier check had
simply run before it.

**Production (read-only):**
- one post, a poll with 2 options, by `thenuja_test` at 22:25:51;
- in the same second, a `new_post` notification for `thenu`;
- and an Edge Function call returning `200`, which is `notify-activity`.

| Path | Function | When | Result |
|---|---|---|---|
| chat | `notify-new-message` | 22:23:22 | `200`, on the phone in about 2 s |
| activity | `notify-activity` | 22:25:51 | `200`, on the phone in about 2 s |

Mentions and replies go through the same `notify-activity`.

**Step 7 (`cron.job_run_details`):** all four jobs are active, with
1,003 runs since 2026-11-11 and 0 failures:

| Job | Runs | Last run |
|---|---|---|
| `cleanup-expired-stories-hourly` | 481 | 21:30 today |
| `cleanup-unused-media-daily` | 20 | 09:30 today |
| `purge-old-notifications-daily` | 20 | 09:00 today |
| `purge-rate-limit-counters-hourly` | 482 | 22:15 today |

- **"succeeded" only means the SQL ran.** The two jobs that call an
  Edge Function hand the request to `pg_net`. The story job's calls at
  20:30 and 21:30 answered `200`.
- **The media job's answer is gone:** `pg_net` keeps responses only for
  hours.

### 23. Where the backups go: "a drive"
**You said:** keep the backups in a drive.

**Checked:**
- **This laptop's drives:** `C:`, plus `M:`, a mapped network share on
  an organisation's file server. Not a place for a database dump with
  people's email addresses in it.
- **Google Drive for desktop:** not installed or running.
- **Claude's Google Drive connector:** not signed in for this session.

**So the plan:**
1. Claude writes the dump to a folder outside the repo.
2. You upload it at drive.google.com.
3. The laptop copy is deleted.

Waiting for you to confirm that's what "a drive" means.

**Cleanup not done yet.** Production (read-only) still has both
accounts, 1 Room, 1 post and 1 message.

### 24. Step 9 (cleanup) and step 8 (the first backup)
**Cleanup:** you said "done". Production (read-only) shows:
- one account, `thenu`, still the app admin;
- 0 Rooms, memberships, conversations, posts, polls, messages,
  notifications, verification requests and files;
- 1 push token, the phone's, owned by `thenu`.

So the first account deletion on production worked. The
`delete-account` Edge Function took the test Room with it, because
`thenu` had left first.

**The backup:**
- **Where:** not `M:`, and not Documents. **Documents is redirected
  into an organisation's OneDrive**, so a file there would sync to the
  employer's cloud. It went to a dated folder in the home folder
  instead: outside the repo, outside OneDrive, and temporary until
  uploaded to your Google Drive.
- **No password needed:** `--remote` made a temporary login role.
- **The first data dump held `thenu`'s live session and refresh token.**
  A refresh token signs in as that person, so it was dumped again with
  `-x auth.sessions -x auth.refresh_tokens -x auth.mfa_amr_claims`. A
  restore doesn't need them; people sign in again.
- **What's in it:**
  - `roles.sql`: no passwords;
  - `schema.sql`: 29 tables, 76 functions and 56 policies, including
    today's `confirm_room_email_verification`;
  - `data.sql`: `auth.users` 1, `auth.identities` 1, `profiles` 1,
    `app_admins` 1, `blocked_terms` 52, `push_tokens` 1,
    `rate_limit_counters` 3, `storage.buckets` 5;
  - `README.txt`: what's in it, what isn't (Storage files, Vault, the
    function secrets), and the `psql` restore command from Supabase's
    docs.
- **`pg_dump` warned** about circular foreign keys on `messages` and
  `comments` (replies), which is why the restore needs
  `session_replication_role = replica`.
- **`docs/hosting.md` step 9** now has the commands and these traps.

### 25. Backup uploaded; the app stays on production
- **You uploaded the backup folder to Google Drive.** The laptop copy
  (the four files and two folders Claude made, listed before deleting)
  is deleted, so the only copy is in your Drive.
- **You chose: keep the app pointed at production.**
  `mobile/.env.development.local` stays. What that means:
  - anything done in the app now writes real rows on production;
  - a feature that needs a new migration breaks the app until that
    migration is pushed to production, which needs your OK each time;
  - `run.js` still checks only the local stack.
- **You asked what the "exit condition" means.** Explained in the chat:
  - it's Phase 11's finish line in the roadmap: a stranger can sign up
    for real;
  - everything has been shown except one part: every code email so far
    went to your own Gmail;
  - an email to someone else's inbox, especially Outlook, Yahoo or a
    university address, could land in spam.

### 26. Slice 5 done; the friend sign-up put off
**You said:** do the friend sign-up later. You asked whether "phase 05"
is finished.

**Answer:** slice 5 is done, apart from that one check.
- **Done:** the app on production, the auth checks, the domain email,
  push, the cron jobs, the backup, and the cleanup.
- **Phase 11 itself isn't closed yet:**
  - slice 6 (R2) is left;
  - the put-off check is now an open item after slice 6 in
    `docs/roadmap.md`, so it isn't forgotten. That's a sign-up with
    someone else's email, ideally a university address: does the code
    arrive, and in the inbox or spam?
- **`docs/roadmap.md` updated:** slice 5 ticked, and "Where Phase 11
  stands" now says slice 6 is next.

**Pronouns fixed.** Two places guessed at a pronoun where a name
belongs:
- the roadmap said "he" for you;
- the new suite's labels used "his/he/her" for the seed accounts.

Both now use names. The suite still passes, 18 of 18.

### 27. The university's email, and what it means for sign-up email
**You shared** your IIT address, to show the format. The address itself
isn't written here (the repo is public). Two public DNS lookups:

**`iit.ac.lk`'s mail servers (MX)** are all Google's
(`ASPMX.L.GOOGLE.COM` and its alternates). So IIT runs on Google
Workspace.
- An email to an IIT address goes through the same filtering as the
  Gmail inbox that has received every code so far.
- That makes IIT students, the first audience, the low-risk case.
- Outlook and Yahoo are the untested ones.

**`chasien.com`'s sender records:**
- **SPF on `send.chasien.com`:** Resend's sending servers.
- **SPF on the root:** Namecheap's mail forwarding.
- **DKIM at `resend._domainkey`:** present.
- **DMARC:** `p=none`, which reports but doesn't instruct anyone to
  reject.

That's all three of the records Gmail's sender rules ask for.
Tightening DMARC later (`p=quarantine`) makes forged mail claiming to
be from `chasien.com` easier to reject. Not urgent.

**For domain-verified Rooms:** student addresses are on `iit.ac.lk`
itself, not a subdomain. The check compares exactly the part after the
`@` (`request-room-verification` and `confirm_room_email_verification()`),
so a Room requiring `iit.ac.lk` admits them. An address on a subdomain
wouldn't match.

**`docs/roadmap.md`:** the open item now notes this.

### 28. Committed slice 5
- **Commit `50c8550`,** "Phase 11 slice 5: the app on production, and a
  verification link in one transaction".
- **12 files:**
  - the hook and the screen;
  - the migration and the Edge Function;
  - the suite, `run.js` and the tests README;
  - four docs, and this journal.
- **No co-author line. Not pushed.** `main` is 1 ahead of
  `origin/main`.
- **Scanned first:** no keys, real email addresses, user names or work
  details. `mobile/.env.development.local` (it holds the anon key)
  stays ignored.

### 29. Question: is anything left in slice 5?
**No.** Checked against the roadmap's unticked Phase 11 items rather
than from memory. Three were open:
- **slice 6 (R2), and the R2 bucket:** slice 6's;
- **the sign-up with someone else's email:** put off by you, an open
  item;
- **"Plan for the free tier's realities"** (pausing, backups): this one
  was slice 5's, done but never ticked.
  - Ticked now. The keep-alive handles pausing, and hosting.md step 9
    has the backups.
  - "Periodic" backups are a habit, not a scheduled job, since a dump
    holds people's emails. Suggested: monthly, and before every
    migration pushed to production.
  - The pause terms weren't re-read.

### 30. Signed up with the IIT address; "no Rooms in Explore"
**You:** logged in with the student email, but Explore shows no Rooms.

**Production (read-only, email domains only):**
- a new account, handle `thenuja`, `iit.ac.lk`;
- created at 22:46:40, code confirmed at 22:46:58. The code reached the
  IIT inbox and was typed in within 18 s;
- **0 Rooms on production.**

**So it isn't a bug.** Explore lists only Rooms that exist. The only
one, "Slice 5 test", went with the test account in item 24.

**Before creating a Room on production:**
- it's real, and listed in Explore for everyone (public, request and
  domain-verified ones);
- the app has no "delete Room". One goes away only with its owner's
  account, and only if no member is left to inherit it.

**Asked:** inbox or spam? And keep the `thenuja` account, or not?

**Your answers:**
- **The IIT code arrived in the inbox,** not spam. So email to a
  university address works: same Google filtering as Gmail (item 27),
  and here it is in practice.
- **Keep `thenuja`.** Production now has two real accounts: `thenu`
  (Gmail, app admin) and `thenuja` (IIT).
- **The roadmap's open item** notes this. It stays open for someone
  else's address, ideally Outlook or Yahoo.

### 31. Everything committed and pushed
**You said:** commit and push everything, and bring GitHub up to date.
- **One more commit** holds the last roadmap tick (the free-tier item),
  the IIT sign-up note, and this journal's items 29–31.
- **Scanned first:** no keys, real email addresses, user names or work
  details.
- **Pushed with `50c8550`,** so `main` = `origin/main`.
- **No co-author line** on either commit.
- **CI (`mobile-ci`) on `e4ab032` passed:** `npm ci`, lint, typecheck
  and the compiler check. Checked through GitHub's public API, since
  `gh` isn't installed on this laptop.

**For the other laptop:**
- its `main` is still on the history from before today's id rewrite;
- so run `git fetch`, then `git reset --hard origin/main`, not
  `git pull`, with nothing uncommitted there first (item 5).

### 32. Question: is slice 6 (R2) a big part?
**Yes, the biggest in Phase 11.** Measured in the code:
- **The app:** only `lib/media.ts`, `lib/mediaUtils.ts` and
  `lib/roomMedia.ts` call Storage.
  - 2 `upload`, 1 `createSignedUrls`, 11 `remove`;
  - the seam is `uploadBase64` / `uploadLocalFile` / `signBucketUrls`.

  Small.
- **The protection is the big part.** 18 RLS policies on
  `storage.objects` across 5 buckets (`post-media`, `story-media`,
  `message-media`, `room-media`, `profile-media`) gate files by
  membership. R2 knows nothing about members. So a new Edge Function
  checks membership, then hands out presigned R2 URLs. It's the core of
  Room isolation for files.
- **Three migrations read `storage.objects`:**
  - account deletion (`20260922120000`);
  - the upload limits (`20261002140200`);
  - the unused-media cleanup (`20261002140300`).

  With R2 they need our own table of files.
- **4 Edge Functions delete files:** `cleanup-expired-stories`,
  `cleanup-unused-media`, `delete-account`, `moderate`.
- **Local development:** R2 can't run locally, so it needs an
  S3-compatible stand-in in Docker.
- **Tests:** the file security tests are rewritten.
- **The Cloudflare account** probably needs a payment card even on the
  free plan. To be checked.
- **Production has 0 files,** so there's nothing to move.
- **Estimate:** several sessions, in 3–4 sub-slices.

**Raised, not decided:**
- **The reason for the order may not hold.** The 2026-11-24 order (R2,
  then clip compression and caching) rests on "R2 changes the URLs a
  cache has to recognise". But photos are cached by file path
  (`cachedImageSource()`), and clips could be too.
- **So another order is possible:** compress and cache clips first,
  give the APK out on Supabase Storage and measure real use, then R2
  before the public Play release.
- **The risk:** heavy clip sharing reaches the free limits during
  testing.
- **Your decision;** the 2026-11-24 plan stands unless you change it.

### 33. Slice 6 (R2), planned
**You chose:** plan slice 6 now, keeping the 2026-11-24 order (R2
before the APK).

**What protects files today** (read from the migrations):
- **5 private buckets:** `post-media` and `story-media` (25 MB),
  `message-media` (10 MB), `room-media` and `profile-media` (5 MB), each
  with a list of allowed types.
- **Paths are `<room or conversation>/<uploader>/<random>.<ext>`.**
  `profile-media` is `<user>/…`.
- **Each bucket has rules for read, upload and delete:**
  - read: members only. `room-media` is also readable when the Room is
    public, request or domain-verified; `profile-media` by anyone signed
    in;
  - upload: your own folder, where you're allowed (posting rights,
    room admin, a conversation participant);
  - delete: your own files.
- **One more rule caps everyone at 50 uploads a day**
  (`within_upload_quota()`).
- **Three database functions read `storage.objects`:** the quota,
  `unused_media()` and the account-deletion file list.
- **4 Edge Functions use Storage:** cleanup of stories, cleanup of
  unused media, account deletion, and `moderate` (signing evidence for
  an admin).
- **The app's seam:**
  - `uploadBase64`, `uploadLocalFile` and `signBucketUrls` in
    `lib/mediaUtils.ts`;
  - `cachedImageSource()`, which reads the cache key out of the signed
    URL's shape;
  - two deletes (`deletePostMedia`, `deleteRoomMedia`).

**R2 facts, from Cloudflare's docs:**
- **Free each month:** 10 GB stored, 1M Class A (PUT, List), 10M
  Class B (GET, HEAD). Downloads are free, and deletes cost nothing.
- **Presigned URLs:** GET, HEAD, PUT and DELETE, lasting 1 s to 7 days,
  only on `<account>.r2.cloudflarestorage.com` (not a custom domain).
  No POST uploads.
- **The type can be locked into an upload link** (signed
  `Content-Type`). Locking the size isn't documented. To be tested.
- **The web app needs a CORS policy** on the bucket.
- **A payment card: not stated.** Activating R2 is a "checkout flow".
  You check at sign-up.

**Supabase Storage speaks S3 too, presigned links included.** The local
stack reports S3 keys (`S3_PROTOCOL_ACCESS_KEY_ID`, …). So locally it
could stand in for R2, with the same code and only a different address.
To be proven in 6.1.

**The plan: four sub-slices.**
1. **6.1, accounts and a test run:**
   - your part: Cloudflare, R2, a bucket, a key;
   - a throwaway script proves upload and view links on R2 and on the
     local stand-in, and whether a signed size is enforced;
   - no app change.
2. **6.2, the gate, server only:**
   - a `media_files` table;
   - one access-check function standing in for the 18 rules;
   - the quota, the cleanup and account deletion read the new table;
   - a `media` Edge Function (sign upload, sign read, delete);
   - `_shared/storage.ts` (S3 signing);
   - tests.
3. **6.3, the app switch:**
   - the `mediaUtils.ts` seam, the cache key and the two deletes;
   - the 4 functions use the shared module;
   - client uploads into Supabase Storage are closed;
   - the full re-check, and the A14 on the local stack.
4. **6.4, production:** secrets, CORS, `db push`, the deploys (each
   with your OK). Then every kind of media on the A14, a non-member
   refused, and the docs.

**Flagged:**
- **Every file view now costs an Edge Function call.** The free plan
  allows a monthly number of them. Batched per screen, so fine for
  testers; watch it later.
- **The new function is the single gate for every file.** It's the
  most security-critical code in the slice, so it gets its own test
  matrix, rule by rule.

### What's next
- Your OK on the four sub-slices.
- Then 6.1, starting with your Cloudflare account.
- **Later:** a sign-up with someone else's email (the roadmap's open
  item).
- Then slice 6: Cloudflare R2. It needs your Cloudflare account, so
  plan it first.

---

## 2026-11-30 — Study day: a notebook, and session 1

### 1. The goal
You said: no building today. The work went so fast that you no longer
understand what the code does. As the only engineer, you need to know
every line, so you can find a problem when there is one.

**How big the project is:**
- about 40,500 lines in 238 code and config files;
- of which ~15,200 in screens, ~8,100 of SQL in 91 migrations, ~7,700 in
  shared components, ~4,000 in `lib/` and ~1,800 in the 9 Edge Functions.

### 2. First try, set aside
- **What I did:** I proposed a ten-lesson route and started lesson 1,
  tracing one tap (opening a Room's feed) from the screen down to the
  database rule, with four questions.
- **What you said:** step back. Treat it as a senior engineer onboarding
  an intern who has to know everything about the project, get a
  notebook, and start a study session.
- **What happens to that lesson:** the trace comes back as session 5,
  once the tables and the locks have been covered.

### 3. The study notebook
**New folder `notes/notebook/`:**
- **`README.md`:** how a session works, and the 17 sessions in five
  parts:
  1. orientation;
  2. the backend;
  3. features end to end;
  4. keeping it safe and alive;
  5. every line.
- **`01-the-big-picture.md`:** session 1 (below). It ends with a
  **My notes** section that's yours.
- **`every-file.md`:** a checklist of all 238 files with their line
  counts, in order of risk:
  1. migrations;
  2. Edge Functions;
  3. tests and settings;
  4. `lib/`;
  5. screens;
  6. components;
  7. hooks and constants;
  8. configuration.

  Generated from `git ls-files`. It leaves out `app_reference/`, docs,
  images and the npm lock file.

**`CLAUDE.md`:** the repo layout now mentions `notes/notebook/`, so a
session on the other laptop knows where study stopped.

### 4. Session 1: the big picture
No code. It covers:
- **what Chasien is:** Rooms, each with a feed, stories and a chat;
- **the words in the code,** with two traps:
  - the code still says "community" for a Room;
  - the `communityId` in a Room's URL is its slug, while `/u/[userId]`
    is a real id;
- **the one rule,** and why the database enforces it and not the app;
- **the system map:**
  - the seven ways the app talks to Supabase;
  - what the database does on its own: triggers, four scheduled jobs,
    the keep-alive;
- **the free-tier limits,** and the code each one explains;
- **the repo tour,** with every screen and its file;
- **the phases,** in the order they were built.

**Checked while writing it, so the page doesn't teach anything wrong:**
- **No screen talks to Supabase directly.** No file in `app/`,
  `components/` or `hooks/` imports `lib/supabase`.
- **All 9 Edge Functions run with the service role key.**
- **The four `pg_cron` jobs and their times** are in the migrations.
- **The comment → notification → `notify-activity` chain** is in the
  trigger migrations.

**Corrected before handing it over:**
- **The admin delete-account screen** is for people who ask by email to
  have their account deleted. It isn't for deleting just anyone.
- **The ~200 Realtime connections limit** doesn't shape any code yet.

### What's next
- **You:**
  - answer session 1's six questions in the chat;
  - say what you already know (React, TypeScript, SQL, Postgres), so
    session 2 starts at the right level.
- **Then:** session 2, your workbench.

---

## 2026-11-29 — Commit and push, with no co-author

### 1. The Business & legal track was already on GitHub
You asked to commit and push the roadmap and decision-log changes, with
no Claude co-author line.
- **`git fetch`:** `main` and `origin/main` are both at `9665ee0`.
- **The track is already committed and pushed** as `0c63da0`,
  "Business & legal track: what to settle before the $25, the closed
  test and the campaign".
  - It's dated 2026-11-26 at 22:19 and was made in the building
    session.
  - It holds exactly the roadmap and decision-log edits from item 9 of
    that day.
  - `9665ee0` (the search_path fix, the keep-alive, two phone fixes)
    came after it.
- **So there was nothing of the business work left to commit.**
- **What's uncommitted now is the building session's follow-up notes,
  not business work:**
  - `docs/decision-log.md`: the search_path fix pushed to the hosted
    project, and the advisor going from 86 warnings to 82;
  - `docs/hosting.md`: notes on the CLI and the version pins, and the
    keep-alive marked done;
  - `docs/roadmap.md`: slice 3's follow-up ticked, and slice 5's
    keep-alive done.
  Not committed. Waiting for your OK.
- **The co-author line:** `da77441`, `0c63da0` and `9665ee0` all end with
  `Co-Authored-By: Claude`.
  - Removing it means rewriting those commits and force-pushing `main`,
    which changes public history.
  - Not done without your explicit OK.
- **Saved as a memory:** from now on, commits get no co-author line.

### 2. Pushed the follow-up notes; the app admin was blocked
You said "Yes go ahead and push those 2". I read that as both waiting
items: commit and push the 3 doc updates, and make `thenu` an app admin.
- **Committed and pushed `9f06b59`, "Keep-alive live, and the search_path
  fix on production":**
  - `decision-log.md`, `hosting.md` and `roadmap.md`, the notes from
    item 1 above;
  - checked first that every line in the diff was the building session's;
  - **no co-author line.**

  `main` = `origin/main`.
- **The app admin wasn't done.**
  - A fresh read-only check: still 1 account (`thenu`), 0 app admins.
  - The write (`insert into public.app_admins … where handle = 'thenu'`,
    through `supabase db query --remote --yes`) **was refused by Claude
    Code's permission check** as a production write. "Push those 2" didn't
    say so plainly. I didn't try another way round.
  - Without it, a report filed in the app reaches nobody.
  - **Your choices:** say plainly that I should make `thenu` an app admin
    on production, or run it yourself (in chat).

### 3. Switching back to the old laptop
You need to switch laptops soon, and asked for everything to be committed
so you can start building straight away on the old one.

**Checked:**
- The Chasien repo was already fully on GitHub: nothing uncommitted, no
  stash, `main` = `origin/main` at `9f06b59`.
- Since the old laptop's last commit (`dfc121a`), nothing changed in
  `mobile/package.json`, `package-lock.json` or `app.json`. So **no
  `npm ci` and no new dev client** are needed there.
- Only three things were outside git: this journal, `my-notes.md`, and
  Claude's memories of how to work with you, which live per laptop.

**You chose:**
- the journal and notes go into the **public** repo;
- the working rules go into `CLAUDE.md`.

**Done:**
- **Moved** `journal.md` and `my-notes.md` into `notes/` in the repo. No
  copies are left next to the repo folder.
- **Before committing them publicly:** I read `my-notes.md` (your
  summary of the project, no secrets) and scanned this journal for keys,
  passwords, tokens and emails. None were found. Two personal details
  were redacted: the second laptop's work account name, and the phone's
  serial number.
- **`CLAUDE.md`:**
  - `notes/` added to the repo layout;
  - a new section, "Working with Thenuja": no co-author line, keep
    `notes/journal.md`, explain step by step.
- **`README.md`:** `notes/` added to the repo layout.
- **`docs/roadmap.md`:** a dated "where it stands" paragraph under
  "Current focus", so the old laptop's first session knows what's next.

**On the old laptop, to start building:**
1. **Bring the code over.** From the repo folder
   (`C:\Users\conta\Desktop\work\chasien`):
   - `git status`. If anything from before 2026-11-22 is still
     uncommitted there, commit or stash it first.
   - Then `git pull`. That brings `da77441` through today's commit:
     the business docs, the `search_path` migration, the keep-alive, the
     Reply and poll fixes, and this journal.
2. **The local database.** Start Docker, then
   `npx supabase start -x vector`, then **`npx supabase migration up`**.
   - That applies `20261126090000`.
   - Without it, the security re-check fails its "every function pins
     its search_path" rule.
   - Optional: `node supabase/tests/run.js --live`, which should give
     537 of 537.
3. **The app.** No `npm ci`, no rebuild:
   - plug in the A14;
   - the two `adb reverse` lines;
   - `npx expo start --dev-client --port 8081` from `mobile\`;
   - the `am start` line from SETUP.md, step 5.
4. **Claude on the old laptop.** It reads `CLAUDE.md`, so the rules come
   with it. This journal is at `notes/journal.md`, and today's section is
   the newest.

**Next on the agenda** (also in the roadmap's "Current focus"):
1. **The hosted app admin** (hosting.md step 6): one SQL insert, which
   needs your plain OK or you running it.
2. **The rest of slice 5:**
   - the app against the hosted backend;
   - Phase 2's auth checks there;
   - a real domain-verification email;
   - a push notification;
   - backups.
3. **Slice 6, Cloudflare R2.**
4. Then the APK Beta Phase, starting with compressing and caching clips.

**Left behind on the second laptop, not needed on the old one:** the
installed JDK and Android SDK, Docker, the Supabase CLI 3.3.0 binary, the
local database's test data, and the empty `c:\chasien-code\.git` folder
(it never had a commit).

---

## 2026-11-26 — Subscriptions: the last decisions

### 1. Prices, frozen Rooms, RevenueCat
**You decided:**
1. **Prices as suggested:** Plus $2.99, Pro $6.99, Ultimate $14.99 a
   month, in USD. Sri Lanka and India still get set by hand; those
   amounts aren't chosen yet.
2. **Frozen Rooms get deleted. No need to keep them.**
   - I set the timing to 30 days after freezing, the period suggested
     earlier.
   - That's 44 days after the plan ends, plus whatever was left of the
     paid month.
3. **RevenueCat for billing.**

**Found:**
- **The app has no "delete this Room" today.** Rooms are deleted only
  in account deletion, when nobody is left to take over.
- **Deleting a Room's row doesn't remove its files.** That's why
  account deletion lists the files first and removes them last. So the
  auto-delete must do the same.
- **The daily `cleanup-unused-media` may catch leftovers.** Check
  before relying on it.
- **There's no export.** So members must be warned before a Room is
  deleted.

**Written into the project docs (not committed):**
- `docs/decision-log.md`: a new top entry, "2026-11-26 — Subscriptions
  settled".
- `docs/roadmap.md`, Phase 12's subscription item:
  - the prices;
  - RevenueCat, chosen;
  - the daily job deletes 30 days after freezing;
  - warn members at least 7 days ahead and on the last day;
  - delete the files in the same order account deletion uses.
- `docs/architecture.md`, "Known costs": a new point on selling
  subscriptions: Google's 15% and RevenueCat's 1% above $2,500 a month.

**Everything about subscriptions is now decided except** the Sri Lanka
and India prices.

**Uncommitted:** `architecture.md`, `decision-log.md` and `roadmap.md`
carry both days of business decisions.

### 2. Question: we use RevenueCat, so why Google?
- **Both are used, for different jobs.**
  - **Google Play is the shop and the cashier.** It takes the buyer's
    money, sets the prices (in the Play Console), handles refunds and
    tax, and pays you minus 15%. Its billing is required for
    subscriptions in a Play app.
  - **RevenueCat is the record-keeper.** It tracks who has which plan
    and tells our server through a webhook. It never touches the money.
    Above $2,500 a month, it bills you 1% separately.
- **So the Sri Lanka and India prices are set in the Play Console.**
- **The buying flow:**
  1. The person taps "Get Pro".
  2. Google's payment screen opens.
  3. They pay Google.
  4. Google tells RevenueCat.
  5. RevenueCat tells our Edge Function.
  6. The function writes the `subscriptions` table.
  7. The database allows up to 20 Rooms.
  8. Each month's renewal, or a failed payment, goes down the same
     chain.
- **Fixed the docs' wording,** which said "RevenueCat handles billing",
  in three places:
  - `architecture.md`, under "Known costs";
  - the roadmap's billing step;
  - the decision-log entry for 2026-11-26.
  All three now say Google takes the payment and RevenueCat never
  touches the money.

### 3. Committed the business decisions
- **Commit `da77441`:** "Business decisions: clips before the APK, and
  subscriptions to create Rooms". It holds `docs/architecture.md`,
  `docs/decision-log.md` and `docs/roadmap.md`: 460 lines added, 1
  changed.
- **It's on a new branch, `docs/business-decisions`, not on `main`.**
  Claude is told to branch first rather than commit onto the default
  branch.
- **Not pushed.** It exists only on this laptop.
- **To put it on `main`:** `git checkout main`, then
  `git merge docs/business-decisions`. Then push.
- The working tree is clean. `journal.md` is outside the repo, so it
  isn't part of any commit.
- **Later: merged and pushed, as you asked.**
  - `git fetch` showed GitHub's `main` still at `dfc121a`, the same as
    this laptop.
  - So `git merge --ff-only docs/business-decisions` moved `main` to
    `da77441`, and `git push origin main` sent it (`dfc121a..da77441`).
  - `main` and `origin/main` match. The local branch
    `docs/business-decisions` is merged and can be deleted.

### 4. Topic 4: legal and business setup, what it covers
**Already planned in the docs (Phase 12):**
- the privacy policy;
- the community guidelines;
- the web page for deleting an account;
- the Data safety form;
- the content rating;
- re-checking the policy and terms.

**Found:**
- **There's no terms of service yet.** Signup only says "I'm 16 or
  older and accept the community guidelines"
  (`mobile/src/app/signup.tsx`, line 201).
- **The hosted project is in Singapore** (`docs/hosting.md`), not Mumbai.

**Checked on the web:**
- **Sri Lanka supports both developer and merchant registration** on
  Google Play. The default currency is USD.
  - The payments profile's country can't be changed later.
  - The bank account must be in that same country.
  - Google deducts up to 10% withholding tax on purchases in Sri Lanka
    that are charged to a phone bill.
- **The 12-tester, 14-day closed test applies to personal accounts**
  created after 2023-11-13. Several sources say organisation accounts
  are exempt, but they need a D-U-N-S number, which can take up to 30
  days.
- **Not confirmed:** whether a personal account can later become an
  organisation account.

**The topic, in five parts:**
- **A. Decide before paying the $25.**
  - personal or organisation account;
  - which country;
  - whose address Google shows;
  - a bank account.
- **B. Documents:**
  - terms of service (new): subscriptions, the handover, freezing and
    deletion, who owns content, the copyright takedown process, bans;
  - the privacy policy, listing every service that handles data:
    Supabase in Singapore, R2, Resend, Sentry, Expo and FCM push,
    Google Play and RevenueCat;
  - the guidelines, adding the rules for clips and edits;
  - a copyright page;
  - the signup checkbox, so it accepts the terms too.
- **C. Age and data laws:**
  - India's data law treats anyone under 18 as a child, who needs a
    parent's consent. Signup's "16 or older" doesn't cover that.
  - So decide: 18 and older, or a parental-consent flow.
  - Sri Lanka has its PDPA (2022).
- **D. Business and money:**
  - a sole proprietor or a company;
  - a tax number;
  - an accountant;
  - optionally, a trademark for "Chasien".
- **E. The campaign:** permission before using the university's name or
  logo.

**Suggested first:** part A, because it can't easily be undone after
paying.

### 5. Question: does any roadmap phase cover topic 4?
**Partly.** I searched `docs/roadmap.md` for each item.
- **Covered, in Phase 12** (lines 1533–1552, plus the subscriptions
  item):
  - hosting the privacy policy, the guidelines and the deletion page at
    `chasien.com`;
  - re-checking the policy and terms against Play's rules;
  - the Data safety form;
  - the content rating;
  - the listing's contact email;
  - the Play Console ($25);
  - the merchant account ("check it's available in the country you're
    registered in");
  - the subscription terms and purchase data in the policies.
- **Covered, in Phase 13:** "Before the marketing campaign" (the email
  limits, Supabase Pro, moderation).
- **Not covered anywhere:**
  - a personal or organisation account, and the D-U-N-S number;
  - whose address is public;
  - the bank account;
  - withholding tax;
  - *writing* the terms of service. Phase 12 only says "re-check" them,
    and signup doesn't ask anyone to accept terms;
  - the copyright page and takedown process;
  - the rules for clips in the guidelines;
  - the age decision. Phase 12 even says to keep "16 or older";
  - India's DPDP and Sri Lanka's PDPA;
  - registering a business, tax, an accountant;
  - a trademark;
  - a lawyer's review;
  - permission to use the university's name and logo.
- **Timing problem:** part A has to be done *before* the Play Console
  payment. The D-U-N-S number alone can take 30 days, so it needs to
  start well before Phase 12.
- **Suggested:** a "Business & legal track" alongside Phases 11–12 (no
  code), with gates:
  - A before the $25;
  - B and C before the closed test;
  - E before the campaign.
  Waiting for your OK to add it.

### 6. Back to building: what the doc changes mean, and the plan
**Effect of commit `da77441`** (the business decisions) **on the
building work:**
- **R2 stays before the APK.** Phase 11 is still next, and R2 (slice 6)
  is its last big piece.
- **Compressing and caching clips** is an APK Beta item that comes after
  R2. Not now.
- **Subscriptions** are built in Phase 12. Not now. But one rule applies
  to any work before then: don't add or entrench a free way to hand over
  Room ownership. Three such paths are named for closing:
  - the manual transfer in `room-membership`;
  - the owner-departure trigger;
  - the handover in `delete_account_data`.
- So the plan stands: the `search_path` fix first, then the keep-alive.

**Getting the stack back up:**
- Docker Desktop wasn't running. I started it; the engine was up in
  20 s.
- The Supabase containers restarted on their own, except
  **edge_runtime, which had exited (255)**. Fixed with
  `docker start supabase_edge_runtime_chasien`, as SETUP.md says. Then
  all 8 were healthy.
- The phone shows as `device`.

**Found: the 4 functions without a fixed `search_path`.** All are
SECURITY INVOKER PL/pgSQL:
- `set_updated_at()`, a trigger on most tables;
- `enforce_single_level_comment_replies()`, a trigger on comments;
- `validate_polymorphic_content_target()`, a trigger on reports and
  moderation actions;
- `vote_poll(uuid, uuid)`, called by the app.

Why the security re-check missed them: its rule
(`security_invariants.js:147`) covers only SECURITY DEFINER functions.
Every name in their bodies resolves in `public`, Postgres's built-ins or
`auth.uid()`, so pinning `search_path = public` changes no behaviour.
Because they're PL/pgSQL, pinning can't slow them either; only plain SQL
functions lose the planner's inlining.

**Found for the keep-alive:**
- `gh` isn't installed.
- The GitHub repo is **public**:
  - Actions minutes are free;
  - GitHub turns off scheduled workflows in a public repo after 60 days
    without a commit, and emails you first.
- The ping calls `rpc/text_is_allowed`, the one function open to
  signed-out callers, so it reaches the database itself. Tried against
  the local stack: HTTP 200, `true`.

**The plan was given in chat and is waiting for your OK** (CLAUDE.md:
plan first). **You said: go ahead with A, then B.**

### 7. A: pinning `search_path` on the 4 functions
**Done:**
1. **Control run first.** I widened the rule in
   `supabase/tests/security_invariants.js` from "every SECURITY DEFINER
   function pins its search_path" to "every function". Before the
   migration it failed, naming exactly the 4 functions.
2. **Migration
   `supabase/migrations/20261126090000_pin_search_path_on_invoker_functions.sql`.**
   Four `alter function … set search_path = public`, with a header
   explaining why.
   - Applied locally with `supabase migration up`.
   - Before and after: the same grants, still SECURITY INVOKER, now
     `search_path=public`. 0 functions left unpinned.
3. **Docs:**
   - `architecture.md`: a new rule, "Every function pins its
     `search_path`".
   - `CLAUDE.md`: one sentence in the database-function rules.
   - The decision-log entry and roadmap line come once the phone check
     is done.

**Gotcha: `npx supabase` broke the CLI again.**
- `npx` saw a newer CLI (3.4.0) and started installing it over the
  working 3.3.0 in the same cache folder. I stopped it partway, which
  left a broken `supabase.exe` (105 of ~137 MB).
- **Fixed for good:** the CLI 3.3.0 binary now lives in
  `%LOCALAPPDATA%\Programs\supabase-cli\bin`, on the user PATH. **On this
  laptop, type `supabase …`, not `npx supabase …`.**
  - It's fast: no registry check on every run.
  - Nothing overwrites it.
  - It stays on 3.3.0, so no surprise multi-GB image pulls (gotcha #9).
- I removed the half-written npx cache folder. The verified package is
  kept next to the binary.

**Security re-check (`node supabase/tests/run.js --live`):**
- 535 of 537 passed, and the data counts before and after match.
- **The 2 failures were already there, not caused by this change.**
  Control run: with the migration undone, the same 2 fail.
  - `account_deletion_preview answers`: the check expects tobi to own a
    Room, and in the fresh seed he owns none.
  - `the report … reached the app admin`: needs an app admin, and
    `app_admins` is empty. `seed.sql` never adds one. On the old laptop
    mara was made an app admin by hand "for the test only"
    (decision-log 2026-11-10).
  - So a fresh clone can't pass the full re-check. It's a test-only fix,
    to propose after A and B.
- **Other notes:**
  - The CLI warns that `auth.sms.enable_signup` in `config.toml` is
    deprecated and goes in v4.
  - The local gateway accepts a **wrong** API key (HTTP 200). The hosted
    one refuses it with 401. That's a local-stack quirk, not a problem.

**Waiting on:** the phone check as mara.

### 8. B: the keep-alive workflow (written, tested locally)
- **`.github/workflows/keep-alive.yml`:**
  - runs daily at 03:17 UTC, plus a manual run;
  - `permissions: {}`;
  - one step: `POST rpc/text_is_allowed` with the hosted URL and anon
    key from two repository secrets (`HOSTED_SUPABASE_URL`,
    `HOSTED_SUPABASE_ANON_KEY`). It fails if the secrets are missing or
    the answer isn't `true`.
- **Tested by running its exact shell commands:**
  - Local stack: passes.
  - No secrets: fails with a message naming them.
  - **Hosted project with a wrong key:** 401, fails in under a second.
  - The first version retried the 401 four times (`--retry-all-errors`).
    Changed to `--retry --retry-connrefused`, which retries only
    timeouts, 429, 5xx and refused connections.
- The YAML parses (checked with the `yaml` package from
  `mobile/node_modules`).
- The IDE warns "Context access might be invalid" for the two secrets.
  They don't exist in GitHub yet; that's yours to add after the push.
- **Not yet:** the docs (hosting.md step 9, the roadmap, the
  decision-log, SETUP.md).

### 9. Business: added the Business & legal track to the roadmap
You said to add it, after topic 4 (item 5 above).

**Before editing,** `git status` showed the building work's uncommitted
files (items 7 and 8):
- `CLAUDE.md`, `docs/architecture.md` and
  `supabase/tests/security_invariants.js`;
- `keep-alive.yml`;
- the migration `20261126090000`.

`roadmap.md` and `decision-log.md` weren't touched by it, so only those
two were edited.

**`docs/roadmap.md`:**
- **A new section, "Business & legal track — alongside Phases 11 and
  12, no code",** between Phase 11 and the APK Beta Phase. Its parts and
  gates:
  - **A. Before the $25:** account type, D-U-N-S, payments country, bank
    account, public address, withholding tax.
  - **B. Before the closed test:** terms of service, privacy policy,
    guidelines, copyright page, signup checkbox.
  - **C. Before the closed test:** minimum age (16 or 18), DPDP and
    PDPA.
  - **D. Before the first payout:** sole proprietor or company, tax
    number, accountant, trademark.
  - **E. Before the campaign:** the university's permission.
- **"Current focus" at the top** mentions the track and its part A
  deadline.
- **Phase 12:**
  - "re-check the terms" points to part B;
  - the content rating points to part C, instead of fixing "16 or
    older";
  - the $25 Play Console step says to do it only after part A.
- **Phase 13:** "Before the marketing campaign" gains part E.

**`docs/decision-log.md`:** a new top entry, "2026-11-26 — A business &
legal track, alongside Phases 11 and 12". It covers why it's a separate
track, what was checked on Play Console Help, and what's only reported
(organisation accounts skipping the closed test).

**Not committed.**
- When the building work writes its own roadmap and decision-log
  entries (item 8's "not yet"), they'll land next to these.
- Commit the business edits on their own, or together with that work.

### 10. The phone check, and the three problems you hit
**What you did on the A14:** voted, replied and edited your profile.
**The database shows all four changed functions worked:**
- `vote_poll` wrote a new vote at 21:59; there's also an "eeee" vote in
  the "ee" poll.
- Comments went from 3 to 5, and replies from 1 to 2: the reply trigger
  accepted the reply.
- `updated_at` changed to 22:00: `set_updated_at` fired.

**So A is verified on the device.**

**The three problems:**
1. **"Taking a vote back doesn't work": my test instruction was wrong,
   not a bug.**
   - Single-choice polls deliberately work like radio buttons
     (`PollCard.tsx:41-44`): you can switch answers but not clear one.
     The card even says "tap another option to change your vote".
   - The database *can* retract. Checked in SQL as mara (rolled back):
     a second `vote_poll` on the same answer leaves "none".
   - Offering "take back" in the app would be a product change.
2. **"Reply doesn't open the keyboard": a real gap.**
   - Reply only sets which comment you're replying to. Nothing focuses
     the text box; there's no `.focus()` anywhere in the app, and no
     decision about it in the docs.
   - It affects both places with Reply: the comments sheet
     (`components/CommentsSheet.tsx`, used by the Room feed and the
     Clips viewer) and the post page
     (`app/c/[communityId]/post/[postId].tsx`).
   - Your reply was saved because you then tapped the box yourself.
   - Fix proposed in chat, waiting for your OK.
3. **"The app won't load": the USB/adb connection dropped** (gotcha #12).
   - `adb devices` itself hung.
   - The recovery that worked:
     1. kill `adb.exe`, then `adb start-server`;
     2. at first no phone was listed, until you replugged it;
     3. redo both `adb reverse` lines; a new adb server forgets them;
     4. relaunch with `am start`.
   - Metro was healthy the whole time. Home loaded with both Rooms.

**Docs finished for A and B** (item 8's "not yet", apart from SETUP.md):
- `decision-log.md`: a new top entry, "Every function pins its
  search_path, and a keep-alive for the hosted project". It sits above
  item 9's business entry.
- `roadmap.md`: a "Slice 3 follow-up" line (done locally, hosted push
  left) and a note on slice 5 (the keep-alive is written; secrets and a
  first run left).
- `hosting.md` step 9: how to add the two secrets and do the first run.

**Uncommitted, mixed in the same two files:** the building edits (items
7, 8 and 10) and the business track (item 9). They can go in as two
commits.

### 11. You said: fix Reply, let a second tap clear a vote, fix the test, commit and push
**1. Reply opens the keyboard.**
- `components/CommentsSheet.tsx` and `app/c/[communityId]/post/[postId].tsx`
  each give their text box a `ref`. Reply now calls `focus()` right after
  setting who you're replying to.

**2. A second tap on your poll answer clears your vote**
(`components/PollCard.tsx`).
- Removed the early return that ignored it in single-choice polls.
- The on-screen update now removes your answer instead of re-picking it.
- The hint reads "tap another option to change your vote, or yours to
  clear it".
- The server already did this: `vote_poll` on the same option deletes the
  vote.

**3. The security re-check passes on a fresh clone**
(`supabase/tests/phase10_slice2_suite.js`).
- Inside its rolled-back transaction, it now makes mara an app admin
  before tobi's report, and checks that the report's notification reached
  **mara**.
- `account_deletion_preview` is asked as **eve**, who owns the suite's
  Room, and must name that Room with kwame as successor. Before, it was
  asked as tobi, who owns nothing.
- Still 52 checks. `app_admins` is empty again after the rollback.

**Checks:**
- **`run.js --live`: ALL PASSED, 537 of 537,** with the data counts
  before and after equal. The first full pass on this laptop.
- typecheck, lint and `check:compiler` (122 compiled, 0 skipped) pass.
- I restarted the app on the A14 so it loads the new code.

**Waiting on:** your phone test (poll and Reply), then the docs, the
commits and the push.

### 12. Phone test passed; committed and pushed
**You tested on the A14:**
1. The poll clears, comes back and switches.
2. Reply opens the keyboard in the feed's comments sheet.
3. Reply opens the keyboard on the post page.

**The database agrees:** a new reply saved as a reply (3 replies now),
and mara's vote is in place.

**Docs:** the decision-log entry became "Every function pins its
search_path, a keep-alive, and two fixes from the phone":
- it now covers the test fix, Reply and the poll;
- it moved above the business entry, since it's newer;
- its CLI note points to SETUP.md, not to this journal.

**Two commits, pushed to `main`** (`da77441..9665ee0`):
1. **`0c63da0`, "Business & legal track"**: the business session's
   `decision-log.md` and `roadmap.md` edits only.
   - Both sessions' edits were in the same two files. So I built
     "HEAD + business only" versions (the working files minus my
     additions) and staged them with `git hash-object --path` and
     `git update-index`. Your working files weren't touched.
   - The staged diff had none of the building words.
   - The working tree uses CRLF (`core.autocrlf=true`) and the repo
     stores LF, so the script works in LF.
2. **`9665ee0`, "Every function pins its search_path, a keep-alive, and
   two fixes from the phone"**: the 12 building files, staged by name.
   No keys or secrets in the diff.

**After the push:**
- GitHub lists `keep-alive` as an active workflow.
- `mobile-ci` on `9665ee0`: **success** (`npm ci`, lint, typecheck,
  `check:compiler`).

**Left for you, on the hosted project:**
1. **The two secrets:** in GitHub, Settings → Secrets and variables →
   Actions:
   - `HOSTED_SUPABASE_URL` = `https://bihcnyzempsvwhklegkl.supabase.co`
   - `HOSTED_SUPABASE_ANON_KEY` = the legacy anon key from the Supabase
     dashboard (Project Settings → API keys)

   Then Actions → keep-alive → **Run workflow**.
2. **The migration:** `supabase login` in a normal terminal, then I push
   `20261126090000` (`supabase db push --remote`, which writes to
   production, so I'll ask first) and run `supabase db advisors --remote`.

### 13. The keep-alive is live
- **You:**
  - added both secrets, under the **Secrets** tab. You were on Variables
    at first, but the workflow reads `secrets.*`;
  - ran it by hand: **keep-alive #1, Success, 8 s**, on `9665ee0`.
- **What the green run proves:** the script succeeds only when the
  hosted database answers `true`. So both secrets are right and the
  project is awake. It now runs daily at 03:17 UTC (8:47 AM in Sri
  Lanka), and GitHub emails you if it fails.
- **Docs marked done:**
  - hosting.md step 9 (the keep-alive is done; backups aren't);
  - the roadmap's slice 5 note;
  - a "later the same day" note in the decision-log entry.

  **Uncommitted.**

**Checked before the hosted migration push:**
- This laptop **isn't linked** yet: no `project-ref` in
  `supabase/.temp/`, and no `supabase/.env.hosted`.
- `.temp` holds no image pins either.
- hosting.md warns that `link` writes the hosted project's versions into
  `.temp` as pins. So the next local `supabase start` would pull new
  images, several GB here.
- **Plan:** write today's local image tags as pins first (gotcha #9), back
  them up, link, then put them back.

**You don't remember the hosted database password. It isn't needed.**
Checked in CLI 3.3.0's own help:
- `supabase link` takes no password; it needs only the login token
  (`project_admin_read`).
- `supabase db push --remote` without `--password` writes through the
  API, using the token's `database_write` permission.
- `RESEND_API_KEY` is only for `supabase config push`, not needed now.
- So **`supabase/.env.hosted` isn't needed for this step**, only
  `supabase login`.

hosting.md still lists the password as required. To update once the push
has worked this way.

**For later (optional):** reset the password in the Supabase dashboard
(Project Settings → Database → Reset database password) and save it in
the password manager, for direct database access in an emergency.
- The app, the Edge Functions and the keep-alive use API keys, not this
  password.
- Check before resetting that nothing else connects with it.

### 14. Linked to the hosted project, and the push previewed
- **You ran `supabase login`.** `supabase projects list` shows Chasien:
  `ap-southeast-1`, **ACTIVE_HEALTHY**, Postgres 17.11.0.018.
- **`supabase link --project-ref bihcnyzempsvwhklegkl`**, no password. It
  wrote `project-ref`, `linked-project.json` and `pooler-url`, and, as
  hosting.md warned, the **hosted** versions as pins:
  - postgres 17.11.0.018
  - gotrue v2.199.0
  - rest v14.18
  - storage v1.98.0
  - plus `storage-migration`

  The running local images are postgres **17.12.0.002**, gotrue
  v2.198.0, rest v16.6 and storage v1.98.5. Postgres would even have gone
  *down* a version.
- **Fixed:** the four pin files now hold the local tags, and
  `storage-migration` is removed. So the next local `supabase start`
  downloads nothing. `.temp` is gitignored.
- **`supabase db push --remote --dry-run`:**
  - "Initialising login role…", so the API login works with no password;
  - it would push **only** `20261126090000_pin_search_path_on_invoker_functions.sql`;
  - `seeds: []`, so no test data goes to production.
- **`supabase db advisors --remote`, before the push:** 86 findings, all
  WARN, 0 ERROR.
  - **4 × `function_search_path_mutable`:** exactly our 4 functions.
  - 25 × "SECURITY DEFINER function executable by anon/authenticated".
    **On purpose:** the functions the app calls (24) and signup's
    `text_is_allowed` (anon).
  - `auth_leaked_password_protection` and
    `auth_insufficient_mfa_options`: Auth settings in the dashboard.
    Worth a look later.
  - **51 × `auth_rls_initplan` and 4 × `multiple_permissive_policies`:**
    performance, not security. The policies re-run `auth.uid()` per row;
    the usual fix is `(select auth.uid())`. A mechanical cleanup worth
    doing before real growth. Not on the roadmap yet.
- **Read-only query of the hosted data:** 1 account (`thenu`), 0 app
  admins, 0 Rooms.
- **Waiting for your OK** on two production writes: the migration push,
  and making `thenu` an app admin.

### 15. The migration is on production
- **You chose:** push the migration. **Not** the app admin, so that's
  left undone.
- **`supabase db push --remote --yes`:** "Applying migration
  20261126090000…", finished, exit 0. No seeds.
- **Checked afterwards, on the hosted project:**
  - The advisor went from **86 warnings to 82**. All 4
    `function_search_path_mutable` are gone; the rest are unchanged (see
    item 14).
  - The four functions show `search_path=public` and are still SECURITY
    INVOKER (read-only query).
  - 91 migrations applied, the latest `20261126090000`.
- **Docs, uncommitted:**
  - roadmap: "Slice 3 follow-up" ticked;
  - decision-log: the push, plus a note on the remaining 82 warnings,
    with the performance cleanup marked "not scheduled";
  - hosting.md, "The CLI": no password needed for `link` or `db push`,
    and how to pin a laptop that has no pins yet.

  Together with item 13's keep-alive notes, that's 3 doc files waiting
  for a commit.
- **Still open on the hosted project:**
  - the app admin (hosting.md step 6);
  - the rest of slice 5: running the app against the hosted backend,
    Phase 2's auth checks there, a real domain-verification email, a
    push notification, and backups.

---

## 2026-11-25 — Back to building

### 1. What's next on the agenda
Checked first:
- **Nothing new was decided** in the business section since yesterday.
- **The three doc edits** from the business session are still
  uncommitted.
- **The hosted project is awake.** Its gateway answers with "No API key
  found", which an active project returns; a paused one answers
  differently. Free projects pause after about a week idle, and the last
  known use was 11-11.
- **Metro stopped** when yesterday's Claude session ended. The local
  stack needs starting again before testing.
- **The `search_path` fix** for 4 SECURITY INVOKER functions is noted
  only in the decision-log (2026-11-11, slice 3). It isn't on the
  roadmap.

**The agenda, in order (Phase 11, then onward):**
1. **No accounts needed. I can build these now:**
   - a migration giving the 4 SECURITY INVOKER functions a fixed
     `search_path`, plus the security re-check;
   - the keep-alive: a GitHub Action that pings the hosted project once a
     day so it never pauses (slice 5, hosting.md step 9);
   - updating `SETUP.md` with this laptop's lessons;
   - committing the business session's three doc edits, when you say so.
2. **Needs you at the keyboard** (`npx supabase login` in a normal
   terminal, and `supabase/.env.hosted` from your password manager):
   - **slice 3's last step:** make you an app admin on the hosted
     project. That's one SQL insert, and it needs your OK because it
     writes to production;
   - **slice 5:**
     - run the app against the hosted backend through
       `.env.development.local`;
     - Phase 2's auth checks there;
     - one real domain-verification email and one real push;
     - backups with `supabase db dump`, kept off this laptop.
3. **Slice 6, Cloudflare R2:** the biggest piece of work. It needs a
   Cloudflare account (with a card on file) and a design first.
4. **Then the APK Beta Phase,** starting with compressing and caching
   clips.

### 2. Business: what about a subscription? (topic 8, revenue)
You asked what I think of a subscription. Nothing is decided yet.

**My take:**
- A subscription fits Chasien better than ads. Ads want an algorithm and
  your data, which is the opposite of the pitch.
- **The rule:** never charge for joining, posting or chatting. A group
  app only works if everyone in the group can take part. If one friend
  hits a paywall, the whole group stays on WhatsApp.

**Three ways to do it:**
- **A. A plan for each person** ("Chasien Plus"): extras for the
  person, such as longer clips, HD uploads, more uploads a day, profile
  looks and badges. The simplest to sell through Play.
- **B. A plan for a Room** ("Room Pro"), paid by the owner or by members
  together: more storage, more than one email domain for a Domain
  Verified Room, branding, moderation tools.
- **C. Paid Rooms:** members pay to join a creator's Room, and Chasien
  takes a cut. Paying out creators is hard (identity, tax), so it's for
  much later.

**Does it cover the costs?** At $1 a month, Google keeps 15% for
subscriptions, so about $0.85 reaches you.
- 1,000 users (costs ~$25–50 a month): you need 30–60 paying, 3–6% of
  users.
- 10,000 users (costs ~$100–160 a month): you need 120–190 paying,
  about 1–2% of users.
- At $2 a month, you need half as many.
- So it can pay the bills, but not a salary at this size.

**Things to know:**
- Google Play's own billing is required for digital extras, and it
  keeps 15% of subscriptions.
- Selling needs a Play merchant (payments) account. Check that it's
  available in the country you're registered in.
- For apps that sell things, Play shows the developer's address. Check
  this.
- **Building it is real work:**
  - an in-app purchase library (a new native dependency);
  - an Edge Function that checks each purchase with Google;
  - a table of who has which plan, written only by that function, the
    same way roles are handled;
  - the existing limits learning to read that table.
- Taxes and registering a business become real once money comes in
  (topic 4).

**Suggested timing:**
- Design it on paper now.
- Ask testers what they'd pay for. Add it to the 5 conversations.
- Build it after the Play launch, around the time the first Supabase Pro
  bill arrives (about 500–1,000 active users).

**Waiting for you:** who should pay (A, B or both), and roughly what
price.

### 3. Business: a subscription to start a Room, and ways for admins to earn
Your idea: to become an admin and start your own community, you need a
subscription. Then give those admins ways to make money in the app, such
as running ads. You asked for suggestions.

- **A note on terms:** in the code, whoever creates a Room becomes its
  **owner**. An owner can make other people **admins** and **mods**.
  So "pay to become an admin" really means "pay to create a Room".
- **My concern with charging to create a Room:**
  - New Rooms are how Chasien grows, because each owner brings their
    group.
  - WhatsApp, Telegram and Discord let anyone create a group for free.
  - Student clubs and fan groups have little money.
  - It would also block our own launch plan: the anime group and the
    university club both need Rooms on day one.
- **Suggested instead: "free to start, pay to grow and earn".**
  - Creating a Room is free, with limits.
  - Room Pro (the subscription) unlocks the earning tools and bigger
    limits.
  - Admins who earn can afford to pay. Hobby groups pay nothing.
- **Ad networks (like AdMob) for admins: not recommended.**
  - Ads earn very little per view in Sri Lanka and India. A small Room
    would likely make a few dollars a month at most.
  - An ad SDK collects device IDs. That changes the privacy story and
    Play's Data safety form, and needs a consent pop-up.
  - There are rules about ads shown to people under 18.
  - Scam ads hurt trust.
  - Paying ad money out to admins is the hard part.
- **Better ways for admins to earn, using pieces that already exist:**
  1. **Sponsored posts.** The admin sells a post to a local shop and
     marks it "Sponsored". The money goes straight between them, so
     Chasien handles no payments. It's not targeted, so it fits "no
     algorithm".
  2. **Ticketed events.** Events already exist. Real-world event
     tickets don't have to use Google Play billing, so there's no 15% to
     Google. A local payment provider could be used, and Chasien takes a
     small fee.
  3. **Paid sub-groups.** Sub-groups already exist. Members pay monthly
     for a "supporters" space. That goes through Play billing (15%), and
     Chasien has to pay admins out.
  4. **A shop link** on the Room page. Almost no work.
- **The hard part of 2 and 3 is paying out admins** in Sri Lanka and
  India: identity checks, tax, and a payment provider that pays out
  there. Check which ones do.
- **Suggested order:**
  1. At launch: free Rooms, sponsored posts and a shop link. No payment
     code.
  2. Then Room Pro through Play billing.
  3. Then tickets and paid sub-groups, once there's demand and a payout
     partner.

**Waiting for you:**
- Should creating a Room be free with limits, or paid?
- Which ways of earning matter to you?

### 4. Decided: only subscribers can create Rooms (because of the marketing campaign)
**Your decision:** a marketing campaign will bring in many people, so
only people with a subscription can create Rooms. Joining, posting and
chatting stay free.

**How Room creation works today:**
- `createRoom()` (`mobile/src/lib/rooms.ts`, line 169) inserts straight
  into `rooms`.
- The only check is the database rule "any authenticated user can
  create a room they own"
  (`supabase/migrations/20260813051235_row_level_security.sql`,
  line 118), plus a limit of 5 Rooms a day.
- So the subscription check belongs in that rule, on the server. Hiding
  a button in the app is not enough.

**Plan, waiting for your OK:**
1. **Google Play Console** (no code):
   - a merchant account;
   - a "Creator" subscription with local prices;
   - license testers.
2. **Database** (a new migration):
   - A `subscriptions` table, one row per person, saying whether they
     can create Rooms, until when, and where that came from: Play, or
     given free by an admin. The app can read only its own row, and
     write nothing.
   - A helper that answers only about the signed-in person, the same
     way the membership helpers work.
   - The rule for creating a Room is replaced, so it also needs an
     active subscription.
   - Checks added to `security_invariants.js`.
3. **An Edge Function** that updates the table when Google reports a
   purchase, a renewal or a cancellation.
   - **Either RevenueCat:** faster to build, free at small scale, then a
     share of revenue. A third party sees purchase data. Flagged per
     CLAUDE.md.
   - **Or Google directly:** $0 forever, more code.
4. **The app:**
   - `lib/subscriptions.ts`;
   - a paywall screen that shows the price, the renewal terms and how to
     cancel;
   - `create-community.tsx` shows the paywall to people without a
     subscription;
   - "Manage subscription" in settings, which opens Play;
   - "Restore purchases".
5. **Testing:**
   - Google Play billing only works in a build installed from Play
     (the internal testing track), not in the sideloaded APK.
   - So this gets built and tested during Phase 12, before the
     production release.
6. **Docs:**
   - decision-log;
   - roadmap: a new phase before the campaign;
   - architecture: the new table, the function, and RevenueCat if
     chosen;
   - store-compliance: the rules for subscriptions;
   - the privacy policy and Data safety form: purchase history.

**The order:** Phase 11 → APK (anime group) → Phase 12, with
subscriptions built on the internal track → the production release
with subscriptions → **then** the campaign.

**Decisions still needed:**
1. What happens to a Room when its owner stops paying?
2. How many Rooms does one subscription allow?
3. The price, and whether there's a free trial.
4. Should the founding Rooms (yours, the anime group's, the university
   club's) be free?
5. RevenueCat, or Google directly?

**Before the campaign, also:**
- raise the email limits (30 an hour; Resend's 100 a day);
- expect to need Supabase Pro;
- have a moderation plan for the flood of new people.

### 5. Your answers on subscriptions, written into the project docs
**You decided:**
1. When an owner stops paying, ownership goes to the next person in line.
2. Three plans:
   - Pro: up to 5 Rooms
   - Plus: up to 20
   - Ultimate: no limit
3. No free trial.
4. No exceptions. Nobody gets Rooms for free.
5. You asked what I'd pick for billing: **RevenueCat**.

**Found:** your rule 1 already exists in the code.
- `room_successor()` (`supabase/migrations/20260922120000_account_deletion.sql`,
  line 25) picks the next owner: the first admin, then a mod, then a
  member, with the longest-standing first.
- It runs when an owner leaves or deletes their account. We reuse it.
- In account deletion, a Room with nobody left is deleted.

**Written into the project docs (not committed):**
- `docs/decision-log.md`: a new top entry dated 2026-11-25, with the
  decision, why, what was considered, how it's enforced, the RevenueCat
  recommendation, and the edge cases still to confirm.
- `docs/roadmap.md`:
  - Phase 12 has a new subscriptions item with 8 sub-steps. It's built
    during the closed test, before the production build.
  - Phase 12's exit condition now includes "subscriptions working".
  - Phase 13 has a new "Before the marketing campaign" item: the email
    limits, Supabase Pro and moderation.

**Still open:**
- the prices of the three plans;
- the names (my suggestion: Plus 5, Pro 20, Ultimate);
- your OK on RevenueCat;
- the 5 proposed edge cases in the decision-log entry.

### 6. You closed the loophole: owning a Room needs a plan too
**You said:**
- **The loophole:** someone pays once, creates the Rooms, cancels, and
  leaves the admins owning them for free.
- **Cancelling or downgrading starts a deadline.**
  - The app asks the owner to offer the Room to a member.
  - That member gets a request. They must pay to accept, or they can
    turn it down.
  - The owner can also send a message to the whole Room: anyone who
    pays can take over.
  - If nobody pays, the Room expires.

**Found: three places in today's code that would reopen the
loophole,** because each hands over ownership without a plan:
1. Manual transfer: the `role` action in
   `supabase/functions/room-membership/index.ts` (around line 318). The
   old owner becomes a member.
2. The owner leaving: the trigger `promote_next_owner_on_owner_departure`
   (`supabase/migrations/20260905140500_owner_succession.sql`) promotes
   the next person at once.
3. Account deletion: `delete_account_data` hands the Rooms to
   `room_successor()`.

All three have to change.

**Written into the project docs (not committed):**
- `docs/decision-log.md`: a new top entry, "2026-11-25 (later) — Owning
  a Room needs a plan too". It replaces the first "proposed" point of
  the earlier entry.
- `docs/roadmap.md`: Phase 12's "When a plan ends" sub-step is replaced
  by the handover window. That covers the Room status and deadline,
  offers, the three doors, a daily job, frozen Rooms refusing writes,
  the screens, and the testing Rooms getting the window at release. Its
  checks now cover the handover and the three doors.

**Consequence:** this is noticeably more work than only gating who can
create a Room. The campaign waits for it.

**Still open:**
- what "expires" means (suggested: frozen, members can read, anyone who
  pays can revive it, deleted after 30 days);
- how long the window is (suggested: 14 days after the plan ends);
- the prices and the names;
- your OK on RevenueCat.

### 7. Settled: frozen Rooms, 14 days, the names, pricing in USD
**You decided:**
1. A Room that nobody takes over gets **frozen**.
2. The window is **14 days**.
3. You asked whether to keep prices in USD.
4. The names are **Plus (5 Rooms), Pro (20), Ultimate (no limit)**.
5. You asked whether RevenueCat costs anything to use.

**USD (checked on Google's Play Console help pages):**
- You set one price, in a currency you pick (USD is fine).
- Google converts it for each country, adds tax where it applies, and
  rounds it to a local-looking number.
- Buyers always pay in their own currency.
- You can change any single country by hand. Do that for Sri Lanka and
  India, because a converted USD price can feel expensive there.
- USD also matches the bills: Supabase, R2 and RevenueCat all charge in
  USD.

**RevenueCat (checked in third-party summaries, not RevenueCat's own
page):**
- Free, with every feature, while revenue is at or under $2,500 a month,
  counted before Google's cut.
- Above that, 1%. Sources disagree on whether it's 1% of everything or
  only of the part above $2,500.
- At $2,500 a month that's about 500 paying owners at $5. So it's free
  for a long time.

**Docs updated (not committed):**
- `docs/decision-log.md`:
  - the later entry gains "Settled the same day": frozen, and 14 days.
    Whether a frozen Room is ever deleted is still open;
  - the first entry gains the names, how pricing works, and the checked
    RevenueCat cost.
- `docs/roadmap.md`: the Play Console step has the names and USD
  pricing; the daily job freezes at 14 days; "Still open" became
  "Settled".

**Still open:**
- the amounts for each plan;
- whether frozen Rooms are ever deleted;
- your final OK on RevenueCat.

---

## 2026-11-24 — Getting to know the project, and setting up this laptop

### 1. Read through the whole project
The repo is a fresh clone at `c:\chasien-code\Chasien` on a new laptop.
Read all the docs and followed the main code paths.

- **What Chasien is:** Telegram + Instagram built around **Rooms**. Each
  Room has a feed, stories that last 24 hours, and a group chat. There's
  no algorithm. The rule that matters most: what you see is decided by
  your membership and role in each Room, and the **database** enforces it.
- **The parts:**
  - `mobile/` is the phone app (Expo / React Native, TypeScript, ~27k lines).
  - `supabase/` is the backend: Postgres, Auth, Storage, Realtime, 9 Edge
    Functions and 90 migrations.
  - `app_reference/` is a throwaway web mockup, for looks only.
  - `docs/` is a very detailed project journal.
- **How a tap becomes data:**
  1. A screen in `mobile/src/app/` calls a plain function in `mobile/src/lib/`.
  2. That function does one of three things:
     - reads a table directly (RLS filters the rows);
     - calls a locked-down SQL function (`create_post`, `start_dm`, …);
     - calls an Edge Function (`room-membership` for joining, invites and roles).
  3. Database triggers then create notifications, which become push
     notifications through Edge Functions.
- **Where the project stands:** Phase 11 (production backend and real email).
  - Done: the hosted Supabase project (Singapore) and real email through Resend.
  - Left: make the owner an app admin on the hosted project (hosting.md
    step 6), slice 5 (run the app against hosted, keep-alive, backups) and
    slice 6 (Cloudflare R2).
  - After that: a private APK for testers, then Google Play.
- **Reading order** (given in chat):
  1. `README.md`, `CLAUDE.md`, `docs/architecture.md`, the top of
     `docs/roadmap.md` and its Phase 11 section, `SETUP.md`.
  2. In the app: `_layout.tsx`, `lib/supabase.ts`, `lib/auth-context.tsx`,
     `app/index.tsx` (the template every screen follows), `lib/rooms.ts`,
     then the Room feed and `lib/posts.ts`.
  3. In the backend: the first schema migrations, the RLS migration, the
     `room-membership` function, the "closed by default" migrations and
     `supabase/tests/README.md`.
- **Noticed:** the docs' paths (`C:\Users\conta\Desktop\work\chasien`)
  and the Galaxy A14 mentions are from the old laptop.

### 2. Question: what are the 9 Edge Functions and 90 migrations?
- **Edge Functions** are used only where SQL can't do the job: calling
  Storage, Auth's admin API, email or push, or writing a table the app may
  not touch.
  - Called by the app: `room-membership`, `request-room-verification`,
    `moderate`, `delete-account`.
  - Opened from an email link: `verify-room-email`, the only public one.
  - Fired by the database: `notify-new-message`, `notify-activity`.
  - Run on a timer: `cleanup-expired-stories` (hourly) and
    `cleanup-unused-media` (daily).
- **Migrations** are git commits for the database. A migration that has
  run is never edited, so every change is a new file, and all 90 replayed
  in order rebuild the database.
  - By period: Phase 1 foundation (9), Rooms and posts (5), chat (8),
    stories and notifications (8), features such as sub-groups, friends
    and domain-verified Rooms (23), the post composer (17), trust & safety
    (9), hardening (10), and the Vault fix (1).
  - 90 is normal. To see a table's current shape, search all migrations
    for it, not just the first.

### 3. Setting up this laptop to run the app (in progress)
**What the laptop has:**
- 16 GB RAM, ~396 GB free on C:, an i7-8665U, and virtualization is on.
- This laptop's Windows account is an administrator behind UAC, so
  installs only need a **Yes** on the prompt.
- Before setup:
  - Node **26.13.1**: the project and CI use **24**.
  - npm **11.20.0**: SETUP.md wants **11.21+**, because an older npm
    writes a `package-lock.json` that CI rejects.
  - Missing: WSL, Docker, Java, the Android SDK and adb.

**Decisions:**
- Run the app on an **Android phone over USB** (the documented way).
- Approve the admin prompts as they come.
- **Skip Android Studio.** The connection here is slow, so we install only
  JDK 21 (Temurin) and Google's command-line Android SDK into the user
  folder. No admin is needed. Android Studio can be added later for its
  tools.

**Steps:**
- [x] **WSL2** installed (`wsl --install --no-distribution`, elevated,
      exit code 0). It needs a **Windows restart** to finish.
- [x] **npm packages** (`npm ci` in `mobile/`):
  - The first try failed with `ECONNRESET`. It wasn't a proxy (none is
    set, and the npm registry answers). The connection is just slow:
    single packages took 2–7 minutes and one was cut off.
  - The second try worked: 894 packages in 4 minutes. It used 6 parallel
    downloads, longer timeouts and more retries:
    `npm ci --maxsockets=6 --fetch-retries=6 --fetch-retry-maxtimeout=180000 --fetch-timeout=900000`.
  - npm 11.20 skipped two install scripts by default (`@sentry/cli`,
    `unrs-resolver`). Nothing needs them so far.
- [x] **CI's three checks pass on Node 26:** typecheck, lint, and the
      React Compiler check (122 components, 0 skipped). So Node 26 works
      here, and there's no need to install 24 yet.
- [x] **Found the Android versions the build needs.** They come from React
      Native 0.86's version catalog
      (`node_modules/react-native/gradle/libs.versions.toml`):
      compileSdk/targetSdk **36**, minSdk 24, build-tools **36.0.0**, NDK
      **27.1.12297006**, AGP 8.12.0, Kotlin 2.1.20.
- [x] **Docker Desktop**: you installed it yourself.
  - `winget install Docker.DockerDesktop` (version 4.100.1) had stalled.
    Its download file sat at 0 MB from 5:48 PM to 6:17 PM, so I stopped
    it. winget's downloader doesn't cope with this connection; `curl` with
    resume does.
  - Windows restarted at 6:51 PM. After that, WSL2 runs with the
    `docker-desktop` distro, Docker engine 29.9.3, 8 CPUs, ~7.7 GB memory.
    `docker ps` answers.
  - **Installed per user,** in `%LOCALAPPDATA%\Programs\DockerDesktop`,
    not `C:\Program Files\Docker`. Its `resources\bin` is on the **user**
    PATH. A terminal opened before the install can't find `docker`; open a
    new one.
- [x] **JDK 21** (Temurin 21.0.13.1+2) is in
      `%LOCALAPPDATA%\Programs\Temurin\jdk-21.0.13.1+2`. Its checksum
      matched.
- [x] **Android command-line tools** 23.0 are in
      `%LOCALAPPDATA%\Android\Sdk\cmdline-tools\latest`. Checksum matched.
  - Unpacking with PowerShell's `Expand-Archive` failed at first: the
    temporary folder's path was so long that files inside the archive went
    past Windows' 260-character limit.
  - Fixed by unpacking with Windows' built-in `tar.exe` straight into the
    SDK folder.
- [x] **User environment variables** are set (they apply in new terminals):
  - `ANDROID_HOME` = `%LOCALAPPDATA%\Android\Sdk`
  - `JAVA_HOME` = the JDK 21 folder. SETUP.md sets this per session to
    Android Studio's JDK, which this laptop doesn't have.
  - `PATH` gains the SDK's `platform-tools` (adb) and the JDK's `bin`.
- [x] **adb** (`platform-tools` 37.0.3) installed through `sdkmanager`.
      This accepted Google's SDK licences, the same ones Android Studio's
      setup shows.
- [ ] **The other Android SDK packages:**
  - **Gotcha:** command-line tools 23 deprecated `sdkmanager`. It now hands
    off to a new **Android CLI** (`cmdline-tools\latest\bin\android.exe`),
    which:
    - names packages with `/` instead of `;`;
    - quietly skipped `platforms;android-36` and `build-tools;36.0.0`;
    - answered "Package ndk not found" for `ndk;27.1.12297006`.

    The new form is
    `android --sdk=<sdk> sdk install ndk/27.1.12297006`. To see what's
    available: `android sdk list --all --all-versions "ndk*"`.
  - ✅ Installed with the new CLI: `platforms/android-36`,
    `build-tools/36.0.0` and `cmake/3.22.1` (Android Gradle Plugin 8.12's
    default; nothing in the project pins a CMake version).
  - ❌ `ndk/27.1.12297006` failed: "Failed to download package archive …:
    closed". The connection dropped mid-download, and the CLI can't resume.
  - [ ] **NDK, by hand.** Download `android-ndk-r27b-windows.zip` (745 MB)
        with `curl -C -` so it resumes. Check its SHA-1 against Google's
        `repository2-3.xml`. Unpack with `tar` to
        `%LOCALAPPDATA%\Android\Sdk\ndk\27.1.12297006`; the build finds an
        NDK by that folder's `source.properties`.
    - The first run died at 4.2 MB ("server closed abruptly"), and my
      script's retry loop never ran. PowerShell treats a native program's
      error output as a fatal error when `$ErrorActionPreference = 'Stop'`.
      Fixed by sending curl's messages to a log file (`--stderr`). The loop
      now also restarts a transfer stuck under 1 KB/s for 60 seconds.
    - Measured speed: **~49 KB/s**, about 4 hours for the NDK. Earlier
      downloads were several times faster, so the line may have been
      shared (Docker downloading at the same time).
    - The script and partial file now live in
      **`%LOCALAPPDATA%\Android\downloads\`** (`get-ndk.ps1`,
      `ndk-r27b.zip`), not a temp folder, so a Windows restart loses
      nothing. To resume after a restart, run
      `& "$env:LOCALAPPDATA\Android\downloads\get-ndk.ps1"`.
    - It reached 136.7 MB before the restart (faster by then, ~170 KB/s)
      and resumed from there afterwards.
    - ✅ **Done.** One more drop at 620.5 MB, then resumed. 745.3 MB, the
      checksum matched, and it unpacked to `Sdk\ndk\27.1.12297006`
      (`Pkg.Revision = 27.1.12297006`, r27b). The Android toolchain is now
      complete. The 745 MB zip in `%LOCALAPPDATA%\Android\downloads` can be
      deleted once the first build works.
- [ ] **Local Supabase backend.** The first start downloads several GB of
      images. On this connection, start only what the app uses:
      ```powershell
      npx supabase start -x vector,logflare,imgproxy,studio,postgres-meta
      ```
  - Skipped: Studio and postgres-meta (the database browser, can be added
    later), logflare and vector (logs), and imgproxy (image resizing,
    which the app never uses).
  - Kept: Postgres, Auth (gotrue), REST (postgrest), Realtime, Storage,
    the gateway (kong), Edge Functions (edge-runtime) and Mailpit (sign-up
    codes).
  - **Gotcha: `npx supabase` failed with "No matching Supabase CLI binary
    package found for win32-x64".**
    - CLI 3.3.0 (the docs used 3.1.0) is a small Node wrapper. The real
      program ships as a separate optional package per platform:
      `@supabase/cli-windows-x64`, about 144 MB unpacked.
    - npm quietly skips an optional package whose download fails. On this
      connection it was cut off, so the npx cache got the wrapper and no
      program.
    - Fix: download the package with resumable `curl`, check its SHA-1
      (`c7e57a54…`) against the npm registry, and unpack it into the npx
      cache at
      `%LOCALAPPDATA%\npm-cache\_npx\aa8e5c70f9d8d161\node_modules\@supabase\cli-windows-x64`.
    - If the npx cache is ever cleared, this can happen again. Rerun
      `npx supabase --version` and look for the same error.
    - ✅ Done: 63.9 MB package, one dropped connection resumed, checksum
      matched. `npx supabase --version` prints `3.3.0`.
  - ✅ **Backend up** (about 9:55 PM). The image pulls took roughly an hour
    at ~200 KB/s; Postgres was the last and largest. Then all 90
    migrations applied cleanly and `seed.sql` loaded.
    - 8 containers running: db, auth, rest, realtime, storage, kong,
      edge_runtime, inbucket (Mailpit).
    - Seed data: 7 accounts, 3 Rooms. mara owns Grit Club and is a member
      of Ilford Nights.
    - The Vault secrets `edge_functions_url` / `edge_functions_key` are set
      (gotcha #16).
    - edge_runtime is mounted from this laptop's
      `c:\chasien-code\Chasien\supabase\functions` (gotcha #10).
- [x] **`mobile/.env.local`** created (gitignored by `.env*.local`). It
      holds `http://localhost:54321` and the local stack's standard demo
      anon key, which only works locally.
- [x] **Checked over the API:**
  - mara logs in.
  - The rooms query returns only what RLS lets her see (sourdough-sunday,
    grit-club, ilford-nights).
  - The `room-membership` Edge Function runs: it answers "Unknown action."
    to a bad action, not 503.
- [x] **Metro running:** `npx expo start --dev-client --port 8081` from
      `mobile/`. It loads `.env.local`; the first web bundle is 13 MB and
      built in 32 s with no errors.
  - Expo notes an update is available (57.0.18 → 57.0.34, plus 26 other
    packages). Not acted on: upgrades are a decision for later.
- [x] **The app works in a browser.**
  - The project's Playwright, driving the installed Microsoft Edge (no
    browser download), opened `http://localhost:8081` at phone size and
    logged in as mara.
  - Home showed **Grit Club** (Tobi Andersen's latest post, 4 unread) and
    **Ilford Nights** ("No posts yet"), with the bell showing 4.
  - No page errors.

**How to start it on this laptop, every day:**
1. Start **Docker Desktop** and wait for "Engine running".
2. In a new terminal, from `c:\chasien-code\Chasien`:
   ```powershell
   npx supabase start -x vector,logflare,imgproxy,studio,postgres-meta
   ```
3. From `c:\chasien-code\Chasien\mobile`:
   ```powershell
   npx expo start --dev-client --port 8081
   ```
4. Open **http://localhost:8081** and log in as `mara@example.com` /
   `password123`. Other test accounts are in `docs/running-locally.md`.
   Sign-up emails arrive at **http://localhost:54324** (Mailpit).
5. To stop: Ctrl+C in Metro, then `npx supabase stop`, which keeps the
   data.

- [x] **The phone** is the same **Galaxy A14** (SM-A145F) the project
      was always tested on: Android 15 (API 35), arm64-v8a, 79 GB free.
  - The first `adb devices` said **unauthorized**. You accepted "Allow USB
    debugging?" with "Always allow from this computer", and then it said
    `device`.
- [x] **No native build was needed.**
  - The Chasien dev client was already installed, last updated 2026-11-09
    21:53.
  - The last commit that changed native packages was `d58f510` (Phase 10
    slice 8, committed 22:27 that night). It added `@sentry/react-native`
    and `expo-network`, and its message says they "share this dev-client
    rebuild". So that build was made for that commit.
  - Nothing native has changed since. The dev client contains only the
    native part; the app's code comes from Metro.
- [x] **Tunnels and launch:**
  ```powershell
  adb reverse tcp:8081 tcp:8081
  adb reverse tcp:54321 tcp:54321
  adb shell am force-stop com.thenujacode.chasien
  adb shell am start -a android.intent.action.VIEW -d "exp+chasien://expo-development-client/?url=http%3A%2F%2Flocalhost%3A8081"
  ```
  - Metro built the Android bundle (2,567 modules) in 44 s. The login
    screen appeared in Dark mode with no errors in the phone's log.
  - The phone's stored session (from signing up against the hosted
    project on 11-11) was gone, so the login screen showed.
- [x] **Logged in on the phone as mara.** Home shows Grit Club and Ilford
      Nights. The full path works: phone → USB tunnel → Metro and the
      local Supabase on this laptop. **The laptop setup is done.**

**For later, when a native rebuild is needed** (a new native package, an
`app.json` change, or an Expo SDK upgrade):
- The dev client on the phone was signed with the **old laptop's** debug
  key. A build from this laptop is signed with a different key, so
  Android refuses to install it over the old one
  (`INSTALL_FAILED_UPDATE_INCOMPATIBLE`).
- Uninstall Chasien from the phone first; that only clears its local
  data. Then run `npx expo run:android` from `mobile/`.
- The JDK, SDK and NDK installed today are what that build needs. Gradle
  will still download several hundred MB on its first run.

**Phone, every day** (after Docker, Supabase and Metro from the list
above): plug in, run the two `adb reverse` lines (again after every
replug), then the `am start` line.

**Optional:** add Studio (the database browser) with a plain
`npx supabase start`, which pulls only the images still missing.

**Open points:**
- Node: staying on 26, since CI's checks pass on it. Switch to 24 (what CI
  uses) only if the native build or Metro has trouble.
- Before adding any dependency, upgrade npm to 11.21 or newer.
- This is a company-domain laptop. Docker Desktop is free for personal use
  and small businesses, but a large company's machines may need a paid
  Docker licence.

### 4. Switching to the business side: what to cover, and in what order
You asked where to start on the business side and which topics we need.

**What the docs already decide:**
- Zero budget, solo, everything on free tiers (`docs/architecture.md`).
- The known costs: Play $25 once, the `chasien.com` renewal, Supabase Pro
  $25 a month at the first free ceiling, and Apple's $99 a year, which is
  set aside.
- The release path: a private APK, then Play's closed test, which needs
  12 testers for 14 days (decision-log, 2026-10-08).
- The testers will be in Sri Lanka and India.
- Trust & safety (report, block, moderation) is built (Phase 9).

**What's missing:**
- No revenue plan. The docs name the first Supabase Pro bill as the
  deadline for one.
- No written answer to "who is Chasien for".

**Topics, in the order I proposed (not yet confirmed):**
- **A. Now, before the private APK:**
  1. Who it's for, and the first community. **Start here.**
  2. What you want from Chasien: a hobby, side income or a company.
  3. The tester plan: who the 12 are.
- **B. Before Google Play (Phase 12):**
  4. Legal: policies, minimum age, the kind of Play account.
  5. Moderation as a daily job.
  6. Launch and the store listing.
- **C. Before the first monthly bill:**
  7. Costs at 100, 1,000 and 10,000 users.
  8. The revenue model.
  9. Funding, only if topic 2 says "company".

**How we'll run it:** one topic at a time. Decisions go into
`Chasien/docs/decision-log.md`, the way the 2026-10-08 cost session
did, and every session gets an entry here.

**Topic 1 — your first answers:**
- **Who it's for:** people who want social media to feel like a
  community. Universities, plus movie, game, anime and car communities.
- **What they use now:** Telegram, Instagram and WhatsApp. Everything is
  mixed together there. In Chasien they'd join a small community and see
  only its content, such as content just for one university.
- **Domain verified?** You asked what it is (explained below).
- **Market:** not sure yet.

**Domain Verified Rooms, explained:**
- It's one of the four "Who can join" choices when you create a Room:
  - Public
  - Private → Request to join
  - Private → Invite only
  - Private → Domain Verified
- The owner sets an email domain, such as a university's. To join, a
  person types an address at that domain, gets an emailed link, and
  tapping the link makes them a member. So only people with a real
  address there can get in.
- Where it lives:
  - the choices: `mobile/src/lib/roomVisibility.ts`
  - the join screen: `mobile/src/app/c/[communityId]/verify-email.tsx`
  - sending the email: `supabase/functions/request-room-verification`
  - the link: `supabase/functions/verify-room-email`
- **Found:** the domain has to match exactly. A Room set to
  `example.ac.lk` refuses `name@stu.example.ac.lk`
  (`request-room-verification/index.ts`, line 111). Many universities
  give students a different domain or subdomain than staff, and one
  Room takes only one domain. Not changed. It's a product question for
  later.

**My suggestion:** start with one university, not fan communities.
- The verification feature already exists for it.
- A campus has many people in one place who already need to talk.
- You can reach a campus in person.
- One university club can supply Play's 12 testers.
- Fan communities can come second. Fan communities that already live on
  Discord and Reddit are harder to win.

**Your answers:**
1. Yes, there's a university you can start with, and some fan groups.
2. You're in an anime group.

**Proposed plan for the first communities (waiting for your OK):**
- **The private APK goes to your anime group.**
  - They know you and will forgive bugs.
  - They'll tell you the truth.
  - They post images and clips every day, which tests the media side
    properly.
- **Play's closed test and the launch happen at the university.**
  - It has enough people for 12 testers over 14 days.
  - Domain Verified Rooms show off what makes Chasien different.
  - Most students are over 18.
- **Other fan groups come later**, after the university.

**Parked for later topics:**
- **Topic 4 (legal):**
  - Anime screenshots and clips are copyrighted.
  - The report menu has no "copyright" reason. The only reasons are spam,
    harassment, hate, sexual, violence, self_harm, illegal and other
    (`supabase/migrations/20260921120100_reports.sql`).
  - So we need a plan for takedown requests.
- **Topic 5 (moderation):** fan art can be 18+.
- **Topic 7 (costs):** clip-heavy groups use a lot of bandwidth. The
  move to Cloudflare R2 (slice 6) has to be done before they join. It's
  already planned for Phase 11, before the APK.
- **Domain check:** look at your own university email.
  - Students on a different domain than staff is fine for a
    students-only Room.
  - The exact-match limit matters only if one Room should hold both
    students and staff.

**Question: is it a problem if people post anime clips and edits?**
- **Short answer:** it's normal on every social app, and the risk is
  manageable.
  - The clips do belong to the studios.
  - In most places a platform isn't held responsible for what users
    upload, as long as it takes things down when the owner complains.
  - The real risk is ignoring a complaint.
  - Not legal advice. The Sri Lanka and India rules get checked in
    topic 4.
- **Already helps (in the code):**
  - Clips are at most 60 seconds (`mobile/src/constants/limits.ts`,
    line 44).
  - Files are at most 25 MB
    (`supabase/migrations/20261002140200_upload_limits.sql`).
  - Each person gets 50 uploads a day.
  - So nobody can post full episodes, which means Chasien can't become
    a piracy site.
  - Moderators can already remove posts (Phase 9).
- **Missing, to add before the public launch:**
  1. A way for owners to complain: a contact email and a short copyright
     page on `chasien.com`.
  2. A line in the community guidelines: clips, edits and fan art are
     fine. Full episodes and links to pirate sites are not.
  3. A process: remove quickly, tell the uploader, and ban people who
     keep doing it.
  4. Maybe a "copyright" reason in the report menu.
- **Google Play:**
  - Never use anime art in the store listing screenshots or ads. That's
    the most common way small apps get rejected for copyright.
  - Don't market Chasien as a place to watch anime.

**Question: what will it all cost? (topic 7, moved forward)**

These are rough estimates. The free-tier and Supabase Pro numbers come
from the docs (checked 2026-10-08). The overage prices for 10,000 users
are my estimates; check them before relying on them.

**What I assumed for each user, each month:**
- They view about 20 photos or clips a day. At Phase 10's 1.4 MB
  average, that's about 0.8 GB of bandwidth.
- They upload about 10 files (14 MB). Stories are deleted after 24
  hours, so they don't pile up.
- They send about 20 chat messages a day. Each message calls
  `notify-new-message` once.
- 10 to 20% of users are online at the same time at the busiest hour.

| Users a month | ~20 (anime group) | ~100 | ~1,000 | ~10,000 |
|---|---|---|---|---|
| Bandwidth | ~16 GB | ~80 GB | ~800 GB | ~8 TB |
| Supabase | free | free | Pro $25 | Pro $25 + extras ≈ $45–110 |
| R2 (files) | free | free | ~$2–3 | ~$25 |
| Email (Resend) | free | free | free, $20 at launch | $20 |
| **Monthly total** | **$0** | **$0** | **~$25–50** | **~$100–160** |

**Fixed costs:**
- Google Play: $25 once, at the closed test.
- `chasien.com` renewal: about $15–20 a year (check Namecheap).
- Apple: $99 a year, only if iOS is ever picked up.

**Findings:**
- **R2 is the biggest cost decision.**
  - Even the anime group alone would use about three times the free
    5 GB of bandwidth on Supabase Storage.
  - At 10,000 users, staying on Supabase Storage would cost roughly
    $700 a month more.
  - So slice 6 (the move to R2) has to be done before the APK goes out.
  - Cloudflare wants a payment card on file to switch R2 on, even when
    you stay on the free plan.
- **Why 1,000 users needs Supabase Pro:**
  - The chat fills the 500 MB database in about two months.
  - The busiest hour reaches the 200 live-connection limit.
  - About 600,000 push calls a month is more than the free 500,000.
- **Two launch-day traps:**
  - The hosted project sends at most 30 sign-up emails an hour
    (`supabase/config.toml`, line 485). If 300 students sign up at an
    event, the last ones wait about 10 hours for their code. Raising the
    limit is free.
  - Resend's free plan stops at 100 emails a day. Pay $20 for Resend Pro
    in the launch month.
- **Not counted:**
  - legal templates or a lawyer
  - registering a business
  - posters for the university launch
  - your time

**Question: do we need to switch from Supabase to R2?**
- **Not a full switch.** These stay on Supabase:
  - the database
  - login
  - live chat (Realtime)
  - Edge Functions
  - push notifications
- **Only the files move:** photos, clips, voice notes and profile
  pictures.
- **What the move touches:**
  - In the app: `mobile/src/lib/mediaUtils.ts`, `media.ts` and
    `roomMedia.ts`.
  - On the server, four Edge Functions that delete files: `moderate`,
    `delete-account`, `cleanup-unused-media` and
    `cleanup-expired-stories`.
- **The hard part is security.** Today the storage rules in the database
  check that you're a member of the Room before you can see a file. R2
  has no such rules. So a new Edge Function would have to do that check
  before it hands out each upload or download link.
- **Found:**
  - Photos are cached on the phone, keyed by their file path
    (`cachedImageSource`, `mediaUtils.ts` line 413). So a photo is
    downloaded once.
  - Clips are not cached. Every view, and every repeat of a looping clip,
    downloads the clip again (decision-log, 2026-09-17, still open;
    `useCaching` appears nowhere in `mobile/src`).
  - For an anime group that shares clips, this is the biggest use of
    bandwidth.
- **The options:**
  - **A.** R2 before the APK, as the roadmap says. $0 a month, but real
    work.
  - **B.** Stay on Supabase Storage and pay for Pro ($25 a month) when
    it's needed.
  - **C.** First, cache clips on the phone. It's small and it helps in
    every option.
- **My suggestion:** C now. Start the anime group on Supabase Storage
  and watch the usage page. Pay for one month of Pro if needed. Do R2
  before the university (Play closed test).
- **Waiting for your choice.**

**Question: is this in our current plan? (checked `docs/roadmap.md`)**
- **R2: yes.**
  - It's Phase 11 slice 6, "R2, decided once hosting works", plus the
    checklist item "Cloudflare R2 bucket provisioned for real".
  - The order agreed on 2026-11-10 ends with "R2 last".
  - The APK Beta Phase depends on Phase 11. So today's plan is
    option A: R2 before the APK.
- **Caching clips: no.**
  - It's only a "still open" note in the decision-log (2026-09-17).
  - The roadmap's caching item (line 558) is about images.
- **Paying for Pro early and watching the usage page: no.** The APK
  phase's goal is "at $0".
- **If you pick my suggestion, the roadmap changes:**
  1. Add clip caching before the APK.
  2. Move R2 out of Phase 11, to just before Phase 12 (the closed test).
  3. Add "watch the usage page, and pay for one month of Pro if needed"
     to the APK phase.

**Question: will the testing phase (before the Play Store) run out of
storage?**

The testing phase means the private APK plus Play's 14-day closed test.
I assumed about 20 testers over about 6 weeks.

**What the docs and code say about sizes:**
- Photos are shrunk before upload, as JPEG at quality 0.7
  (`mobile/src/lib/mediaUtils.ts`, line 42). That's a few hundred KB each.
- Clips are uploaded as recorded, not compressed (`media.ts`, line 103).
  They can be up to 25 MB, and Phase 10's test clip was about 12 MB.
- Stories are deleted after 24 hours, so they don't fill anything.
- One message row is about 130 bytes (decision-log, slice 6).

| Limit (free plan) | Use during testing | Will it run out? |
|---|---|---|
| Database, 500 MB | a few tens of MB | **No** |
| Files, 1 GB | photos ~0.5 GB; each clip ~12 MB | **Likely, if clips are shared**: 1 GB holds only ~80 clips |
| Downloads, 5 GB a month | each clip view ~12 MB, not cached | **Very likely**: about 400 clip views a month in total |

- **Without clips**, everything fits. 1 GB holds about 2,500 photos.
- **The cause is clips:** they're uncompressed, and clip views aren't
  cached.
- **What happens at the limit:** Supabase warns, and can then restrict
  the project. Check the current rules before relying on that.

**This changes my earlier suggestion.** With a clip-sharing anime group,
paying for Pro during testing is not "maybe". Expect it. The real choice
is:
- **Build R2 first:** $0, but the APK comes later. This is the current
  roadmap, and it was right for this group.
- **Or pay for Pro** ($25 a month, 100 GB of files) for the 1–2 months of
  testing.

Either way, it helps to compress clips in the app before upload. That
needs a new native library, so it has to be flagged first. It cuts both
storage and bandwidth for the life of the app.

**Decided and written into the project docs.** You asked for notes in
the docs so the video problem gets fixed later. These are docs only: no
code changed and nothing committed.
- **`docs/roadmap.md`:**
  - A new item at the top of the APK Beta Phase: "Clips: compress them
    before upload, and cache them when played". It lists the files to
    change, the cache-key trap, the flag a new native library needs, and
    how to check the result.
  - A dated note on Phase 11 slice 6: R2 stays before the APK.
- **`docs/decision-log.md`:** a new top entry dated 2026-11-24, with the
  numbers, the decision, what was turned down and what's still open.
- **`docs/architecture.md`:** a new point in "Where free tiers actually
  break": clips, not photos, are what fill the file limits.
- **The decisions:**
  - R2 stays before the APK.
  - Compress and cache clips before the first APK, after R2.
  - Pro ($25) only as a fallback.
- `git status`: the three docs are modified and waiting for a commit.

**Still only in this journal, not in the project docs:**
- the launch-day email limits
- the missing "copyright" reason in the report menu
- the plan for the first communities (anime group, then the university)

**Question: how much storage do we have in total, and how fast can it
run out?**

| | Now (Supabase free) | After R2 (before the APK) |
|---|---|---|
| Database (text) | 500 MB | 500 MB (stays on Supabase) |
| Files (photos, clips) | 1 GB, then restricted | 10 GB free, then $0.015 per GB a month |
| Downloads | 5 GB a month | no limit, free |

**What I assumed, for 20 testers:**
- A photo is about 250 KB: up to 1080 px at JPEG 70%
  (`mediaUtils.ts`, lines 41–42). Not measured.
- A clip is about 12 MB.
- The whole group sees each post.
- Each clip is watched about 20 times in total, and every view
  downloads it again.

| A week of… | Files added | Downloads | 1 GB lasts | 5 GB of downloads lasts | R2's 10 GB lasts |
|---|---|---|---|---|---|
| Quiet: 100 photos, 10 clips | ~0.15 GB | ~3 GB | ~7 weeks | ~12 days | ~1 year+ |
| Normal: 100 photos, 40 clips | ~0.5 GB | ~10 GB | ~2 weeks | ~3–4 days | ~5 months |
| Very active: 200 photos, 100 clips | ~1.25 GB | ~25 GB | <1 week | ~1.5 days | ~2 months |

- **The database is fine:** a few MB a week, so 500 MB lasts years at
  testing size.
- **Worst cases, at the per-person limits:**
  - Files: 50 uploads × 25 MB = 1.25 GB a day per person.
  - Database: about 8 MB a day per person (2,000 messages of 4,000
    characters).
  - Downloads: a phone left playing a looping clip uses about 0.7 GB an
    hour, because nothing is cached. That's 5 GB in about 7 hours.
- **On R2, going past 10 GB costs cents, not an outage.** The
  "one account can fill the store" point is already in the decision-log
  (2026-10-08), to look at with the R2 move.
- **With compression (clips about 3–5× smaller):** a normal week adds
  about 0.15 GB, so R2's 10 GB lasts over a year.
- Correction: earlier I said "1 GB holds about 2,500 photos". At about
  250 KB a photo it's more like 4,000. 2,500 is the cautious figure,
  and it's what the docs say.

**Question: after testing, what happens to the testers' data? Do we
delete it?**
- **There's only one hosted project: production, no staging**
  (decision-log 2026-11-10, `docs/hosting.md`).
  - Testers use the real Chasien, not a copy.
  - Their accounts, Rooms, posts and chats are in the same database the
    public will use.
  - Nothing is deleted when testing ends, except what always expires:
    stories after 24 hours, and unused files daily.
- **The local test data stays local:** `mara@example.com` and the other
  seed accounts live only in Docker on this laptop, never on the hosted
  project.
- **The options:**
  - **A. Keep everything.** The testers become the first real users, and
    their Rooms are already active at launch. **My recommendation.**
  - **B. Wipe everything.** A clean start. But the app is empty at launch,
    everyone signs up again, and wiping a live database is risky.
  - **C. A mix.** Keep the accounts and real Rooms, and delete test junk.
- **Whatever you choose:**
  1. Tell testers before they join. There's no privacy policy until
     Phase 12, so a short message is enough.
  2. Testers can delete their own account in the app at any time. That
     uses the `delete-account` function from Phase 9, which removes their
     content and files, and hands over or deletes the Rooms they own.
  3. Your own backup files (`supabase db dump`, planned in slice 5) will
     hold testers' emails and messages. Keep them private, and delete
     the old ones if you wipe.
  4. Moving from the APK to the Play version keeps everything, because
     the data is on the server. At worst they log in again.
- **Waiting for your choice:** A, B or C. Then it goes into the APK
  phase of the roadmap.

**Next:**
- Commit the three doc changes, if you want.
- Confirm the plan for the first communities.
- Topic 2: hobby, side income or company?
- Confirm the plan for the first communities. It then goes into
  `decision-log.md`.
- Answer topic 2, with these numbers in mind: hobby, side income or
  company? How many hours a week? What does success look like in a
  year?

### 5. What's left (asked once the laptop setup was done)
Checked against `docs/roadmap.md`, including the business session's
uncommitted edits.

1. **Housekeeping:**
   - Commit the three doc changes (`roadmap.md`, `decision-log.md`,
     `architecture.md`), only when you ask.
   - Update `SETUP.md` with this laptop's lessons:
     - the `sdkmanager` → Android CLI change;
     - the Supabase CLI 3.3 Windows-binary trap;
     - Docker Desktop's per-user install;
     - `supabase start -x …` on a slow connection.
2. **Phase 11 (current):**
   - Slice 3's last step: make yourself an app admin on the hosted
     project (hosting.md step 6).
   - Slice 5:
     - run the app against the hosted backend;
     - redo the Phase 2 auth checks there;
     - send one real domain-verification email and one real push;
     - set up a keep-alive and backups.
   - Slice 6: move files to Cloudflare R2, with a new Edge Function that
     checks Room membership before handing out a file link.
   - A small migration fixing `search_path` on 4 SECURITY INVOKER
     functions (from slice 3's advisor run).
   - Hosted work needs you to run `npx supabase login` yourself and to
     create `supabase/.env.hosted`.
   - **Exit condition:** a stranger signs up with a real email and logs
     in.
3. **APK Beta Phase:**
   - compress and cache clips;
   - `eas.json` build profiles;
   - one release signing key, kept forever;
   - version numbering;
   - push in the release build (an icon and named channels);
   - a Sentry account;
   - a smoke test of the release build on the A14;
   - instructions for testers.
4. **Phase 12** (Google Play):
   - the privacy policy on chasien.com;
   - Play's data-safety form and content rating;
   - the store listing;
   - the $25 Play account;
   - the closed test, 12 testers for 14 days.

   **Phase 13:** the beta and the work after launch.
5. **Business decisions waiting:**
   - the first communities (the anime group, then the university);
   - topic 2: hobby, side income or company;
   - testers' data: A, B or C.

**Suggested next:** Phase 11 slices 3 and 5. They need your Supabase login.
