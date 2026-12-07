# Chasien — Roadmap

Solo-dev task list, ordered by dependency, not by "nice to have first."
Each phase has a goal and an exit condition — don't start the next phase
until the current one's exit condition is true, or you end up with ten
half-built phases and nothing shippable.

**How to use this file:** check items off as you go. When a phase forces an
architectural choice, record it in `decision-log.md`, not just here — this
file tracks *progress*, that one tracks *why*. Re-order tasks within a
phase freely; don't reorder phases without a reason, they're dependency
-ordered on purpose.

**Current focus (2026-12-07): the APK Beta Phase. Phase 11 is done**,
its exit condition included (a friend's Outlook-hosted university
address signed up and logged in). In the APK Beta Phase: the clip item
(cache, autoplay, compression) and `eas.json` are done, the first
standalone APK is built (2026-12-03), and the camera and four problems
found testing it are fixed (2026-12-07). Next: the remaining items
before friends get it (signing-key backup, release smoke test,
notification channels and icon, crash reports, a smaller APK).
Full write-up of Phase 11: `docs/phase/phase11.md`. What follows is the
Phase 11 summary from 2026-11-10, kept as written.

**(2026-11-10) Phase 11 — Production backend & real email.** Phases 0-10
are done. Phase 10 (Hardening) closed on 2026-11-10
after ten slices: the security half (slices 1-7) is re-checkable with
`node supabase/tests/run.js --live`; slice 8 added error screens and
crash reporting that stays off until a Sentry key is set; slices 9 and 10
made every screen honest offline (timeouts, Try again, a "No connection"
strip, nothing typed lost, sign-out that unregisters the phone). Full
write-up: `docs/phase/phase10.md`. Phase 11 puts the backend on a hosted
Supabase project and sends real email from `chasien.com`.
**Alongside it, the Business & legal track** (no code, added
2026-11-26):
- Its part A has to be finished before Phase 12's $25 Play Console
  payment.
- An organisation account's D-U-N-S number can take 30 days, so start it
  early.

**Where Phase 11 stands (2026-12-01):**
- **Done:** slices 1, 2, 3 and 4.
- **Slice 5:** done so far:
  - the keep-alive;
  - the app on the hosted backend;
  - Phase 2's auth checks there;
  - a real domain-verification email, with two fixes it led to
    (`20261201120000`).

  Also done:
  - both push paths;
  - the scheduled jobs' runs;
  - the first backup;
  - the test account removed. That was the first account deletion on
    production.

  **Slice 5 is done (2026-12-01).** One check was put off by Thenuja's
  choice: the exit condition's sign-up with an email address Thenuja
  doesn't control. It's an open item below the slice list, to do before Phase
  11 closes.
- **Slice 6 (R2):** done (2026-12-02). Production's files are on R2,
  behind the `media` Edge Function.
- **Phase 11 is done (2026-12-02),** its exit condition included: a
  friend's Microsoft-hosted university address got its code and logged
  in. Next: the APK Beta Phase (current focus, above).

Day-to-day progress is in `notes/journal.md` (newest day first).

The dated entries below are the history, oldest first.

**2026-08-31: Phase 6 — Chat & realtime.** Chat is real end to end — a
unified inbox mixing Room group channels and DMs, realtime message
delivery, typing indicators, read receipts, reactions, and image/voice
attachments, all verified with two (and, for the isolation guarantee,
three) real accounts against the live local stack. Chat media follows
Phase 5's media pattern exactly (private bucket, signed URLs), scoped by
conversation instead of Room, sharing its compress/upload/sign code via
a new `lib/mediaUtils.ts`. Push notifications are wired server-side
(Database Webhook → Edge Function → Expo Push) and verified on the send
side. The EAS project is now set up (`eas.projectId` in `app.json`), and
a hard blocker discovered along the way — `expo-notifications` can't even
be imported in Expo Go as of SDK 53, not just used — is fixed by moving
every import in `lib/push.ts` to dynamic imports and switching to
`expo-dev-client` builds (`expo run:android`/`expo run:ios`) instead of
Expo Go; see decision-log, 2026-08-31.

**2026-09-01: first real Android device verification**, on a physical
Galaxy A14 via USB + `adb reverse` (not the emulator — this machine's
8GB RAM can't comfortably run Docker, an emulator, and a Gradle build at
once; see `docs/running-locally.md`). Voice message recording confirmed
working end to end. Two real bugs surfaced only under real-device use —
a Room-list duplicate-key/wrong-membership-data bug, and the Chats list
never having had a live subscription — both fixed; see decision-log,
2026-09-01. That entry also corrects an assumption from 2026-08-15:
Android push needs Firebase/FCM configured (`google-services.json`) even
for a dev-client build, not just standalone. Push notifications are now
**confirmed fully working end to end** — token registration, an FCM V1
service account key uploaded to the correct EAS credentials slot (not
the visually similar but unrelated "EAS Submit" one — see decision-log),
and a real notification banner arriving on a backgrounded/locked phone.
The native image picker is confirmed too (exercised for real picking
both photos and videos for Phase 7's story creation, below). iOS remains
entirely untested on real hardware. See `docs/phase/phase06.md`.

**2026-09-02: Phase 7 — Stories, done and verified on the same real
device.** Per-Room ephemeral photo/video stories, a story-ring row, a
full-screen viewer, 24h expiry enforced by RLS itself, and an hourly
`pg_cron` job that deletes expired media from storage for real —
verified directly by backdating a test story and confirming the actual
storage object came back `404` afterward, not just that the row was
gone. Two things the mock's UI didn't actually model correctly only
surfaced once real accounts had real stories at the same time: the
viewer paged through every Room member's stories as one interleaved
sequence at first (fixed to group per-author, real-Instagram-style), and
its progress bars were purely decorative until an auto-advance timer was
added (image: fixed duration; video: tracks actual playback and advances
on end, not a fixed timer). See decision-log, 2026-09-02.

**2026-09-02: Phase 8 — Notifications, done.** Every event type in the
mock's `NOTIFICATIONS` array now has a real trigger and a real push
notification: replies, @mentions (posts and comments), aggregated post
likes ("nadia and 4 others liked your post"), join requests, and pinned
posts — five `security definer` trigger functions feeding a Database
Webhook → Edge Function → Expo Push pipeline that mirrors Phase 6's chat
push exactly. The `notifications` table itself dates back to Phase 1;
this phase is entirely the fan-out. A grouped Activity feed
(`app/notifications.tsx`, Today/This week/Older), a per-Room mute
toggle, an unread badge on the feed's bell icon, and a mods-only pin
action in post detail round out the client side. See decision-log,
2026-09-02.

**2026-09-02: starting the Bones Phase** — a UI/UX polish and mobile
performance pass across every screen built in Phases 0-8, inserted ahead
of Phase 9 (Trust & Safety) since real-device testing keeps surfacing UX
issues late and the surface area only grows from here. Verified on the
Galaxy A14, the same physical device used since Phase 6. Next after this:
Phase 9 — Trust & Safety.

**2026-09-22: Phase 9 — Trust & safety, done.** Everything the stores
check for user-generated content is built and verified against the live
local stack:
- blocking, enforced by the server both ways
- moderation tools with one rank rule
- reports that reach an app admin, with evidence the server keeps
- a content filter that refuses slurs before they're posted
- community guidelines with a published contact address
- real account deletion, in the app or by email

Along the way it also fixed CI, which had silently failed for two weeks,
and a bug that had hidden every database error message from the screen.
Found and left for Phase 10: the push webhooks' Edge Functions trust any
caller. See decision-log, 2026-09-21 and 2026-09-22. Next: Phase 10.

**2026-09-21: Bones Phase closed; the path to a real release is now
planned end to end.** Nine of Bones' ten items are done, and the tenth
(right-sized image variants) is blocked on a paid Supabase feature. The
React Compiler work that followed it now compiles every component, and CI
enforces that. The goal from here is **a downloadable Android APK first,
then the Play Store, then the App Store**, so the roadmap gained an **APK
Beta Phase** between Phases 11 and 12. It's inserted by name rather than
renumbered, the same way Bones was, so existing Phase 9-13 references stay
valid. Phases 9, 11 and 12 were also re-audited against the stores'
current requirements and what's actually built: Phase 9 gained items it
was missing, password reset moved from Phase 12 to Phase 11 because it
never depended on Apple, and the privacy policy moved ahead of the first
public download. See decision-log, 2026-09-21. Next: Phase 9.

**2026-10-08: the release path changed, and Apple is set aside.** A
private APK goes to a few testers first. The same testers then move into
Google Play's closed test ($25 once), and the app is released from
there. There is no public APK link any more: wherever Google's developer
verification is enforced, a public sideloaded app needs the same $25
account Play does, so the public half of the APK Beta Phase bought
nothing Play doesn't. Apple ($99 a year) is not scheduled; its items sit
at the end of Phase 12. `chasien.com` is already owned, so real email
needs no new spending. See decision-log, 2026-10-08.

Previously: the feed is real end to end — posts with text, images, and
polls; likes; one-level threaded comments — all verified with two real
accounts against the live local stack, with post images held in a
private, membership-gated bucket behind short-lived signed URLs. Media
currently runs on Supabase Storage rather than Cloudflare R2, behind a
one-file seam, because R2 can't be provisioned or verified locally; the
swap is scheduled in Phase 11 where the bucket was already listed. See
`docs/phase/phase05.md`.

Earlier still: Rooms are real — Discover browses
actual public/request Rooms, Create Room writes a real row, and all three
join flows (public/request/invite) work end to end through a new
`room-membership` Edge Function, verified with two real accounts —
including the core privacy guarantee, that an invite-only Room is
completely invisible (empty Discover, "Room not found", zero rows from a
raw REST query) to someone who isn't a member or invitee. Community
Settings has a real visibility picker, members-can-post toggle, and
owner-only role management. See `docs/phase/phase04.md` for the full
write-up, including three real bugs live verification caught that
typecheck/lint didn't. (Phase 3's app shell — see `docs/phase/phase03.md`
— is still verified on web and a real Android emulator only, not iOS or a
physical device.)

---

## Phase 0 — Foundation & tooling

Goal: an empty-but-real project skeleton, not another mockup.

- [x] Create `mobile/` — React Native app via Expo, TypeScript
- [x] Create `supabase/` — Supabase CLI init (`migrations/`, `functions/`
      created on demand, e.g. via `supabase migration new`)
- [x] Decide env/secrets handling (`.env.local`, never committed — added to
      `.gitignore`)
- [x] Add `.claude/` (or whatever's untracked) to `.gitignore` — cleanup
      from repo push
- [x] GitHub Actions: lint + typecheck on push, path-filtered to `mobile/`
- [x] Port design tokens from `app_reference/src/styles/tokens.css` into
      the RN app's theme (`mobile/src/constants/theme.ts`) — don't
      redesign, translate

**Exit condition:** `expo start` runs an empty app, `supabase start` runs
locally, CI is green on an empty diff.

---

## Phase 1 — Core data model & backend

Goal: the schema and permission rules that everything else depends on.

- [x] Schema: `profiles`, `rooms`, `room_memberships` (role: owner/mod/member,
      join_state: approved/pending/invited)
- [x] Schema: `posts`, `post_media`, `comments`, `post_likes`, `polls`,
      `poll_options`, `poll_votes`
- [x] Schema: `stories` (with expiry timestamp)
- [x] Schema: `conversations` (room channels + DMs, unified),
      `conversation_participants`, `messages`, `message_reactions`
- [x] Schema: `notifications`
- [x] Schema: `reports`, `blocks`, `moderation_actions` — see
      `store-compliance.md`, these are day-1, not deferred
- [x] Row Level Security: deny-by-default, membership-scoped reads, on
      every table above
- [x] `room_memberships` writes closed to direct clients entirely (reads
      only) — join/approve/invite/role-change routes through Edge
      Functions (Phase 2/4), not RLS write policies, since a bug in a
      write policy on the one table everything else's access derives
      from is a worse failure mode than a bug in application code
- [x] Local seed script (`supabase/seed.sql`, ported from
      `app_reference/src/data/mock.js`)
- [x] Table-level `GRANT`s to `authenticated` (`grants.sql`) — RLS
      policies alone aren't sufficient; found this by hitting "permission
      denied" on every query until it existed
- [x] Verified live: a non-member sees 0 rows across posts/messages/
      stories/memberships in a Room with real seeded content, a real
      member sees all of it, and a direct INSERT attempt from a
      non-member is rejected by RLS — not assumed, run against a live
      local Postgres via `supabase start`

**Exit condition — met:** every table has RLS on, a second test user
genuinely cannot read a Room they're not a member of. Verified by hand
(see `docs/phase/phase01.md`), which caught two real bugs (missing
grants, an RLS recursion bug) that "it compiles" would have missed.

---

## Phase 2 — Auth

Goal: real accounts, sessions that don't leak, matching the mock's flow.

- [x] Supabase Auth: email/password, `enable_confirmations = true`
- [x] Session storage in RN app — `LargeSecureStore` (AES-256 blob in
      AsyncStorage, key in `expo-secure-store`), Supabase's own documented
      Expo pattern, not AsyncStorage in plaintext
- [x] Login / Sign up screens — single-screen signup covering the mock's
      fields (email, handle, display name, password, agree-to-guidelines);
      Apple/Google buttons and password reset deliberately left out, no
      backend for either yet — see decision-log
- [ ] Plan (don't build yet) Sign in with Apple — required before iOS
      submission if any social login is added later, cheaper to design the
      auth screen for 3 providers now than retrofit — still just a plan,
      unchanged this phase. **Actual build deferred to Phase 12**, see
      decision-log 2026-08-13 — OAuth needs a registered provider app,
      which needs the paid Apple Developer Program membership that Phase
      12 is the first point we spend money on.

**Exit condition — met:** can sign up, get gated on email confirmation,
confirm, log in, session round-trips through encrypted storage, refresh
token works, log out revokes it server-side, and a tampered or malformed
token is rejected (401) by PostgREST. Verified against the live local
stack via a 14-check script, not assumed — see `docs/phase/phase02.md`,
which also documents two false failures the verification script itself
produced before being fixed.

---

## Phase 3 — App shell & navigation

Goal: every screen from the mock exists as a real (data-empty) RN screen.

- [x] Expo Router file-based routes mirroring `App.jsx`'s routes (e.g.
      `/c/:communityId` → `app/c/[communityId]/index.tsx`) — see
      decision-log, 2026-08-13 "Phase 0 scaffold". `TabBar` stayed a plain
      shared component rendered per-screen (like the mock), not an Expo
      Router `Tabs` layout — its destinations (current Room, current user)
      aren't a fixed route set
- [x] Load `Caprasimo`/`Figtree` via `@expo-google-fonts/*` + `useFonts()`,
      coordinated with the splash screen — `constants/theme.ts` already
      references the expected font names. Found and fixed a pre-existing
      web font-name mismatch along the way (`Fonts` had dropped a
      web-specific CSS-var indirection left over from before real fonts
      existed) — see decision-log
- [x] Shared components: Avatar, Icon, TabBar — ported, not redesigned
      (`react-native-svg` for Icon, `expo-linear-gradient` for Avatar)
- [x] Screens wired to Phase 1 backend but can render "empty state" —
      no mock data left in the real app. Scoped as shells: navigation,
      chrome, and empty states are real; Room/post/chat data-fetching and
      mutations (join, post, message) stay deferred to Phases 4-6 per
      those phases' own goals

**Exit condition — met:** navigated the entire app end to end, twice
over. First in a browser (three rounds) against the live local stack —
sign up, confirm by email, log in, every screen reachable from the UI,
a page reload while logged in, direct navigation to every dynamic
route, log out — zero console errors. Then for real on a local Android
emulator (SDK 57's Expo Go build sideloaded directly, since both app
stores were still lagging behind the new SDK) — real signup, real
email confirmation, real login, screens rendering with the correct
fonts and theme. Not yet run on iOS or a physical device (neither
available in this environment) — do that before treating this exit
condition as fully closed. Caught and fixed three real bugs this way
that typecheck/lint didn't: `LargeSecureStore` crashed outright on web
(`expo-secure-store` has no web implementation), that fix's own web
fallback collided with AsyncStorage's storage key and corrupted the
encryption key on every login, and the font mismatch above. Full
write-up: `docs/phase/phase03.md`.

---

## Phase 4 — Rooms core

Goal: Discover, join, and own a Room for real.

- [x] Discover screen: browse public Rooms — real query against `rooms`,
      RLS-filtered (public/request listed to everyone, invite hidden
      unless already a member)
- [x] Join flows: public (instant), request-to-join (pending → approved),
      invite-only — all three via the `room-membership` Edge Function
      (`supabase/functions/room-membership`), since `room_memberships` has
      zero client write policies by design (Phase 1)
- [x] Create Room flow, creator becomes `owner` — direct client insert
      into `rooms` (RLS + an existing Phase-1 trigger handle owner
      assignment atomically), not an Edge Function
- [x] Community Settings: visibility picker, members-can-post toggle, role
      management (owner/mod) — promote/demote between member/mod;
      ownership transfer exists in the Edge Function but isn't exposed in
      this phase's UI (not asked for in this checklist)
- [x] Room feed: membership-gated empty state (pending/invited/member
      states all real) — reverse-chron/pagination is moot until Phase 5
      puts actual posts in a Room to order

**Exit condition — met:** verified with two real accounts against the
live local stack (signup, email confirmation, real login for both) — A
creates a public, a request, and an invite-only Room; B can instantly
join the public one, has to wait on A's approval for the request one, and
cannot see the invite-only one exists at all (empty Discover result, "Room
not found" on direct navigation, zero rows back from a raw REST query)
until A invites B by handle and B accepts. Role management (promote B to
mod) verified too. Full write-up, including three real bugs live
verification caught that typecheck/lint didn't: `docs/phase/phase04.md`.

---

## Phase 5 — Posts & engagement

Goal: the feed actually does something.

- [x] Create post: text + image — one atomic `create_post()` RPC, since
      post + media + poll is four dependent inserts and authors have no
      DELETE policy to roll a half-built post back with
- [x] Media upload via signed URL, client-side compress/resize before
      upload (protects the free tier — see `architecture.md`).
      **Running on Supabase Storage, not R2 yet** — R2 has no local
      emulator and needs real credentials, which would have made this
      the first phase unverifiable against the live local stack. Written
      behind a one-file seam (`lib/media.ts`); the swap is Phase 11's,
      where the bucket was already listed. Private bucket + signed URLs,
      not public — a public bucket would quietly undo the Room-isolation
      guarantee Phases 1 and 4 established
- [x] Post detail + threaded comments (one level deep, per feed.sql's
      trigger — the reply itself offers no further Reply)
- [x] Likes
- [x] Polls: create, vote, live results — a vote can also be *changed*,
      which the mock disallowed; the schema always permitted retracting,
      and permanently stranding a mis-tap isn't acceptable in a real app

**Exit condition — met:** verified across three independent layers, not
just the UI. 8/8 SQL checks on the `create_post` RPC (guards, atomicity,
one-vote-per-poll), 9/9 storage-policy checks with real user sessions
(including that a non-member can neither sign, download, nor publicly
fetch a Room's images), and 11/11 end-to-end UI scenarios with two real
accounts acting simultaneously — a post carrying both an image and a
poll round-trips through the real backend, the image rendering from a
genuine signed URL in both feed and detail. Zero console errors, and
every count in the UI cross-checked against direct SQL. Full write-up,
including four bugs that neither TypeScript nor a browser could have
caught: `docs/phase/phase05.md`.

---

## Phase 6 — Chat & realtime

Goal: the messaging half of "Telegram-like."

- [x] Unified inbox: Room group chat + DMs in one list — one
      `security_invoker` view (`my_inbox`), not a client-side merge of
      two queries
- [x] Realtime delivery via Supabase Realtime, gated by the same
      membership check as everything else — `postgres_changes` for
      messages/reactions/read-receipts (RLS-gated); Broadcast, not a
      table, for typing indicators (nothing there is worth persisting)
- [x] Typing indicators, read receipts, reactions
- [x] Image + voice message attachments. **Running on Supabase Storage,
      not R2 yet** — same reasoning and same one-file-seam pattern as
      Phase 5's post images (`lib/media.ts`/`lib/messageMedia.ts` now
      share their compress/upload/sign internals via
      `lib/mediaUtils.ts`); the R2 swap is still Phase 11's
- [x] Push notifications for new messages (Expo Push) — send side wired
      and verified (a Database Webhook → Edge Function → Expo Push API
      on every new message); actual device delivery still blocked on a
      one-time, free EAS project setup step the user hasn't completed
      yet (see `docs/phase/phase06.md` §2.7)

**Exit condition — met:** verified with two real accounts (and a third,
for the isolation check) against the live local stack — realtime message
delivery confirmed in both a Room channel and a DM without a reload, and
a non-member's inbox never lists the Room's channel and a raw REST query
against `my_inbox` for that channel's id returns zero rows even for a
known conversation id. 8/8 SQL-level checks and 10/10 end-to-end UI
scenarios; full write-up, including the same RETURNING/RLS-timing bug
class recurring a third time and a reply-to Pressable-nesting bug:
`docs/phase/phase06.md`.

---

## Phase 7 — Stories ✅ done (2026-09-02)

Goal: ephemeral content that's actually ephemeral.

- [x] Story creation: image/short video, per-Room
- [x] Story viewer UI (port `StoryViewer.jsx` flow) — reworked to group
      by author rather than the mock's flat sequence, and to
      auto-advance once a segment fills, both found wrong only once
      actually used on a real device; see decision-log, 2026-09-02
- [x] Expiry: stories stop showing after 24h — enforced by RLS itself,
      not just a client-side filter
- [x] Storage lifecycle: expired story media actually gets deleted from
      storage, not just hidden — free-tier storage cap protection.
      Storage runs on Supabase Storage for now, same as Phase 5's
      post-media (Cloudflare R2 can't be provisioned/verified locally;
      swap lands in Phase 11 alongside the rest of that seam)

**Exit condition:** a story posted 25h ago is gone from both the UI and
the storage bucket, unattended. Verified directly — inserted a story
backdated 25h, invoked the cleanup function, confirmed both the row and
the actual storage object were gone (a raw `GET` against the storage API
returned `404 NoSuchKey`), not just that the UI stopped showing it. See
decision-log, 2026-09-02. Full write-up: `docs/phase/phase07.md`.

---

## Phase 8 — Notifications ✅ done (2026-09-02)

Goal: users know when something happened without polling.

- [x] In-app notifications feed, grouped (Today / This week — port
      `Notifications.jsx`) — added a third "Older" bucket, since a real
      feed accumulates indefinitely unlike the mock's static seed data
- [x] Push notifications: likes, replies, mentions, join requests — plus
      pinned posts, which the mock's static array didn't model but the
      real pin action (below) needed
- [x] Notification preferences (mute a Room's notifications)

**Exit condition:** every event type in the mock's `NOTIFICATIONS` array
has a real trigger and a real push notification. ✅ See decision-log,
2026-09-02. Full write-up: `docs/phase/phase08.md`.

---

## Bones Phase — UI/UX polish & mobile performance

Goal: the app should feel good and run smoothly on the real hardware
available, not just be feature-complete. Inserted here, ahead of Trust &
Safety, on purpose — every phase so far has been "make the feature real,"
verified mostly on a single physical device (the Galaxy A14) plus a
browser, and real-device testing has already surfaced UX problems late
(Phase 7's story sequencing/progress bars, Phase 8's bucket grouping).
Better to do one systematic pass across every existing screen now, while
the surface area is still Phases 0-8's worth and not Phases 0-13's. Two
items below are pulled forward from Phase 10 (list virtualization/image
caching, loading/empty/error-state audit) rather than duplicated there —
Phase 10 keeps a re-verification pass instead, see its note below.

**Status: complete as of 2026-09-15** — nine of the ten items below are
checked. The tenth, the image-loading item, is done except for
right-sized variants, which need Supabase's paid image transformations
(see that item). *(This line said "all nine" until 2026-09-21. The
composer item was added after the count was written.)*
The exit condition's "feels smooth, no dropped-frame scrolling" is a
good-faith read from manual on-device testing (scrolling stayed
responsive throughout the memory-profiling swipes, no visible jank
noticed across every screen walked this phase), not a frame-timing
profiler measurement — this project doesn't have GPU profiling tooling
set up, so that's as far as "smooth" was verified. Two real bugs were
found and fixed by real-device testing specifically, not just code
review, in this phase's final sessions (Discover's white status-bar
strip; a multiline text field that hid its own first lines at a larger
font scale) — the kind of thing this phase existed to catch before they
reached Phase 9 and beyond.

**2026-09-10:** this checklist sat untouched through several real commits
that actually did Bones Phase-shaped work (the black/white/gray theme
system, the enlarged tab bar, filled tab icons, skeleton loaders, unified
empty states, haptics), so it stopped reflecting reality. Audited against
the actual code rather than assumed — one item is genuinely done, two are
real but narrow, one is partial, and four haven't been started at all. See
decision-log, 2026-09-10, for the full evidence behind each line below.

- [x] UI consistency audit — done, but as a redesign rather than the
      drift-fix originally scoped: `constants/theme.ts` replaced
      `app_reference/`'s single "Organic" dark palette outright with a new
      black/white/gray system in Light and Dark modes, and every screen
      now reads spacing/type/color from that one shared token file via
      `useTheme()` instead of per-screen values — consistency by
      construction, not a manual per-screen patch pass. **2026-09-11
      follow-up:** actually walked the code for color drift (not assumed
      from the token system existing) and found real leftovers — a
      pre-Bones-Phase cream hardcoded in 5 places under two slightly
      different hex values, a destructive-action button not using the
      dedicated `error` token, and a real bug (an invisible toggle thumb
      in Light mode, caught by hand on the device) — all fixed; see
      decision-log, 2026-09-11. **Same-day follow-up:** corner radius and
      type scale audited too — fixed Create Room/Room Settings' mismatched
      avatar-preview radius, and introduced a real `Typography.label`
      token for the small uppercase field/section label, which 9 of 11
      screens had silently paired with the *regular*-weight font file
      instead of the bold one, so it likely never rendered bold at all;
      see decision-log, 2026-09-11. Spacing itself was checked too — the
      common `paddingHorizontal` values (16, 20) already agree with each
      other everywhere, just aren't sourced from a named token, so nothing
      needed fixing there. Every sub-audit above (color, radius,
      type-scale, spacing) is now genuinely done
- [x] Small-screen audit: verify every screen on a small form factor
      (compact Android width, e.g. an iPhone-SE-class 375px-equivalent)
      — check for truncation, overflow, tab bar / keyboard collisions.
      **2026-09-15:** driven live at a 375px viewport (Expo web + a
      headless browser, not just code review) across login/signup, Home,
      Discover, Search, Chats, Notifications, a Room feed, a chat thread
      with the composer filled, Room Settings, Create Room, create-post,
      and Profile — each checked both at initial scroll position and
      scrolled to the true bottom, since a floating tab bar/FAB always
      overlaps whatever's currently at the bottom of an *unscrolled* list,
      which isn't itself a bug. Found and fixed one real one: a Room feed
      with few posts (shorter than the viewport) let the floating
      `PostFab` "+" button permanently cover the last post's like/comment
      row with no amount of scrolling able to clear it, because the
      feed's bottom padding only reserved space for the tab bar
      (`useTabBarClearance()`), not the FAB's own 54px on top of that.
      Fixed in `app/c/[communityId]/index.tsx` by reserving
      `clearance + FAB_SIZE + Spacing[3]` at the feed's bottom instead of
      just `clearance`, whenever `canPost` (i.e. whenever the FAB actually
      renders) — `FAB_SIZE` now exported from `PostFab.tsx` rather than
      re-guessed. Everything else checked (category pill wrapping, member
      rows, poll inputs, chat composer growing to multiple lines, name/
      title truncation) held up cleanly — no other overflow, truncation,
      or collision found. See decision-log, 2026-09-15, for the full walk
      and what was and wasn't covered (native keyboard behavior on a real
      device is out of scope for a web-driven check — bug-fix.md #7
      already covers that separately)
- [x] List virtualization pass: tune `FlatList` (or migrate hot lists to
      `FlashList`) — `windowSize`, `removeClippedSubviews`,
      `getItemLayout` where row height is knowable — for the feed, chat
      message lists, notifications feed, and the story-ring row.
      **2026-09-15:** all four named lists done, `FlatList` throughout
      (no `FlashList` needed). Room feed and chat thread already used
      `FlatList` — added `removeClippedSubviews`/`windowSize`/
      `maxToRenderPerBatch`/`initialNumToRender` to both (no
      `getItemLayout` on either — post/message height varies with
      text/media/polls, so it isn't knowable). The notifications feed
      (grouped Today/This week/Older) was a `ScrollView` with three
      nested `.map()`s — rebuilt as a `SectionList`, the correct
      virtualized primitive for grouped data, with the same tuning props.
      The story-ring row was a horizontal `ScrollView` + `.map()` —
      converted to a horizontal `FlatList` (skipped `getItemLayout` here
      specifically: item width is fixed, but the list also has a
      `ListHeaderComponent` ("Your story"), and hand-computing offsets
      around a header adds a fragile magic-number risk for a list that's
      normally only a handful of items — not worth it for this one).
      Deliberately **not** touched: Home's Room list and the Chats
      inbox list are the same untuned `ScrollView` + `.map()` pattern
      but weren't named in this checklist item's own scope (the feed/
      chat/notifications/story-row four) — flagged as a follow-up
      candidate, not silently folded in. Chat message pagination (the
      thread currently loads a whole conversation's history at once, no
      `onEndReached`) is a separate, larger concern than this item's
      literal scope (windowing an existing list) and wasn't touched
      either. See decision-log, 2026-09-15
- [ ] Image loading/caching pass: `expo-image` cache policy, placeholders
      (blurhash or solid-color), and right-sized variants for thumbnails
      vs. full-screen views instead of always loading the full asset.
      **Partial — 2026-09-15:** cache policy and placeholders done;
      right-sized variants blocked, not implemented (see below).
      `cachePolicy="memory-disk"` added to every remote-image call site
      app-wide (Avatar, post images, chat images,
      Discover cards, profile banner/post-grid, Chats inbox thumbnails,
      story viewer, post detail) — local file-picker previews (create-
      Room, create-post, create-story) deliberately skipped, caching is
      meaningless for a `file://` URI that's about to be uploaded and
      discarded. Solid-color placeholders added everywhere a real gap
      existed: `Avatar.tsx`'s photo case rendered nothing at all while
      loading instead of its own gradient/color fallback (now the
      fallback renders as a base layer, the photo cross-fades on top,
      `transition={200}`) — same fix applied to Discover's Room-card logo
      and Profile's banner, which had the identical gap. Most other call
      sites already had a `backgroundColor` on the image's wrapper (a
      legitimate solid-color placeholder) from earlier work — left as-is.
      Also fixed in passing: `MessageBubble.tsx`'s two chat-image call
      sites were using React Native's core `Image`, not `expo-image` at
      all — no caching, no placeholder support, ever, regardless of this
      pass — switched to `expo-image`. **Right-sized thumbnail/full-size
      variants: not implemented, and not currently implementable.**
      Supabase Storage's image-transformation API (`storage.image_
      transformation` in `supabase/config.toml`) is Pro-plan only and
      deliberately left disabled — this project has stayed on the free
      tier throughout (see `mediaUtils.ts`'s own comments on protecting
      free-tier storage/egress), so there's no dynamic per-request resize
      endpoint to request a smaller variant from. The existing mitigation
      is upload-time, not request-time: `compressImageForUpload()`
      already caps every asset to 1080px on its longest edge (or a
      cropped 1080px-class preset for feed/story uploads) before it ever
      reaches storage, and `expo-image` downsamples during decode to
      roughly its rendered `style` size regardless. Generating and
      uploading a second, genuinely smaller thumbnail variant per image
      would work, but touches the upload pipeline (extra encode, extra
      upload, extra storage object per image) — a real feature, not a
      client-side polish tweak, and out of scope for this pass. See
      decision-log, 2026-09-15
- [x] Loading / empty / error states audited on every screen, not just
      the happy path. **2026-09-15:** every remaining screen this
      checklist item named — Room feed, Chats inbox, chat thread, post
      detail, story viewer, profile, friends, the "View All Rooms" list,
      Room Settings, and a Room's own chat/sub-group list — now uses
      `Skeleton`-shaped loading states (a new `PostCardSkeleton`,
      reused across the Room feed and post detail, plus per-screen row/
      field skeletons matching each screen's real layout) and `EmptyState`
      instead of a bare `ActivityIndicator` or ad hoc text. Auth screens
      (`login.tsx`/`signup.tsx`) turned out to need nothing — their only
      `ActivityIndicator` was already the correct thing, a submit-button
      spinner, not a content gate; same for `_layout.tsx`'s one-time
      session-check spinner, a true app-boot gate with no list shape to
      skeleton. Two real bugs found and fixed along the way, not just
      polish: the chat thread's `messages` state used `[]` for both
      "still loading" and "genuinely empty," so a conversation with real
      history could flash "No messages yet" for a moment before its
      messages arrived — now `null` means loading, distinct from a real
      empty array, threaded through every `setMessages` call site. And
      the story viewer (`story.tsx`) had several text/icon colors reading
      from the app's Light/Dark theme despite sitting on a screen that's
      always dark by design — invisible-on-light-background territory,
      never caught because nothing here had been checked against Light
      mode on a real device before; fixed to the fixed cream palette the
      rest of that screen already uses. See decision-log, 2026-09-15
- [x] Animation and transition polish (`react-native-reanimated`) —
      screen transitions, tab switches, modal/sheet presentations.
      **2026-09-15:** tab switches were already done (`animation: 'none'`
      on the four tab destinations, from the earlier bug-fix pass).
      Modal/sheet presentations: the four screens shaped like a compose
      sheet — Cancel/X, centered title, primary action on the right, full-
      screen form (`create-community`, `create-post`, `create-story`,
      sub-group `chat/create`) — animated with the same slide-from-right
      push as "going deeper" into a Room or a post, despite reading as
      "back out to where I was" when dismissed. Now
      `presentation: 'modal'` in `_layout.tsx`. The story viewer (full-
      bleed media, X to close) got `animation: 'fade'` instead — a modal
      sheet's peek-of-the-screen-behind look is wrong for a full-bleed
      viewer; a cross-fade is the same beat Instagram/Snapchat's own story
      viewers use. Screen transitions elsewhere deliberately left on React
      Navigation's default slide — already a considered decision (bug-fix
      #4), not an oversight; revisiting it isn't part of this pass.
      `react-native-reanimated` itself: was a dependency with zero real
      call sites anywhere in the app (Skeleton's shimmer and the story
      progress bars, both misattributed to it in an earlier decision-log
      entry, actually use React Native's own core `Animated` API) — added
      two real, tasteful micro-interactions: a heart-pop bounce on
      `PostCard`'s like button, and a press-squish on `PostFab`. Hit one
      real compatibility snag: this project's React Compiler flags
      Reanimated's idiomatic `sharedValue.value = ...` mutation as
      "cannot be modified" (`react-hooks/immutability`) — the compiler's
      static analysis has no way to know a shared value's `.value` is
      deliberately mutable, the same class of false positive
      `Skeleton.tsx`'s `Animated.Value` ref already needed a suppression
      comment for. Suppressed the same way, not worked around.
      **Superseded, 2026-09-17/20:** those suppressions turned out to be
      expensive — *any* react-hooks suppression makes the React Compiler
      skip the whole component silently, which is how 26 of 85 files ended
      up uncompiled while lint, typecheck and Metro all stayed green. Both
      are now written the compiler's way instead (`.get()`/`.set()` on
      shared values, `useState(() => new Animated.Value(0))` for the refs),
      every suppression is gone, all 102 components compile, and
      `npm run check:compiler` runs in CI so a new skip fails the build.
      See decision-log, 2026-09-17 and both 2026-09-20 entries. Further
      "polish" (more micro-interactions, custom screen transitions) has
      no natural finish line and isn't pursued further here — this item's
      three named things (screen transitions, tab switches, modal/sheet
      presentations) are each genuinely addressed. See decision-log,
      2026-09-15
- [x] Cold start time measured and reduced (font loading sequence, bundle
      size) — measured on the Galaxy A14 itself, not an emulator or a
      faster dev machine. **2026-09-15:** measured directly on the A14
      over `adb` (`am start -W` for native launch timing, `dumpsys
      meminfo`/screenshots for the rest). The number that matters —
      **production JS bundle size, 5.1MB** (Hermes bytecode, via `expo
      export --platform android`) — is a genuine, actionable figure
      regardless of dev vs. release. The *stopwatch* cold-start numbers
      (32s on an icy-cold Metro cache, ~35s even with a warm one) are
      **not representative of a real user's cold start** and are reported
      as such, not as this app's real startup time — a dev-client build
      fetches an unminified JS bundle over the network on every cold
      launch, which a real release build never does (the bundle is
      embedded). Native launch time alone (`am start -W`'s `TotalTime`,
      before JS even starts) was a consistent ~3.6–4.0s across runs.
      "Reduced" wasn't attempted — there was nothing font-loading-
      specific to fix; the time is dominated by dev-client/Metro
      mechanics this project's own architecture doesn't ship to real
      users. A genuinely comparable number needs a release build, a
      separate, bigger undertaking not attempted here. See decision-log,
      2026-09-15
- [x] Memory profiling pass on the Galaxy A14 — confirm no growth/leak
      scrolling a long feed or chat history, given this project's own
      8GB-RAM dev-machine constraints mean the target device can't be
      assumed to have headroom either. **2026-09-15:** profiled directly
      on the A14 via `adb shell dumpsys meminfo` before and after
      scrolling a Room feed — 55 scroll swipes across three batches.
      Views count stayed bit-for-bit identical (1237) throughout every
      measurement — the clearest possible signal the virtualized
      `FlatList` isn't leaking view instances. Total PSS crept up in the
      first batch (+34MB) then clearly decelerated in the next
      (+4.6MB) — consistent with one-time cache warm-up (`expo-image`'s
      decoded-bitmap cache filling to a steady state), not a per-scroll
      leak, which would show sustained linear growth instead. No chat-
      history scroll test was done (ran out of reliable on-device
      navigation time this session — see decision-log for why blind
      `adb shell input tap` navigation kept missing the Chats tab); the
      Room feed result is the meaningful one since it's the same
      `FlatList` virtualization pattern (tuned in the earlier list-
      virtualization pass) the chat thread also uses. See decision-log,
      2026-09-15
- [x] Touch target and accessibility pass: minimum tap sizes, and
      confirm layouts survive larger system font-scale settings without
      breaking. `accessibilityLabel` went from 4 usages to 56 across 27
      files, `accessibilityRole` and `accessibilityState` from 0 to 66 and
      22 — every icon-only button (back/close chevrons, camera/addPhoto
      photo-picker badges, search, bell, settings gear, send/attach,
      PostFab, avatar-preview taps that open a profile) now has a real
      label instead of announcing nothing, and every custom toggle/radio/
      checkbox this app hand-rolls instead of using RN's own primitives
      (Room visibility choices in 3 places, category chips in 2, the
      mute/members-can-post toggle pills, the sign-up age checkbox, poll
      options, tab bar tabs, filter chips, the sub-group expand chevron)
      now carries `accessibilityRole`/`accessibilityState` so a screen
      reader announces it as the control it actually is, not a bare
      `View`. Undersized (<44px, no `hitSlop`) targets got one: the chat
      composer's attach/send buttons, the post-detail composer's send
      button and two avatar-preview taps, and the theme-color swatch
      picker. **2026-09-15, on the Galaxy A14:** system font scale set to
      1.3× via `adb shell settings put system font_scale 1.3`, walked
      Home, Discover, a Room feed, and Room Settings. Found and fixed a
      real bug along the way, not just checked boxes: `c/[communityId]/
      settings.tsx`'s Description field (and `u/[userId]/edit.tsx`'s Bio
      field, identical pattern) showed several of its own lines —
      sometimes the whole first sentence — invisible above the box, with
      only the bottom lines' cap-heights peeking through cut off. Two
      plausible fixes (`height`→`minHeight`, an explicit `lineHeight`)
      each looked reasonable and neither changed anything on a real
      reload; the actual cause was Android's multiline `TextInput`
      scrolling to the cursor once a controlled `value` carries real
      text and defaulting that cursor to the *end* of the string —
      invisible at normal font scale (the text fits without wrapping) but
      glaring once wrapped-and-scrolled-off at 1.3×. Fixed by pinning
      `selection={{start: 0, end: 0}}` until the field is actually
      focused, confirmed resolved on a fresh reload. Other screens
      checked held up cleanly at 1.3× — header titles truncate correctly
      via existing `numberOfLines`, no other clipping/overlap found.
      **Scope note:** this walked a representative set of screens, not
      literally every one of the ~28 in the app — but the actual bug
      found was systemic (the same "pre-filled multiline field" pattern
      recurs), not a one-off, and both real instances of that pattern are
      now fixed. `allowFontScaling`/`maxFontSizeMultiplier` were never
      added anywhere — nothing found needed them; adding either
      preemptively without a located problem would be guessing. See
      decision-log, 2026-09-15
- [x] Post composer's review step becomes Instagram's New Post screen,
      in four stages, each verified on the Galaxy A14 before the next
      (all four done, 2026-09-16):
  - [x] **Stage 1 — the screen.** Media previewed at exactly the feed's
        size and crop, borderless caption, Post button pinned at the
        bottom, back arrow to the picker. Lint/typecheck clean; tested
        on the Galaxy A14 by the developer, 2026-09-16. See decision-log,
        2026-09-16
  - [x] **Stage 2 — photo editor.** Crop (pinch/drag inside a square,
        portrait or landscape frame), rotate, flip, reset; one shape per
        post; portrait is 3:4. Client-only, no new dependency. Lint/
        typecheck clean, crop math property-checked; tested on the Galaxy
        A14 by the developer, 2026-09-16. Follow-up fix the same day: the
        photo grid remembers what's already in the post (duplicate
        photos). See decision-log, 2026-09-16
  - [x] **Stage 3 — Add location.** Free-text place name (no paid places
        API): `posts.location` column, `create_post` parameter, shown on
        the post card. `20260916160000_post_location.sql`, `LocationSheet`,
        row on the review screen, post card + detail; lint/typecheck clean;
        backend verified against the local stack (11 location checks +
        30-check smoke + 38-check security suite); tested on the Galaxy A14
        by the developer, 2026-09-16, including a follow-up fix for the
        sheet hiding behind the keyboard. See decision-log, 2026-09-16
  - [x] **Stage 4 — Tag people.** Code in (`20260916170000`/`170100`,
        `TagPeopleSheet`, `PostTags` badge/line, "Remove tag" in the post
        menu, `tag` notification + push text); lint/typecheck clean;
        backend verified (15 SQL rule checks, 9 API checks, plus smoke,
        location, posts-grants and security suites). Built as planned below
        except writes go through a SECURITY DEFINER `tag_people_in_post()`
        with no client INSERT at all — a client insert checked by RLS would
        have revealed blocks through its errors. Tested on the Galaxy A14 by
        the developer, 2026-09-16, including the tag notification and push
        arriving on the phone from a second account.
        Original plan: `post_tags` table written only through
        `create_post`, which drops anyone who isn't an approved member of
        the Room or has a block either way; the people picker can read the
        Room's approved members directly (fellow members already can,
        since `20260814073649_members_can_see_each_other.sql` — no new
        search RPC needed, just filtering out blocks); a `tag`
        notification; tags shown on the post. Isolation checked
        explicitly: a non-member listing members, tagging a non-member,
        and reading another Room's tags must all come back empty

**Exit condition:** the app feels smooth (no dropped-frame scrolling on
feed/chat/notifications, no layout breakage) on the Galaxy A14 specifically,
and every screen visually matches `app_reference/`'s design language.
Verify on the same real device the rest of this project has been verified
on, not just in a browser or emulator. Full write-up: `docs/phase/bones.md`.

---

## Phase 9 — Trust & safety (store-required, not optional) ✅ done (2026-09-22)

Goal: the things that get a UGC app rejected if missing. See
`store-compliance.md` for the policy citations.

**Already in place (audited 2026-09-21).** This phase is mostly client
flows and enforcement, not schema design:
- `reports`, `blocks` and `moderation_actions` exist
  (`20260813051229_trust_and_safety.sql`) with RLS. `blocks` allows
  SELECT/INSERT/DELETE and `reports` allows SELECT/INSERT.
  `moderation_actions` is SELECT-only, so moderation writes go through
  Edge Functions or RPCs, like every other authority-bearing write.
- The only thing that uses any of it today is the tag picker:
  `fetchTaggableMembers` leaves out people you've blocked.
- A Room owner can already delete any post (`delete_post`) and remove a
  member (`removeFromRoom`).
- Chat mute and ban are enforced when a message is inserted into a
  sub-group (`20260905140400`).
- Signup already has an "I'm 16 or older and accept the community
  guidelines" checkbox, but there are no guidelines for it to point to.

**Everything below is enforced server-side, not just hidden in the UI.**
The anon key ships inside every build, so anyone can call the API
directly.

The original five items were "report post/comment/user", "block both
directions", "mod actions", "abuse contact" and "account deletion". They
are expanded below to match what the stores actually check (see
`store-compliance.md`):

- [x] Report flow for posts, comments, chat messages, stories, users, and
      whole Rooms (a Room can itself be the problem). The server captures
      `content_snapshot` itself, because the reported content may be
      deleted before anyone reviews it. The client can't supply the
      snapshot. This was an open item from Phase 10's column audit
      **Done 2026-09-22** (`20260921120000`/`20260921120100`): one shared
      report sheet on all six; a fixed list of reasons plus optional
      details; the snapshot captured by a trigger; and nobody can report
      what they can't see. Verified with 42 direct-API checks, 22 on the
      `moderate` function and 34 UI checks. See decision-log, 2026-09-22
- [x] Reports reach **you**, not just the Room's mods, because the Room
      owner may be the person being reported. For example: Database
      Webhook → Edge Function → email to the abuse inbox, the same shape
      as the notification pipeline
      **Done 2026-09-22**, as push plus an in-app Reports screen rather
      than email (chosen with the user). Each report notifies every *app
      admin*, a role above every Room that only SQL can grant. Still to
      do: make your own account an app admin (locally now, hosted in
      Phase 11)
- [x] A fast way to act on a report: remove the content, and suspend the
      account across the whole app (a Supabase Auth ban, not just removal
      from one Room). Apple asks for "timely responses". Its reviewers
      have been known to spell that out as acting within 24 hours by
      removing the content and ejecting the user who posted it. At this
      scale, a written Studio/SQL procedure is acceptable if it really is
      fast
      **Done 2026-09-22**: Remove, Suspend and Dismiss on each report, in
      the app. Suspension is a Supabase Auth ban through the new `moderate`
      Edge Function, and a session already open lasts up to an hour. Left
      for later: suspending doesn't remove the person's other content, and
      a whole Room can't be taken down
- [x] Block flow, in both directions and on every surface: feed,
      comments, stories, chat, search, Discover, profiles, @mentions and
      tags, and notifications.
      - Chat: no new DM with someone who has blocked you, and no messages
        into an existing one. Phase 10's audit flagged this as unchecked.
      - Notifications: a blocked user's likes and comments don't notify
        you.
      - Settings get a blocked-users list with unblock
      **Done 2026-09-21** (`20260921100000_block_enforcement.sql`): enforced
      in RLS and triggers, with group chats collapsing on the blocker's
      device only. Verified with 47 direct-API checks, including a re-run of
      the Room isolation checks, and 21 UI checks in the real app. See
      decision-log, 2026-09-21. Left for later: presence and bio are still
      readable through the API between blocked people (Phase 10)
- [x] Filter objectionable content before it's posted. Apple 1.2 asks for
      "a method for filtering objectionable material from being posted".
      At solo-dev scale, that means a server-side word list checked
      against post, comment and message text, Room names and bios, on top
      of report-and-remove
      **Done 2026-09-22** (`20260922110000_content_filter.sql`): a
      `blocked_terms` list, severe terms only (chosen with the user),
      enforced by triggers on every text field people type into, including
      signup. Matching text is refused, with a clear message. Verified with
      29 direct-API checks (21 evasion spellings caught, 36 innocent
      phrases passed) and 15 UI checks. It also fixed a bug found along the
      way: no database error message had ever reached a screen. See
      decision-log, 2026-09-22
- [x] Mod actions in Room Settings, filling the gaps:
      - admins and mods can remove posts (today only the owner can)
      - mods can remove comments and chat messages
      - mods can mute and remove members from the UI
      - each action writes a `moderation_actions` row
      **Done 2026-09-21** (`20260921110000`/`20260921110100`): one rank
      rule for every removal; comments, messages and stories are removable
      by their authors too (they weren't before); mute is reachable from
      the app for the first time; there's a Moderation log in Room
      Settings. Verified with 41 direct-API checks, each refusal checked for
      its actual reason, and 28 UI checks. See decision-log, 2026-09-21.
      Left for later: a removed chat message stays on other viewers' screens
      until they reopen the chat
- [x] Write the community guidelines, including an explicit
      zero-tolerance line for objectionable content and abusive users.
      Link them from the signup checkbox that already says people accept
      them, and from settings. Apple expects UGC apps to have users agree
      to terms like these
      **Done 2026-09-22:** `app/guidelines.tsx`, readable signed in or
      out, linked from signup and Settings. See decision-log, 2026-09-22
- [x] Publish an abuse contact where people can find it: in the app's
      settings, and on the download page and store listing (even just an
      email, at solo-dev scale)
      **Done in the app 2026-09-22:** `info.chasien@gmail.com`
      (`constants/contact.ts`), shown in Settings, the guidelines, and
      the suspended-account login message. The download page and store
      listing carry it through their own items (APK Beta Phase, Phase 12)
      *(2026-10-08: the download page was dropped. The store listing in
      Phase 12 carries it.)*
- [x] In-app account deletion: actual deletion, not deactivation.
      - Decide per table what happens to the user's content: delete it,
        or keep it and show "Deleted user", which the client already
        renders as a fallback.
      - Remove their storage objects and push tokens.
      - Decide what happens to Rooms they **own**: hand each one to its
        longest-standing admin, or delete the Room.
      - Deleting the `auth.users` row needs the service role, so this is
        an Edge Function
      **Done 2026-09-22** (`20260922120000_account_deletion.sql`, the
      `delete-account` Edge Function, Settings → Delete account). Content
      is deleted; owned Rooms go to the next admin, then mod, then member,
      or are deleted if nobody else is in them; files and push tokens go
      too. It needs the password entered in the last 5 minutes. Verified
      with 52 direct-API checks, 4 on re-authentication and 16 UI checks.
      See decision-log, 2026-09-22
- [x] Account deletion can also be requested from the web, without
      installing the app. Google Play's Data safety form asks for that
      URL. A page with an email address or a form is enough
      **Done 2026-09-22, except publishing the page:** requests go to
      `info.chasien@gmail.com`, and app admins act on them from Settings →
      Delete an account, which finds the account by email. The text is the
      guidelines' "Deleting your account" section; putting it on a public
      URL is part of the APK Beta Phase's download page
      *(2026-10-08: now a Phase 12 item, hosted at `chasien.com`. The
      download page was dropped.)*

**Exit condition:** you could pass an App Store UGC review today, not
just "eventually". Full write-up: `docs/phase/phase09.md`. This is checked with three accounts at once (blocker,
blocked and bystander) and with direct API calls, not only through the
UI.

---

## Phase 10 — Hardening ✅ done (2026-11-10)

Goal: doesn't crash, doesn't leak, doesn't feel broken.

**The order it's being done in** (agreed 2026-10-02). Security first,
because Phase 11 puts the backend on the internet. Each slice: root
cause and plan agreed, a control run before the fix, verified on the
local stack and the A14, docs, one commit. The checklist below this
block is the original list; each slice says which of its items it closes.

- [x] Slice 1 — a push is built from the row, not the request
      (2026-09-23)
- [x] Slice 2 — **database functions anyone can call.** Not on the
      original list; found 2026-10-02 while planning. 43 of 66 functions
      were callable signed out, with only the key that ships in the app.
      `notify_mentions()` let a signed-out caller forge a mention from
      anyone to any Room member, and the membership helpers answered
      questions about other people. **Done 2026-10-02**
      (`20261002100000_functions_closed_by_default.sql`): functions are
      closed unless a migration grants them (1 for signed-out callers, 25
      for signed-in), new ones start closed, and the helpers answer only
      about the caller. 52 database checks and 17 over the live API, kept
      in `supabase/tests/`. See decision-log, 2026-10-02
- [x] Slice 3 — grant tidy-up: client-written timestamps on likes,
      reactions, hidden posts and push tokens; `my_inbox`'s stale grants.
      Also `conversations`, noticed in slice 2: its INSERT and UPDATE
      grants still list every column, `member_count` and `created_at`
      included. **Done 2026-10-02**
      (`20261002110000_remaining_blanket_grants.sql`), and it was more
      than tidying: anyone could open a DM with anyone by inserting the
      conversation row, around `start_dm()`'s friends-only and block
      rules, and a Room admin could write sub-group rows directly. Both
      closed; `conversations` has no client writes now. 50 database
      checks and 21 over the live API. See decision-log, 2026-10-02
- [x] Slice 4 — post attachments only through `create_post`: direct
      inserts into `polls`, `poll_options`, `post_media`, `events`; the
      10-media and 4-option limits exist only in the app. These three
      tables are also the last on the old all-columns grant, with UPDATE
      and DELETE grants no policy backs. **Done 2026-10-02**
      (`20261002120000_posts_only_through_create_post.sql`):
      `create_post()` and `create_event_post()` are SECURITY DEFINER and
      enforce the posting rule themselves, the limits and a media-path
      check are on the server, and `posts` (insert), `post_media`,
      `polls`, `poll_options` and `events` have no client writes. 42
      database checks, and a media post, a poll and an event made from
      the A14. See decision-log, 2026-10-02
- [x] Slice 5 — `profiles` between blocked people (bio, banner, last
      active). **Done 2026-10-02**
      (`20261002130000_profile_details_behind_get_profile.sql`): the
      table gives out id, handle, name and avatar; `get_profile()`
      returns the rest and blanks it when there's a block either way. Two
      call sites in the app changed. 26 database checks, and the profile
      screen, edit screen and preview card on the A14. Left open on
      purpose: the banner *file* is still fetchable by someone who saved
      its path before being blocked
- [x] Slice 6 — rate limits **and size limits**. Nothing limits how long
      text can be anywhere: a 200,000-character post is accepted (found
      in slice 4), and the database cap is 500 MB. Posts, comments,
      messages, bios and names need a maximum each; the numbers are a
      product decision. Rate limits: the verification email (unlimited today),
      per-person caps on posts, messages, comments, reports and friend
      requests, and a review of Auth's own limits. **Done 2026-10-02**
      (four migrations, `20261002140000` to `140300`, one new Edge
      Function, and the app's inputs). Grew when Thenuja asked whether
      the limits would actually keep storage from running out: per-minute
      limits alone wouldn't, so it also has daily caps, a cap of 50
      uploads a day, video at 25 MB instead of 50, clips at 60 seconds,
      and cleanup jobs for unused files and old notifications. Numbers in
      `architecture.md`, "Limits". 61 database checks, 16 over the live
      API, and the input caps, the limit message and the clip cap on the
      A14. See decision-log, 2026-10-02
- [x] Slice 7 — the full security re-check as one re-runnable script
      kept in the repo (September's suites were never saved). Also here,
      found in slice 6: **a new table is open by default.** Supabase's
      default privileges grant a table created by a migration to `anon`
      (read) and `authenticated` (read and write), the same default
      slice 2 withdrew for functions. RLS still decides rows, but it is
      how the all-columns grants of slices 3 and 4 came to exist.
      **Done 2026-10-02**
      (`20261002150000_closed_by_default_the_rest.sql`).
      `node supabase/tests/run.js --live` is the re-check: 521 checks,
      23 of them rules read from the database's own catalogs, 156 an
      isolation matrix, 54 every Edge Function action with the wrong
      role. Writing the rules found the worst hole of the phase: **the
      email-verification token was readable by the person it was meant
      to be emailed to**, so a domain-verified Room could be joined
      without the email. Closed. See decision-log, 2026-10-02
- [x] Slice 8 — crash handling: an error boundary (there is none), and
      Sentry's free plan wired so it does nothing until a key is set.
      Needs a Sentry account, and a line in the privacy policy.
      **Done 2026-11-09**, built with no Sentry account (Thenuja's
      choice; the account is an APK Beta Phase item). Two error screens
      in `app/_layout.tsx`: one per screen, inside the app, with Try again
      and Go back; one for the whole app, outside every provider, with Try
      again. Before, one screen's crash blanked the whole app.
      `lib/crash-reporting.ts` starts Sentry only when
      `EXPO_PUBLIC_SENTRY_DSN` is set, and sends only from release builds:
      crashes, with no user, IP, screenshots, sessions, console text or
      query strings. Checked on the A14, and against a stand-in Sentry
      server on the laptop for what a report holds. The privacy-policy
      line is in `store-compliance.md`, for when the policy is written
      (Phase 12). `expo-network` is installed for slice 9 in the same
      dev-client rebuild. See decision-log, 2026-11-09
- [x] Slice 9 — offline, "online-only but honest": a no-connection
      banner, requests that time out, retry buttons, and nothing typed
      ever lost. (Corrected 2026-10-02: this said a chat message that
      fails to send loses its text. It doesn't; the screen puts the text
      back. What it drops is the message being replied to.) No offline
      queue. Shares slice 8's dev-client rebuild. Also here:
      signing out leaves the device's push token registered, so a
      signed-out phone keeps getting the old account's pushes until
      someone else signs in on it (noticed in slice 3).
      **Done 2026-11-10**, app only, no migration. Every request gives
      up after 20 seconds (5 minutes for an upload), where before a send
      on a dead connection spun forever. A failed load shows "Couldn't
      load this" with Try again instead of loading placeholders that
      never stopped, on 15 screens; open screens reload when the
      connection comes back, so a chat fetches what it missed; network
      failures read "No connection. Check your internet and try again.";
      a "No connection" strip sits under the status bar while the phone
      is offline. A failed send keeps its reply target, and a failed
      photo or voice note gets Send again. Sign-out removes this phone's
      push token first, is refused while offline, and signs out of this
      phone only (it used to end every session). All checked on the A14.
      Phase 9's screens are slice 10's. See decision-log, 2026-11-10
- [x] Slice 10 — loading, empty and error states on Phase 9's screens,
      then `docs/phase/phase10.md`. Found in slice 7 and **fixed ahead
      of this slice** (2026-10-08): on the verify-email screen, "Resend
      email" did nothing after you left the screen and came back. Still
      open on that screen: **a mistyped address can't be corrected.**
      Once a link has been sent, the screen only ever shows "Check your
      inbox" for that address, with Resend and nothing else.
      **Done 2026-11-10**, app only. Blocked accounts, the moderation
      log, Reports, the admin and your own Delete account, and Verify to
      join all show "Couldn't load this" with Try again instead of
      spinners and placeholders that never stopped, and reload on
      reconnect. An offline admin is no longer told "App admins only".
      "Delete my account" stays disabled until the Rooms preview has
      loaded. "Use a different email" replaces a link sent to a mistyped
      address; the old link stops working. Checked on the A14. See
      decision-log, 2026-11-10, and `docs/phase/phase10.md`

- [x] Crash reporting (free tier — e.g. Sentry free tier) *(Slice 8,
      2026-11-09. Sentry, switched off until a key is set)*
- [x] Offline behavior: what happens with no connection, for feed and chat
      — at minimum, don't crash or silently drop user actions *(Slice 9,
      2026-11-10)*
- [x] Re-verify loading/empty/error states and list virtualization/image
      caching still hold after Phase 9's new screens — the audit itself
      moved to Bones Phase, done ahead of Trust & Safety; this is a
      re-check, not the first pass *(Slice 10, 2026-11-10. States fixed.
      Lists: plain scroll lists; the moderation log is capped at 100 and
      resolved reports at 50, open reports, suspensions and blocked
      accounts are uncapped, fine at beta size. Images: report evidence
      is deliberately not cached to disk)*
- [x] Security pass: re-verify RLS + Edge Function checks from Phase 1
      still hold after all the features built on top; rate-limit auth
      endpoints. *(Slices 2 to 7, 2026-10-02. Auth's own endpoint limits
      are project settings: Phase 11.)*
  - [x] **Column-level writes, done early (2026-09-16).** RLS filters rows,
        not columns, and `grants.sql` had granted every column of every
        table. Audited all 24 tables; reproduced and closed: joining a
        domain-verified Room without a matching email, self-approving into
        private sub-groups, moving messages into a chat you're muted in,
        rewriting who a friendship is between, never-expiring stories,
        double votes on single-choice polls, pre-reviewed reports with
        fabricated evidence, future-dated/self-pinned posts, messages and
        comments, room counter/creator rewrites; and `anon` write/TRUNCATE
        privileges everywhere. Also fixed Room notification mute, which
        silently did nothing. 38-check suite + domain-verification flow +
        30-check backend test, all against the live local stack. See
        decision-log, 2026-09-16 (two entries) and migrations
        `20260916140000`/`20260916150000`
  - [x] Still open from that audit: client-written timestamps on likes,
        reactions, hidden posts and push tokens (`blocks` closed
        2026-09-21: writes now go only through `block_user()`); direct inserts into
        `polls`/`poll_options`/`post_media`/`events` that skip
        `create_post`'s validation (`post_media` is now column-granted with
        no UPDATE, and its framing columns are CHECK-constrained — see
        `20260917100000` — but a direct INSERT is still possible); an `edited_at` trigger alongside any
        future edit feature. Not audited: business rules outside column
        writes (e.g. starting a DM with someone who blocked you). That
        case now belongs to Phase 9's block item. (`content_snapshot`
        closed 2026-09-22: a trigger captures it when a report is filed)
        (The timestamps closed 2026-10-02, slice 3. So did the DM case,
        which turned out wider than blocks: the row could be inserted by
        anyone, friend or not. The direct inserts closed the same day,
        slice 4. What's left of this item is the `edited_at` trigger,
        which is a condition on a future feature, not open work)
  - [x] Rate-limit auth endpoints; re-verify RLS + Edge Function checks
        after Phase 9's features. *(The app's own limits were slice 6,
        2026-10-02. Auth's endpoints are limited by the Supabase project's
        settings, sensible locally in `config.toml`; setting them on the
        hosted project is a Phase 11 item. The re-verification is slice 7)*
  - [x] `my_inbox` (a view) still carries INSERT/UPDATE/DELETE grants
        for `authenticated` from the old blanket grants. They're harmless,
        because the view can't be written to (`is_insertable_into = NO`),
        but they should be revoked so the grants say what's true.
        *Revoked 2026-10-02, slice 3*
  - [x] *(closed 2026-10-02, slice 5)* Between blocked people, `profiles` is still fully readable through
        the API, including bio and `last_active_at` (presence). The screens
        hide them, but only column-level rules on `profiles` would stop a
        blocked person fetching them directly. Found in Phase 9's block
        slice (decision-log, 2026-09-21)
  - [x] **The push webhooks' Edge Functions trust any caller. Must be
        fixed before the backend is hosted (Phase 11).**
        `notify-activity` and `notify-new-message` send whatever
        notification or message is in the request body, and the only
        gate is a valid JWT, which the app's public anon key is. So anyone
        could push made-up notifications to any user, and
        `notify-new-message` would send their own text to every member of
        a chat. The database webhooks need to send a secret the functions
        check (kept in Vault and the functions' secrets, never in a
        migration), or the functions should re-read the row by id instead
        of trusting the body. Confirmed locally with the anon key only
        (decision-log, 2026-09-22).
        **Done 2026-09-23** (`20260923100000_push_claimed_from_the_row.sql`):
        no secret to keep in step. Both functions ignore the body apart
        from the row's id, read the row themselves, and claim it
        (`pushed_at`) before sending, so a forged call can at most ask for
        a push that was already due, and only before the real call claims
        it. Double pushes are impossible too. The hourly story-cleanup job
        is called the same way and is left as it is: all a caller can
        trigger is deleting stories that have already expired. Verified
        with 10 direct checks using the anon key alone, plus the full send
        path. See decision-log, 2026-09-23

**Exit condition:** you'd hand this to a stranger without wincing.
*(Met 2026-11-10, as far as a local stack can show it; what it can't is
Phase 11's. Full write-up: `docs/phase/phase10.md`.)*

---

## Phase 11 — Production backend & real email ✅ done (2026-12-02)

Goal: the backend is real for anyone, not just reachable from this
machine. Everything through Phase 10 has been verified against
`supabase start` — a local Docker stack, local-only network, and a
fake Mailpit inbox instead of real email delivery. None of that is
usable by an actual other person yet, which the rest of this roadmap
(TestFlight/Internal testing in the next phase, a real beta group in
the one after that) quietly assumes has already changed by the time it
starts.

**The order it's being done in** (agreed 2026-11-10). Decided with
Thenuja: auth emails carry a 6-digit code, not a link; one hosted project
(production), in Mumbai (`ap-south-1`), because the testers are in Sri
Lanka and India; minimum password length stays 6; no signup captcha for
the private beta; Resend for email; R2 last. Each slice: plan agreed, a
control run, verified, docs, one commit. Every hosted step is written
down in `docs/hosting.md` as it's done.

- [x] Slice 1 — **a portable backend**, no accounts needed. **Done
      2026-11-10** (`20261110100000_jobs_find_their_functions_through_vault.sql`):
      the two push webhooks and the two cleanup jobs had the local stack's
      address (`http://edge_runtime:8081`) and demo key written into them,
      so on a hosted project they'd have called nothing. They now go
      through `call_edge_function()`, which reads the address and the
      (public) anon key from Vault, set once per project; `seed.sql` sets
      the local values. The domain-verification email can log in to a real
      provider over TLS (`SMTP_USER`, `SMTP_PASS`, `SMTP_SECURE`), and
      `verify-room-email` answers in plain text, which hosted Supabase
      serves as written. Two new checks in the security re-check refuse an
      address or key written into a trigger or a job (523 checks).
      `docs/hosting.md` is the runbook. See decision-log, 2026-11-10
- [x] Slice 2 — auth by code: signup confirmation and password reset
      with a 6-digit code typed into the app, the email templates in the
      repo. Local, tested with Mailpit. **Done 2026-11-10**, app and
      `config.toml`, no migration. The emails (`supabase/templates/`)
      carry a 6-digit code and no link; signup goes straight to a "Check
      your email" code screen (`app/confirm-email.tsx`), login offers
      "Enter your code" for an account never confirmed and "Forgot
      password?" (`app/forgot-password.tsx`: email, then code plus new
      password). Before, the confirmation email linked to `127.0.0.1`,
      and there was no way back from a forgotten password. Checked over
      the API (`phase11_slice2_live.js`, 14 checks; 537 in all) and on the
      A14. See decision-log, 2026-11-10
- [x] Slice 3 — the hosted project (needs Thenuja: the account, the
      project, `npx supabase login`): link, push the migrations, deploy
      the functions, Vault, Auth settings, an app admin. **Done
      2026-12-01** (the app admin, `thenu`). **Mostly done
      2026-11-11:** project `bihcnyzempsvwhklegkl` in **Singapore**
      (`ap-southeast-1`), linked; all 90 migrations pushed (after
      installing the Database Webhooks integration, which the two old
      push migrations need); Vault set; the nine functions deployed with
      `PUBLIC_FUNCTIONS_URL`. Checked read-only and over HTTPS. The Auth
      settings push was refused at first (the free plan allows custom
      email templates only with a custom SMTP provider) and went through
      in slice 4. **Left:** the app admin. See `docs/hosting.md` and
      decision-log, 2026-11-11
- [x] Slice 4 — real email through Resend (needs Thenuja: the account,
      DNS records at Namecheap). **Done 2026-11-11**, `config.toml` only:
      `chasien.com` verified in Resend (DKIM, two sending CNAMEs, DMARC;
      receiving off, so Namecheap's mail forwarding stays); Auth sends
      through Resend from `noreply@chasien.com` with the code templates
      and 6-digit codes; `request-room-verification` has the same SMTP
      settings. The diff caught production about to get the local limit
      of 2 emails an hour; it has 30. Thenuja signed up from the A14
      against the hosted project with a real address, and the code
      arrived and worked. Not yet sent for real: a domain-verification
      email (slice 5). See decision-log, 2026-11-11
- [x] Slice 3 follow-up — the four SECURITY INVOKER functions the
      advisor flagged get a pinned `search_path`. **Done 2026-11-26**
      (`20261126090000`), locally and on the hosted project (91
      migrations). The security re-check now checks every function, not
      only SECURITY DEFINER ones. `supabase db advisors --remote` went
      from 86 warnings to 82, with no `function_search_path_mutable`
      left. See decision-log, 2026-11-26
- [x] Slice 5 — the app on the hosted backend, Phase 2's auth checks
      against it, and the exit condition; then the keep-alive and backups.
      **Done 2026-12-01,** apart from the exit condition's sign-up with
      someone else's email, which Thenuja put off (the open item after
      slice 6)
      *(2026-11-26: the keep-alive is done:
      `.github/workflows/keep-alive.yml`, its two repository secrets set,
      and the first run green. hosting.md step 9.)*
      *(2026-12-01: the A14 runs the app against production
      (`.env.development.local`).*
      - *Phase 2's auth checks pass there: sign-up, log in and out, and
        reset on the phone; 16 token checks over the API.*
      - *A real domain-verification email joined a Room.*
      - *Two fixes from it: the verify screen goes into the Room when
        you return to the app, and the link's page is one transaction
        (`20261201120000`, on production).*
      - *Later that day:*
        - *both push paths reached the phone in about 2 s;*
        - *the four cron jobs show 1,003 runs and 0 failures;*
        - *the first `db dump` backup is in Thenuja's Google Drive
          (hosting.md step 9);*
        - *the test account was deleted in the app, taking its Room.*
      - *Left: the exit condition's sign-up with someone else's email.
        See decision-log, 2026-12-01.)*
- [x] Slice 6 — R2, decided once hosting works. **Done 2026-12-02,** in
      the four sub-slices below. See decision-log, 2026-12-02
      *(2026-11-24: stays before the APK. Testers who share clips would
      go past the free 1 GB of files and 5 GB of downloads during
      testing, because clips are uploaded uncompressed and downloaded
      again on every view. See decision-log, 2026-11-24, and the clip
      item at the top of the APK Beta Phase.)*
      *(2026-12-02: planned and agreed in four sub-slices. R2 has no
      idea who is in which Room. The 15 RLS policies on
      `storage.objects` that gate files today move into a `media` Edge
      Function, which checks access and hands out short-lived presigned
      R2 URLs. Journal, 2026-12-01 item 33.)*
  - [x] 6.1 — accounts and a test run:
        - Thenuja: a Cloudflare account, R2 switched on (check whether
          it asks for a card), a bucket, an access key;
        - a throwaway script proves presigned upload and view links on
          R2, and on Supabase Storage's S3 endpoint as the local
          stand-in, and whether a signed file size is enforced;
        - no app change.
        *(Done 2026-12-02.*
        - *Bucket `chasien-media`, with an account API token for
          Object Read & Write on that bucket only, kept in
          `supabase/.env.r2.local`.*
        - *The same 12 checks pass on both: presigned PUT, GET, range,
          HEAD and DELETE, an edited link refused, an expired link
          refused.*
        - ***A signed `content-length` is enforced on both** (a bigger
          file gets `403`), so uploads are locked to an exact size and
          type with no confirm step. See decision-log, 2026-12-02.)*
  - [x] 6.2 — the gate, server only:
        - a `media_files` table;
        - one access-check function standing in for the 15 policies;
        - the upload quota, `unused_media()` and account deletion read
          `media_files`;
        - the `media` Edge Function (sign upload, sign read, delete);
        - `supabase/functions/_shared/storage.ts`;
        - tests, rule by rule.
        *(Done 2026-12-02, additive and local only. The app is
        untouched, and production too.*
        - *`20261202120000`: `media_files`, `media_access()`,
          `authorize_media_upload()`.*
        - *The `media` Edge Function, and `_shared/storage.ts`.*
        - *The quota, `unused_media()` and account-deletion rewrites
          moved to 6.3: while the app still uploads to Supabase Storage,
          they must keep reading `storage.objects`.*
        - *`phase11_slice6_suite.js` (65) and
          `phase11_slice6_live.js` (23); `run.js --live` 645 of 645.*
        - *See decision-log, 2026-12-02.)*
  - [x] 6.3 — the app switch:
        - **also (moved from 6.2):** the upload quota, `unused_media()`
          and the account-deletion file list read `media_files`, and the
          old storage.objects quota policy goes;
        - `uploadBase64` / `uploadLocalFile` / `signBucketUrls` and
          `cachedImageSource()` in `lib/mediaUtils.ts`, and the two
          deletes;
        - the four Edge Functions that touch files use the shared
          module;
        - client uploads into Supabase Storage are closed;
        - the full re-check, and the A14 on the local stack.
        *(Done 2026-12-02, local only.*
        - *`20261202130000`: `unused_media()` and
          `account_storage_paths()` read `media_files`, and all 16
          `storage.objects` policies are dropped, `within_upload_quota()`
          too.*
        - *The four functions use `_shared/storage.ts`. `moderate` now
          returns a full presigned URL.*
        - *The app's seam is switched. `fetchWithTimeout` is exported
          and gives presigned PUTs the upload timeout.*
        - *`run.js --live`: 655 of 655.*
        - *On the A14, as `mara`, every kind went through the gate:
          post photo and clip, Room picture and banner, story photo,
          chat voice note, profile banner. Nothing reached the old
          buckets.*
        - *See decision-log, 2026-12-02.)*
  - [x] 6.4 — production:
        - R2 secrets, the bucket's CORS (for the web app), `db push`,
          the function deploys, each with Thenuja's OK;
        - every kind of media on the A14, and a non-member refused;
        - the docs.
        *(Done 2026-12-02.*
        - *Five `STORAGE_S3_*` secrets (through a temporary file,
          deleted), `20261202120000` and `20261202130000` pushed (94
          migrations), and `media` plus the four file functions
          deployed.*
        - *On the A14 as `thenuja`, in a Room "Test", every kind went to
          R2: posts (a photo, clips), a story, a chat photo and voice
          note, a profile picture and banner, a Room banner.
          `media_files` and the bucket agree: 10 and 10.*
        - *`thenu`, in the browser, joined and saw it.*
        - *Notifications for `thenu` reached push, which answered "no
          registered devices" (web only), as it should.*
        - ***CORS not set.** The phone app doesn't need it, and web
          reads use `<img>`/`<video>`. A web upload to R2 would need
          it.*
        - *"Test" stays, invite-only (Thenuja's choice). The app has no
          "delete Room", and `thenuja` is kept.*
        - *Found and fixed in the same test: a tall video in a post drew
          as a narrow column (`PostMediaCarousel.tsx`).)*
- [x] The exit condition's last check, put off by Thenuja on 2026-12-01:
      sign up with the email address of someone else, ideally a
      university address. Then confirm the code arrived (inbox or spam?),
      log in, and delete the account in the app. Every code email so far
      went to Thenuja's own Gmail. Other providers judge a sender
      differently, and university mail is who Chasien is for.
      *(2026-12-01: `iit.ac.lk` mail runs on Google Workspace (its MX
      records are Google's), so IIT addresses go through the same
      filtering as the Gmail that already works. Students' addresses are
      on `iit.ac.lk` itself, not a subdomain, so a Room requiring
      `iit.ac.lk` admits them. An Outlook or Yahoo address is the
      untested case.)* *(Later on 2026-12-01: Thenuja signed up with
      their own IIT address. The code landed in the inbox, not spam, and
      was typed in 18 s after signing up. That account, `thenuja`, is
      kept. Still open: someone else's address, ideally Outlook or
      Yahoo.)*
      ***Done 2026-12-02.***
      - *A friend of Thenuja's signed up with their university
        address, on `students.nsbm.ac.lk`. Its mail servers are
        Microsoft's (`…mail.protection.outlook.com`), the untested
        case.*
      - *The code reached the friend's inbox. On production the account
        was created at 16:33:44 and its code entered at 16:34:12, and
        they logged in.*
      - *So sign-up email works through Google (Gmail, IIT) and
        Microsoft (NSBM).*
      - *A first attempt a minute earlier used `student.nsb.ac.lk`, a
        typo with no mail servers at all, and never confirmed. See
        decision-log, 2026-12-02.*
      - *Both accounts (the friend's and the typo one; no content, no files) were
        deleted afterwards on Thenuja's word, with one
        `delete from auth.users` (it cascades the profile and the push
        token), not in the app. Production: 2 accounts again.*

The checklist below is the original list; each slice says which of its
items it closes.

- [x] Create a hosted Supabase project (supabase.com, free tier —
      still $0, this isn't the money-spending phase) *(2026-11-11,
      `bihcnyzempsvwhklegkl`, Singapore)*
- [x] Run every migration (and `grants.sql`, `seed.sql` if wanted for a
      staging project) against the hosted project, exactly as they ran
      locally — a hosted Postgres/Auth instance isn't guaranteed to
      behave identically to `supabase start` just because it passed
      locally. **Never run `seed.sql` on the project real users reach.**
      Every seeded account's password is `password123`, and the anon key
      that reaches those accounts ships inside the app *(2026-11-11: all
      90, no seed)*
- [x] Deploy every Edge Function in `supabase/functions/` (nine since
      Phase 10 slice 6 added `cleanup-unused-media`) and set their secrets on the hosted
      project. Confirm the Database Webhooks (chat and activity push) and
      the `pg_cron` story-cleanup job exist there too, and recreate any
      that were configured outside the migrations. Then add your own
      account to `app_admins` there, or reports reach nobody
      *(2026-11-11: all nine deployed, the push triggers and the jobs
      confirmed, the secrets set; the app admin is left)*
      *(2026-12-01: `thenu` is the app admin.)*
  - [x] Set `PUBLIC_FUNCTIONS_URL` for `request-room-verification`. It
        defaults to `http://127.0.0.1:54321/functions/v1`, so without it
        every domain-verification email links to the reader's own phone.
        Then open a real emailed link from a mail app with no key
        attached: `verify-room-email` is public through `config.toml`
        (2026-10-02), and the hosted gateway has to agree. Check the page
        it returns renders as a page, not as HTML source
- [x] Point Auth's site URL and redirect URLs at something real.
      Confirmation and password-reset links default to `localhost`,
      which on a stranger's phone goes nowhere. Use a deep link back into
      the app, or a small web page *(2026-11-10, slice 2: neither email
      has a link any more, so there's nothing for them to point at. The
      one Auth email still sent as a link is an email-address change,
      which the app has no screen for)*
- [x] Wire up a real SMTP provider for Auth emails via
      `supabase/config.toml`'s `[auth.email.smtp]` block (already sketched
      in a comment there since Phase 2, unused until now). Supabase's
      built-in sender is rate-limited too hard for real signups.
      *(2026-09-21: this used to suggest SendGrid's free tier, which may
      no longer exist. Resend and Brevo both had free tiers at the time of
      writing. Check current limits before choosing.)*
      *(2026-10-08: checked. Resend's free plan is 3,000 emails a month
      and 100 a day; Brevo's is 300 a day. Resend sends to other people
      only from a domain it has verified (confirm when setting up), and
      `chasien.com` is already owned (Namecheap), so that part is DNS
      records, not a purchase. Recommended: Resend. Not yet chosen.)*
      *(2026-11-10: Resend chosen.)* *(2026-11-11, slice 4: set up, in
      `[remotes.production]` rather than `[auth.email.smtp]`, so the local
      stack keeps Mailpit. A real signup's code arrived.)*
  - [x] The same provider for `request-room-verification` (added
        2026-10-08). It sends its own email, outside Auth's settings,
        and reads only `SMTP_HOST` and `SMTP_PORT`: no username or
        password, and TLS switched off. That suits Mailpit and no real
        provider. Both kinds of email draw on one daily allowance.
        *(2026-11-10, slice 1: it can log in now, over TLS on port 465,
        which hosted Edge Functions allow where 587 isn't. Configuring
        it is slice 4.)* *(2026-11-11: its six `SMTP_*` secrets are set
        on the hosted project. A real domain-verification email hasn't
        been sent yet: a slice 5 check.)* *(2026-12-01: sent through
        Resend to a real Gmail address, and its link joined the Room.)*
  - [x] `chasien.app` is in two places and isn't ours (added
        2026-10-08). `request-room-verification` sends from
        `noreply@chasien.app`; it has to be an address at `chasien.com`.
        `create-community.tsx` previews a Room's address as
        `chasien.app/<slug>`; change it, or drop the preview until Room
        links exist. **Done 2026-11-09:** the email comes from
        `noreply@chasien.com` (`SMTP_FROM` overrides it), and the preview
        reads `chasien.com/c/<slug>`. See decision-log, 2026-11-09
- [x] Password-reset flow: a "Forgot password?" link, the email, and a
      screen that the reset link deep-links into. *(2026-11-10, slice 2,
      with a code instead of a deep link)* *Moved here from Phase
      12 on 2026-09-21.* It was cut from Phase 2 because it needs a
      deep-link screen (decision-log 2026-08-13), not because it depends
      on Apple. Real users without it who forget their password are
      locked out for good
- [x] Carry Phase 10's limits over to the hosted project (added
      2026-10-02):
      - **Auth rate limits** live in the project's settings, not in a
        migration. Start from the local values in `config.toml`: 30
        sign-ins or sign-ups per 5 minutes per IP, 30 token
        verifications, 150 refreshes. The emails-per-hour limit depends
        on the SMTP provider chosen below. *(2026-11-11: they aren't
        dashboard-only after all: `config push` carries them. Production
        already had 30/30/150; its emails-per-hour is 30, set in
        `[remotes.production]`, where the local file's 2 would have gone
        up otherwise.)*
      - **A signup captcha** (hCaptcha or Turnstile, both free): decide
        whether the beta needs one. It adds a step to signup. *(Decided
        2026-11-10: not for the private beta.)*
      - **The cleanup jobs' URLs.** `cleanup-unused-media-daily` and the
        story cleanup call `http://edge_runtime:8081/...` with the local
        key. Both need the hosted project's function URL and a real
        credential. The two plain-SQL jobs (old notifications, old
        counters) need nothing. *(2026-11-10, slice 1: they, and the two
        push webhooks, read the URL and key from Vault now; setting them
        on the hosted project is step 3 of `docs/hosting.md`.)*
      - **The file-size limits** are rows in `storage.buckets`, set by
        migrations, and come across with them. Check them once in the
        dashboard: 25 MB for posts and stories. *(2026-11-11: checked
        read-only after the push.)*
- [x] Plan for the free tier's realities:
      - A free project **pauses after about a week without activity**,
        and the app stops working until it's unpaused.
      - Backups on the free tier are limited. Take your own periodic
        `supabase db dump` once real data exists.

      Check the current terms, since these limits change
      *(2026-12-01, slice 5:*
      - *Pausing is handled by the keep-alive (2026-11-26), whatever the
        exact number of days.*
      - *Backups: hosting.md step 9 has the commands; the first one is
        in Thenuja's Google Drive.*
      - *"Periodic" is a habit, not a job, since a dump holds people's
        emails and shouldn't sit in a GitHub runner. Suggested: monthly,
        and before every migration pushed to production.*
      - *The terms weren't re-read today.)*
- [x] A real `mobile/.env` (not `.env.local`) pointing at the hosted
      project's URL + anon key, kept out of git the same way
      `.env.local` is *(2026-12-01: `mobile/.env.development.local`,
      gitignored, for dev sessions (hosting.md step 8). Builds get the
      values as EAS environment variables in the APK Beta Phase.)*
- [x] Re-run Phase 2's full auth verification (signup → confirm → login
      → refresh → logout → tampered-token rejection) against the
      *hosted* project specifically, not assumed from the local result
      *(2026-12-01: on the A14 and over the API, 16 of 16. See
      decision-log, 2026-12-01.)*
- [x] Cloudflare R2 bucket provisioned for real, if Phase 5 hadn't
      already needed one *(2026-12-02, slice 6: `chasien-media`.)*

**Exit condition:** someone not on your network — a real phone, a real
email address you don't control, no `127.0.0.1` or LAN IP anywhere —
can sign up, receive an actual confirmation email, and log in.

---

## Business & legal track — alongside Phases 11 and 12, no code (added 2026-11-26)

Goal: Chasien can legally sell subscriptions and run its marketing
campaign.
- It runs at the same time as the technical phases. It's accounts,
  documents and waiting, not code.
- **Each part has a gate:** the step it must be finished before.
- See decision-log, 2026-11-26 ("A business & legal track").
- **Not legal advice.** Have a local lawyer review the terms and the
  privacy policy once, before the campaign.

**Part A — before paying for the Play Console ($25, Phase 12).** These
are hard to undo after paying.
- [ ] **A personal or an organisation developer account.**
  - **Personal:** quick to set up. It needs the 12-tester, 14-day closed
    test (for accounts created after 2023-11-13), and Google shows your
    own name and address.
  - **Organisation:** reportedly exempt from that test. It needs a
    registered business (part D) and a D-U-N-S number. That number is
    free, but it can take up to 30 days, so start early.
  - **Not confirmed:** whether a personal account can become an
    organisation account later. So decide before paying.
- [ ] **The payments profile's country.**
  - Sri Lanka supports developer and merchant registration, with USD as
    the default currency (Play Console Help, checked 2026-11-26).
  - The country can't be changed later.
- [ ] **A bank account** in that same country, for Google's payouts.
- [ ] **Whose address Google shows** on the listing of an app that sells
      things: your home, or a business address.
- [ ] **Know about withholding tax:** Google deducts up to 10% on
      purchases in Sri Lanka that are charged to a phone bill (Play
      Console Help, checked 2026-11-26).

**Part B — documents, before the closed test (Phase 12).** Phase 12
hosts them at `chasien.com` and re-checks them. This part writes them.
- [ ] **Terms of service.** They don't exist yet. They need to cover:
  - subscriptions and renewal (cancelled through Play);
  - the 14-day handover, freezing and deletion of Rooms (decision-log
    2026-11-25 and 2026-11-26);
  - who owns what people post, and the licence to show it;
  - copyright takedowns;
  - bans;
  - the minimum age (part C).
- [ ] **Privacy policy.**
  - **What's collected:** emails, profiles, photos, clips, voice notes,
    messages, push tokens and purchase history.
  - **Every service that handles it:** Supabase (Singapore), Cloudflare
    R2, Resend, Sentry, Expo and FCM push, Google Play, RevenueCat.
  - **How long things are kept:** stories for 24 hours, frozen Rooms,
    and what happens on account deletion.
- [ ] **Community guidelines** (`app/guidelines.tsx`):
  - clips, edits and fan art are fine;
  - full episodes and links to pirate sites are not;
  - sponsored posts must be labelled, if they're ever allowed.
- [ ] **A copyright page** with a contact email for takedown requests.
  - The process: remove the content quickly, tell the uploader, and ban
    people who keep doing it.
  - Consider adding a "copyright" report reason. The current list is in
    `20260921120100_reports.sql`.
- [ ] **Signup's checkbox** (`app/signup.tsx`) accepts the terms as well
      as the guidelines.

**Part C — age and data laws, before the closed test.**
- [ ] **The minimum age.**
  - Signup asks for "16 or older".
  - India's DPDP Act treats anyone under 18 as a child, who needs a
    parent's verifiable consent.
  - Choose: 18 and older (the simplest), or a parental-consent flow.
  - Then make signup, the guidelines, the terms and Phase 12's content
    rating all say the same thing.
- [ ] **Check the rules** in Sri Lanka's PDPA (2022) and India's DPDP for
      an app this size, such as a contact for privacy requests.

**Part D — business and money, before the first subscription money.**
- [ ] **A sole proprietor or a company.** A company is needed for an
      organisation account (part A).
- [ ] **A tax number,** and an accountant once income starts.
- [ ] **Optional:** register "Chasien" as a trademark before the
      campaign makes the name known.

**Part E — before the marketing campaign (Phase 13).**
- [ ] **Written permission** before using a university's name or logo
      in ads, or making a Room look official.

**Exit condition:** the gates.
- Part A, before Phase 12's $25.
- Parts B and C, before the closed test.
- Part D, before the first payout.
- Part E, before the campaign.

---

## APK Beta Phase — a private Android build for a few testers (inserted 2026-09-21, narrowed 2026-10-08)

Goal: a real Android app on a few testers' phones, **at $0**. It comes
before Phase 12 because it's free, it gets the app onto real phones
without waiting on any review, and its testers carry straight into
Google Play's closed test. It depends on Phase 11: a build for other
people has to point at the hosted backend. See decision-log, 2026-09-21
and 2026-10-08.

**Private only** (since 2026-10-08). The APK is sent by hand to testers
you know. The public download link this phase used to end with is
dropped: wherever Google's developer verification is enforced, a public
sideloaded app needs the same $25 account Play does, so the public step
is Play itself (Phase 12). Keep the group to 20 phones or fewer, which
is what Google's free limited-distribution account allows, and aim for
at least 12 people, which is what Play's closed test needs. The dev
client installed on the A14 today can't be shared: it contains no app
code and loads everything from Metro on this laptop.

- [x] **Clips: compress them before upload, and cache them when played**
      (added 2026-11-24, decision-log 2026-11-24). Do this before the
      first APK goes out, and after R2 (Phase 11 slice 6), because R2
      changes the URLs the cache sees. Photos are already shrunk before
      upload (`compressImageForUpload()`, `lib/mediaUtils.ts`) and cached
      on the phone by file path (`cachedImageSource()`). Clips get
      neither:
      - **Caching.** Every view of a clip, and every repeat of a looping
        clip, downloads the whole file again (about 12 MB for Phase 10's
        test clip). This has been open since decision-log 2026-09-17.
        - The players that show stored clips:
          - `components/PostMediaCarousel.tsx` (the feed)
          - `app/c/[communityId]/clips.tsx` (the Clips viewer)
          - `app/c/[communityId]/story.tsx`
        - The composer players play local files and need nothing.
        - Candidates: expo-video's `useCaching`, or a loop through
          `playToEnd` and a seek, with caching.
        - Check how the cache is keyed first. A signed URL changes every
          time it's signed, so a cache keyed by the URL would never be
          used again. That's the same problem `cachedImageSource()`
          solves for photos.
        - Read the expo-video docs for this SDK first (`mobile/AGENTS.md`).
      - **Compression.** Clips are uploaded exactly as recorded, up to
        25 MB (`lib/media.ts`, the note at line 103: "no
        video-compression module in this app").
        - A compression library is a new native dependency. Flag it and
          plan it before adding it (CLAUDE.md). Check that it works with
          this Expo SDK, the New Architecture and a dev-client rebuild.
        - Agree the target first, for example 720p and a bitrate.
        - Compress in the shared upload path, so posts and stories both
          get it.
        - The 25 MB bucket limit stays as the backstop, because a
          modified app can skip compression.
      - **Check:**
        - Measure a 60-second phone clip before and after compression.
        - Watch a clip several times in the feed and in the Clips
          viewer. Confirm in the network log or the storage usage that
          it downloads only once.
      - **If the APK has to go out before R2 is done:** Supabase Pro
        ($25 a month, 100 GB of files) covers testing. Check its
        download allowance at sign-up.
      - **Autoplay in the feed, built with the cache** (added 2026-12-02,
        Thenuja's request from testing slice 6.3; option A, decided the
        same day):
        - A feed clip plays by itself while its post is the one on
          screen, looping, **muted by default**.
        - A **mute button at the bottom right** toggles one shared
          sound setting for every feed video until the app closes.
          Pressing it doesn't open the clips viewer.
        - **A tap elsewhere on the video still opens the clips viewer.**
        - Everything pauses when the screen loses focus or the app goes
          to the background.
        - **Files:** `components/Icon.tsx` (speaker icons, none yet), a
          small `lib/feed-sound.ts`, the Room feed
          (`app/c/[communityId]/index.tsx`) and a profile's posts
          (`app/u/[userId]/index.tsx`), which track the post on screen,
          and `CarouselVideoSlide` in
          `components/PostMediaCarousel.tsx`.
        - **Why with the cache, not before:** without it, every clip
          scrolled past downloads again, and a looping clip downloads
          again on each loop. That costs the testers' mobile data and
          battery, even though R2's downloads cost the project nothing.
          Option B, autoplay now and playing once until the cache, was
          set aside.
      - *(2026-12-02: **the cache and autoplay are built**, locally.*
        - *A video's read URL is the same all day (48 h), because
          expo-video's cache keys on the full URL. `useCaching` is on in
          the feed, the clips viewer and stories, with a 512 MB cache.*
        - *Autoplay in the Room feed (clips and videos in posts), muted,
          with the mute button. On a clip, a tap in the middle pauses
          (▶ while paused) and elsewhere opens the clips viewer.*
        - *Measured on the A14: one download of an 11.8 MB clip, then
          none through loops, scrolling, the clips viewer, backgrounding
          and an app restart.*
        - ***Left:** the `media` function on production, and
          **compression**, which needs a new native library, so a new
          dev client, and its own plan. Write files with the MP4 index
          at the start ("faststart"). See decision-log, 2026-12-02.)*
      - *(2026-12-03: **compression is built and works in the release
        build.** react-native-compressor, 720p at about 2 Mbit/s, the MP4
        index at the front; if shrinking fails, the original goes up
        when it's 25 MB or less. Two post videos from the standalone APK
        reached production at 1.47 MB and 0.96 MB. Decision-log,
        2026-12-02 and 2026-12-03.)*

- [x] `mobile/eas.json` with an `apk` profile (`buildType: "apk"`) for
      sideloading, and a `production` profile (AAB) for Play later, since
      Play wants an AAB, not an APK. Set the `EXPO_PUBLIC_*` values as
      EAS environment variables pointing at the hosted project. The build
      won't see `.env.local`: it's gitignored, and it points at
      `localhost` anyway. Pin `"node": "24.x"` in each build profile, the
      same as CI. EAS runs `npm ci`, which refuses a lock file missing
      entries a current npm expects. That's what broke CI from 2026-09-07
      to 2026-09-22 (decision-log, 2026-09-22)
      *(2026-12-03: done. `apk` uses EAS environment `preview`,
      `production` uses `production`, both holding the two
      `EXPO_PUBLIC_SUPABASE_*` values. Node is pinned to 24.23.0: EAS
      refuses `24.x`. A root `.easignore` works around an eas-cli bug on
      Windows that ignores `mobile/.gitignore`; it must change when any
      `.gitignore` does. The first APK built in 25 minutes on the free
      tier. Decision-log, 2026-12-03.)*
- [ ] Crash reports from testers' phones (added 2026-11-09, from Phase
      10 slice 8, which built it switched off):
      - A Sentry account (free plan) and a project. Set its DSN as
        `EXPO_PUBLIC_SENTRY_DSN` in the EAS build profiles; nothing else
        in the app changes.
      - Turn on "Prevent Storing of IP Addresses" in the project's
        settings, for native crash reports.
      - Readable stack traces: Sentry's config plugin
        (`@sentry/react-native/expo` in `app.json`), a `metro.config.js`
        from `getSentryExpoConfig`, and `SENTRY_AUTH_TOKEN` as an EAS
        secret so source maps upload. Left out until now on purpose:
        without a token, a release build's upload step has nothing to
        log in with. Without source maps, reports arrive minified.
      - Check one real crash from the APK reaches the project.
- [ ] Pick one release signing key and keep it forever. Today
      `android/app/build.gradle` signs release builds with the **debug
      keystore**. Every future version has to be signed with the key
      that signs the first public APK. Otherwise people must uninstall
      (and lose their session) to update.
      - Choose between the existing `chasien-upload-keystore.jks`
        (gitignored, which is correct) and an EAS-managed key.
      - Back the key up somewhere off this laptop.
      - Decide now how it relates to Play App Signing in Phase 12. If
        Play signs with a different key, sideloaded users can't update
        in place to the Play version
        *(2026-10-08: with a few known testers and no public APK, a
        reinstall from Play means a message to a handful of people. The
        choice still has to be made; it can't cost much now.)*
        *(2026-12-03: EAS holds the Phase 6 upload key, alias
        `chasien-upload`, as the project's default, and signs the APK
        with it. Still to do: confirm it's the key to keep, back it up
        off the laptop, and the Play App Signing question.)*
- [x] Version numbering: bump `version`, and increment `versionCode` on
      every release (EAS can auto-increment). Android refuses an
      "update" with a versionCode that isn't higher
      *(2026-12-03: `versionCode` now comes from EAS on every build
      (`appVersionSource: remote`, `autoIncrement`); the first APK is 3.
      `version` stays 1.0.0 until a release means something to testers;
      bump it by hand in `app.json`.)*
- [x] **From testing the first APK** (added and done 2026-12-07):
      - The camera: a shot opens on the review screen with "Add more";
        a Photo | Video switch on the Post tab's camera; New Story gets
        "Take photo" and "Record video" (it could only take photos).
      - A person's profile photo wherever they appear (one migration,
        20261207100000, for search and DMs; until it's on production,
        those two show the letter there).
      - Explore: "Joined" instead of an "Open" that tried to join again.
      - Grey icons instead of colour emoji in previews.
      - A warning before removing a photo or video from a draft.
      - Decision-log, 2026-12-07 (two entries).
- [ ] Smoke-test the release build against the hosted backend on the A14,
      not the dev client. Release builds differ: there's no Metro, the
      code is minified, and env values are baked in. Walk signup with a
      real email, Rooms, posting with media, chat, stories and push
- [ ] Push notifications in the release build. FCM and EAS credentials
      are already set up (Phase 6), so this checks them against the hosted
      project's webhooks
  - [ ] A notification icon and named channels (noticed 2026-10-01/02).
        Pushes show Expo's default icon, because `app.json` sets none for
        `expo-notifications`, and land in FCM's fallback channel
        ("Miscellaneous" in Android's settings), because the app creates
        no channel and the payload names none. Decide the channels before
        the first build a tester installs: a channel's importance can't
        be changed once it exists on someone's phone
- [ ] Tell testers how to install: the "Install unknown apps" permission
      and the Play Protect warning they'll see. A message is enough. The
      download page this item used to be is dropped (2026-10-08)
- [ ] Updates during the private test: send the new APK. EAS Update
      over-the-air for JavaScript-only fixes is optional (free up to
      1,000 monthly users, checked 2026-10-08). The in-app "new version
      available" prompt is dropped: Play updates apps itself
- [ ] Google's developer verification for sideloaded apps (checked
      2026-10-08). Enforced since 2026-09-30 in Brazil, Indonesia,
      Singapore and Thailand, with more countries from 2027. A free
      limited-distribution account covers up to 20 authorised devices;
      past that it's $25, and a Play Console account counts. If any
      tester is in an enforced country, register the free account and
      authorise their phone before sending the APK

**Moved to Phase 12 on 2026-10-08,** because they were for the public
link: hosting the privacy policy and guidelines, and the web
account-deletion page.

**Exit condition:** a tester not on your network installs the APK you
sent them on a phone you don't own, signs up with a real email, and
uses Rooms, posts, chat and push against the hosted backend.

---

## Phase 12 — Google Play: closed test, then submission

Goal: on Google Play. **Google Play only for now** ($25 one-time, and
the APK Beta Phase's testers carry over). **Apple is set aside**
(2026-10-08): its items are kept at the end of this phase, unscheduled.
See decision-log, 2026-10-08.

- [ ] Host the privacy policy, the community guidelines and the web
      account-deletion page at `chasien.com` (GitHub Pages is free and
      takes a custom domain). The app collects emails, photos, voice
      notes and push tokens. The deletion page is the guidelines'
      "Deleting your account" section (`app/guidelines.tsx`, kept as
      data so it can be reused). Play asks for the policy's URL when
      the app is set up, ahead of the closed test (confirm in the
      Console). *Moved here from the APK Beta Phase on 2026-10-08*
- [ ] Re-check the privacy policy and terms against Play's requirements.
      They're written in the Business & legal track, part B
- [ ] Google's "Data safety" form — filled to match actual behavior,
      not boilerplate. It also needs the web account-deletion URL above
- [ ] Content rating: Google's IARC questionnaire.
      A social app with user content and chat rates higher than a plain
      app. Keep it consistent with the minimum age chosen in the Business
      & legal track, part C. Signup asks for "16 or older" today
- [ ] App icon, screenshots, store listing copy. Use
      `info.chasien@gmail.com` as the listing's contact email, the same
      address the app publishes (`constants/contact.ts`)
- [ ] Google Play Console ($25 one-time). Only once the Business & legal
      track's part A is done: the account type and the payments country
      can't easily be changed afterwards
- [ ] **Google Play closed test.** New personal developer accounts have
      had to run a closed test before getting production access: at
      least 12 testers opted in for 14 days in a row, as of the time of
      writing. Check the current numbers. Recruit the APK beta testers
      for it. It's the longest-lead item in this phase, so start it
      first
      *(Checked 2026-12-02, Play Console Help 14151465 and 9845334):*
      - *It applies to personal accounts created after 2023-11-13. The
        page covers only personal accounts and doesn't say organisation
        accounts are exempt.*
      - *At least **12 testers opted in continuously for the 14 days
        before you apply**. A tester who leaves early doesn't count, and
        rejoining starts their 14 days again. So recruit **15–20**.*
      - *Testers need a Google account and join through the opt-in
        link. The link appears only once the closed-test release is
        "Published", which can take hours. Add them by an email list or
        a Google Group, and give a feedback email for the opt-in page.*
      - *Then "Apply for production". Three sections: the test itself
        (how recruiting went, engagement, feedback and how it was
        collected), the app (audience, value, first-year installs), and
        readiness (what changed because of the test).*
      - *Review is "usually seven days or less". Too few testers or low
        engagement means "continued testing".*
      - *Google's tips: testers like the real audience, clear
        instructions, a record of feedback, and app updates during the
        test.*
- [ ] **Subscriptions: only subscribers can create Rooms** (added
      2026-11-25, decision-log 2026-11-25).
      - **When:** build it during the closed test's 14 days, which are
        mostly waiting. It has to be in the production build, because
        the marketing campaign follows the launch.
      - **Billing works only in builds installed from Play** (the
        internal or closed testing track), never in the sideloaded APK.
  - [ ] **Play Console:**
        - a merchant (payments) account; check it's available in the
          country you're registered in;
        - three plans, with no free trial: Plus (5 Rooms) $2.99, Pro
          (20) $6.99, Ultimate (no limit) $14.99 a month. Set the prices
          in USD and let Google convert them for each country, then set
          Sri Lanka and India by hand. Those amounts aren't chosen yet;
        - license testers, for test purchases.
  - [ ] **Billing service: RevenueCat** (chosen 2026-11-26).
        - **Google Play still takes the payment.** Prices, including Sri
          Lanka's and India's, are set in the Play Console. RevenueCat
          reads them, tracks who has which plan, and never touches the
          money.
        - Free while revenue is at or under $2,500 a month, then 1%.
          Check its pricing page at sign-up.
        - Link purchases to the Supabase user ID, never the email.
        - Its webhook writes our `subscriptions` table, and the database
          rules read only that table.
  - [ ] **Migration:**
        - a `subscriptions` table (the plan, active until when, where it
          came from), one row per person. That person can read it;
          only the Edge Function writes it;
        - a helper that answers only about `auth.uid()`;
        - replace the policy "any authenticated user can create a room
          they own" (`20260813051235`), so creating a Room needs an
          active plan and fewer Rooms owned than the plan allows;
        - the 5-a-day rate limit stays;
        - add to `security_invariants.js`, plus a check that a
          non-subscriber's insert is refused.
  - [ ] **Edge Function:** the billing webhook updates the table on a
        purchase, renewal, plan change, cancellation or expiry.
  - [ ] **Owning a Room needs a plan with space** (decision-log
        2026-11-25, later entry). A Room gets a handover deadline when
        its owner cancels, their plan ends, or they downgrade below the
        number of Rooms they own. (On a downgrade, the owner picks which
        Rooms to keep.)
        - **The database:** a Room status (active, needs an owner,
          frozen), a deadline, and an offers table. All are written only
          through `room-membership`.
        - **Offers:** the owner offers the Room to a member, who accepts
          (needs a plan with space) or refuses. Or the owner sends a call
          to the whole Room. The first member to accept with a plan gets
          it, and the old owner becomes an admin. Log each handover in
          `moderation_actions`.
        - **Close the three free doors:**
          - the `role` action's ownership transfer in `room-membership`;
          - the `promote_next_owner_on_owner_departure` trigger;
          - the handover in `delete_account_data`.
          Each one needs the new owner to have a plan, or starts the
          handover window.
        - **A daily job:**
          - reminders before the deadline;
          - freezing at the deadline (14 days after the plan ends);
          - **deleting 30 days after freezing** (decision-log
            2026-11-26).
        - **Before deleting:** warn every member at least 7 days ahead
          and again on the last day. The app has no export.
        - **When deleting:** delete the files too. Use the same order
          account deletion uses: list the files, delete the rows, then
          remove the files. Check what `cleanup-unused-media` catches.
        - **Frozen Rooms refuse every write:** posts, comments,
          messages, stories, reactions and events. Freezing is checked on
          the server, not just hidden in the app.
        - **The app:**
          - for the owner: "choose who to offer it to";
          - for the member: an accept or refuse screen;
          - a banner on the Room, "needs a new owner by … — Take
            over", plus a push to members.
        - **Testing Rooms** (created before billing) get the window when
          the Play release ships. No exceptions.
        - **Settled:**
          - a Room that expires is frozen: members can read it, nobody
            can post, and it's hidden from Discover;
          - anyone who takes it over with a plan revives it;
          - the window is 14 days;
          - a frozen Room is deleted 30 days after it freezes.
  - [ ] **App:**
        - `lib/subscriptions.ts`;
        - a paywall screen showing the price, the renewal terms and how
          to cancel (Play requires all three);
        - `create-community.tsx` shows the paywall to people without a
          plan, or at their limit;
        - "Manage subscription" (opens Play) and "Restore purchases" in
          settings.
  - [ ] **Policies:**
        - the subscription terms go in the terms of service;
        - purchase history goes in the privacy policy and the Data
          safety form;
        - the rules for subscriptions go in `store-compliance.md`.
  - [ ] **Check on the Play testing track, with license testers:**
        - buy each plan;
        - hit each limit;
        - upgrade and downgrade;
        - cancel;
        - let one plan lapse and walk the whole handover: an offer that's
          refused, an offer that's accepted, a call to the whole Room,
          and a Room that nobody takes and freezes;
        - try each of the three old doors without a plan, and confirm
          each is refused.
- [ ] Production build as an AAB (the `production` profile from the APK
      Beta Phase), signed with the key that phase settled on, and
      meeting Play's target API level (Expo SDK upgrades handle this; confirm it at
      submission time)

**Exit condition:** the closed test is passed and the app is submitted
to Google Play for production, with subscriptions working. "Working"
means tested with license testers on Play's testing track (added
2026-11-25).

**Set aside, not scheduled: Apple** (2026-10-08). Nothing below is
needed for Google Play. iOS has never run on a real device, so expect
unknown work when this is picked up.

- [ ] Apple Developer Program ($99/yr), the first recurring cost. You
      need it even to install a test build on a real iPhone. EAS builds
      iOS in the cloud, so no Mac is needed
- [ ] Apple review demo account: App Review needs working login details,
      plus a Room with real-looking content to look at. Make it a
      dedicated account, not a seed one
- [ ] OAuth, **optional**. Sign in with Apple is only required if another
      third-party login (Google, Facebook) is offered. With email and
      password alone, you don't need any OAuth to submit. *(Password
      reset used to be bundled here. It moved to Phase 11 on 2026-09-21,
      since it never depended on Apple.)* If Google login is added, Sign
      in with Apple has to come with it; update the login/signup screens
      to match
- [ ] TestFlight with a small real beta group
- [ ] Apple's "App Privacy" label, filled to match actual behavior, and
      Apple's age rating. *Split from the Google items above on
      2026-10-08*

*(This phase's exit condition was "submitted to both stores" until
2026-10-08.)*

---

## Phase 13 — Beta & post-launch

- [ ] **Before the marketing campaign** (added 2026-11-25, decision-log
      2026-11-25):
      - **Raise the sign-up email limits.** It's 30 an hour today
        (`[remotes.production.auth.rate_limit]` in
        `supabase/config.toml`). Resend's free plan stops at 100 a day,
        so pay for Resend's next plan for the campaign month; check its
        price.
      - **Have Supabase Pro ($25 a month) in place before** the free
        limits are hit, not after.
      - **A moderation plan:** who answers reports, and how fast, for
        the number of new people expected.
      - **The Business & legal track's part E:** written permission
        before using a university's name or logo.
- [ ] Recruit a small real beta group (a couple of actual Rooms, not just
      test accounts)
- [ ] Watch free-tier usage against the ceilings in `architecture.md`
      (DB size, realtime connections, R2 storage) — know before you hit
      them, not after. That includes the inactivity pause from Phase 11,
      which hits hardest during a quiet week of a small beta
- [ ] Act on reports within the time the store listing and guidelines
      promise. Phase 9 builds the tools; this is doing it for real
- [ ] Feedback loop back into this roadmap
