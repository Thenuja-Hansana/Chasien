# Session 1: The big picture

*2026-11-30. No code today.*

By the end of this session you should be able to draw Chasien from memory
and say where any piece of it lives. Everything later builds on this
page, so take it slowly.

---

## 1. What Chasien is

Chasien is a phone app where people join **Rooms**. A Room is a
self-contained social space, something like a club. Each Room has three
parts:

| Part | What it is | Feels like |
|---|---|---|
| **Feed** | Posts from members, newest first. A post can be photos, a **clip** (one video), a **poll** or an **event**. Members like and comment. | Instagram's feed, but one per Room |
| **Stories** | Photos and videos that disappear after 24 hours | Instagram stories |
| **Chat** | One **General** chat that every member is in, plus **sub-groups** that members join separately | A WhatsApp Community or a Telegram group |

Outside of Rooms, each person also has:
- a profile;
- friends, and private one-to-one chats with them (**DMs**);
- notifications;
- Discover and Search, to find Rooms to join.

**There's no algorithm.** Every list in the app is newest first. That's a
product decision, and it keeps the code simple too: a feed is "the
newest 20 posts", never a ranking.

---

## 2. The words you'll see in the code

| Word | Meaning | Watch out |
|---|---|---|
| **Room** | The space itself. Table `rooms`. | Older code and URLs say **community**: `/c/[communityId]`, `CommunitySettings`, `create-community.tsx`. It's the same thing. |
| **slug** | A Room's short, readable name, like `grit-club`. Lowercase letters, numbers and `-`, 3 to 50 characters. | The `communityId` in a Room's URL is its **slug**, not its id. (`/u/[userId]` *is* the person's real id.) |
| **membership** | One row in `room_memberships`: this person, this Room, their role, their join state. | The most important table in the project. Session 4 explains why. |
| **role** | Rank inside a Room: `owner` > `admin` > `mod` > `member`. | `admin` was added later, in September 2026. |
| **join state** | `pending` (asked to join, waiting), `approved` (in), `invited` (invited, hasn't accepted yet). | **Only `approved` counts as being in the Room.** |
| **visibility** | How you get in. `public`: anyone can join. `request`: you ask and a mod approves. `invite`: hidden unless you're invited. `domain_verified`: you prove you have an email address at a certain domain, like a school's. | |
| **post, clip, poll, event** | All are rows in `posts`, with extra rows in `post_media`, `polls` or `events`. | A clip is just a post whose only media is one video. |
| **story** | A row in `stories` that expires after 24 hours. | |
| **conversation** | Any chat. Table `conversations`; its `kind` says which sort: a Room channel or a DM. | |
| **General** | A Room's default chat channel (`is_default = true`). Everyone in the Room is in it automatically. | |
| **sub-group** | An extra chat channel in a Room, with its own members. | |
| **DM** | A one-to-one conversation between two people. | |
| **app admin** | Someone who moderates the whole app (table `app_admins`). | Not the same as a Room's `admin`. |
| **block** | Hides two people from each other, both ways. | |
| **report** | Flags content or a person for the app admins to look at. | |

---

## 3. The one rule

**Every Room is sealed off from every other Room.** What you can see is
decided by your **membership and role in the Room the content belongs
to.**

```
      Room A                          Room B
 ┌──────────────────┐           ┌──────────────────┐
 │ posts   stories  │           │ posts   stories  │
 │ chat    members  │           │ chat    members  │
 │                  │    ✗      │                  │
 │  Mara (member) ──┼──────────▶│                  │
 └──────────────────┘           └──────────────────┘

  Mara sees everything inside A, and nothing inside B.
  (Discover may still list B's name, so she can ask to join.)
```

**If this rule breaks anywhere, it's a data leak:** private content shown
to strangers. Every other bug in the project is smaller than this one,
and a lot of the backend exists only to protect it.

**The rule is enforced by the database, not by the app.** The app hides
buttons and screens too, but that's only for display. The key that lets
the app talk to the backend ships inside the app, so anyone can pull it
out and send requests by hand, skipping the app entirely. The database
has to refuse those on its own.

Keep this in mind. It explains why most of the backend is shaped the way
it is.

---

## 4. The system map

**Chasien has no server of its own.** The phone talks to **Supabase**, a
hosted service built around one Postgres database.

```
  PHONE  (mobile/)                         SUPABASE  (supabase/)

 ┌─────────────────────┐
 │ screens     app/    │
 │    │                │
 │    ▼ calls          │  ① read/write a table  ┐
 │ data layer  lib/  ──┼─────────────────────────┤   ┌───────────┐    ┌─────────────────┐
 │                     │  ② call a db function  ├──▶│ PostgREST ├───▶│    POSTGRES     │
 │                     ├─────────────────────────┘   └───────────┘    │                 │
 │                     │  ③ call an Edge Function    ┌───────────┐    │ tables          │
 │                     ├────────────────────────────▶│ Edge      ├───▶│ rules (RLS)     │
 │                     │                             │ Functions │    │ functions       │
 │                     │  ④ upload / view a file     └───────────┘    │ triggers        │
 │                     ├────────────────────────────▶ Storage         │ scheduled jobs  │
 │                     │  ⑤ sign up / log in                          └──┬──────────┬───┘
 │                     ├────────────────────────────▶ Auth                │          │
 │                     │  ⑥ live changes                                 │          │
 │                     │◀──────────────────────────── Realtime ◀─────────┘          │
 └──────────▲──────────┘                                                            │
            │  ⑦ push notification                                                  │ trigger
            └─────────────────────── Expo Push ◀──── Edge Function notify-* ◀───────┘
```

### What each box does

- **Auth.** Accounts and passwords. When you log in it gives the phone a
  signed **access token**, and every request after that carries it.
  Inside the database, your user id is read from that token as
  `auth.uid()`. Because Supabase signed the token, the phone can't
  pretend to be someone else.
- **PostgREST.** Turns the app's requests into SQL. It runs every query
  **as you**, so the database rules apply to you.
- **Postgres.** The database. It holds all the data, plus:
  - the **rules** (RLS policies) deciding who can see or change which
    rows;
  - **functions** that do several steps at once;
  - **triggers** that react when a row changes;
  - **scheduled jobs** that clean up.

  Most of Chasien's important logic lives here.
- **Edge Functions.** Nine small TypeScript programs (run by Deno) on
  Supabase's servers, for jobs the database can't do alone: sending an
  email, deleting files, joining a Room. **They run with full rights**,
  so each one has to check permissions itself.
- **Storage.** Photos and videos. The buckets are private: to show a
  file, the app asks for a link that only works for a short time.
- **Realtime.** Sends database changes to the phone while a screen is
  open. That's how a new chat message appears without a refresh.
- **Expo Push.** Delivers notifications to the phone, even when the app
  is closed.

### The seven ways the app talks to the backend

| # | How | What the code looks like | Used for |
|---|---|---|---|
| ① | Read or write a table | `supabase.from('posts').select(...)` | Most reads, and simple writes like liking a post |
| ② | Call a database function | `supabase.rpc('create_post', {...})` | Writes that must happen all at once, or follow rules the app can't be trusted with |
| ③ | Call an Edge Function | `supabase.functions.invoke('room-membership', ...)` | Joining or leaving a Room, deleting an account, sending a verification email |
| ④ | Storage | `supabase.storage.from(bucket)...` | Uploading files, getting a short-lived link to show one |
| ⑤ | Auth | `supabase.auth.signInWithPassword(...)` | Sign up, log in, email codes, sign out |
| ⑥ | Realtime | `.channel(...).on('postgres_changes', ...)` | New chat messages and notifications arriving live |
| ⑦ | Push | *(the database starts it, not the app)* | A notification on the lock screen |

**One rule in the app's code: screens never talk to Supabase
themselves.** Every request goes through a function in `mobile/src/lib/`.
No file in `app/`, `components/` or `hooks/` imports the Supabase
client. So when something goes wrong with data, `lib/` is where you
start looking.

### Things that happen without the app

The database also acts on its own:
- **Triggers.** When a comment is saved, a trigger writes a notification
  row. Another trigger sees that row and calls the `notify-activity`
  Edge Function, which sends the push (⑦ above).
- **Scheduled jobs** (`pg_cron`):
  - every hour, delete the files of expired stories;
  - every day at 04:00 UTC, delete files nothing uses any more;
  - every hour, clear old rate-limit counters;
  - every day at 03:30 UTC, clear old notifications.
- **The keep-alive.** A GitHub Actions job pings the hosted project once
  a day, at 03:17 UTC. A free project is paused after 7 days without
  activity.

---

## 5. Why it's built this way: zero budget

Chasien is built by one person with no money to spend, so every layer
runs on a **free tier**. The free tier's limits shape a lot of the code:

| Limit (free tier) | What you'll see in the code because of it |
|---|---|
| Database: 500 MB | Every text field has a maximum length. Every table people write to has a rate limit. Old notifications are deleted. |
| Files: 1 GB | Photos are shrunk on the phone before upload. Stories' files are deleted after 24 hours. Files nothing uses are cleaned up daily. |
| Downloads: 5 GB a month | The reason media is planned to move to Cloudflare R2, which doesn't charge for downloads. |
| About 200 live connections | Nothing yet. It's plenty for testers, but it needs attention before real growth. |
| Paused after 7 idle days | The keep-alive job. |

**The first bill:** Supabase Pro, $25 a month. It lifts all of these
limits. `docs/architecture.md` has the details, under "Where free tiers
actually break".

---

## 6. The repo tour

```
Chasien/
├── mobile/                 THE APP (this is what ships)
│   ├── src/app/            screens: the file's path is the screen's URL
│   ├── src/lib/            every request to the backend, one file per topic
│   ├── src/components/     pieces shared by screens (PostCard, BottomSheet…)
│   ├── src/hooks/          small reusable React helpers
│   ├── src/constants/      theme (colours, fonts, spacing), text limits
│   ├── app.json            app name, icon, permissions, plugins
│   └── package.json        libraries used, and the npm scripts
│
├── supabase/               THE BACKEND
│   ├── migrations/         91 SQL files: run in date order, they build the whole database
│   ├── functions/          the 9 Edge Functions
│   ├── tests/              the security re-check (537 checks)
│   ├── templates/          the sign-up and password-reset emails
│   ├── seed.sql            test accounts and data for your local database
│   └── config.toml         settings for the local Supabase
│
├── docs/                   the project's docs: roadmap, architecture, decisions, phases
├── notes/                  your journal, your notes, and this notebook
├── app_reference/          an old web mock-up: look at it, never copy from it
└── .github/workflows/      CI checks on every push, and the keep-alive
```

**How big it is:** about 40,500 lines in 238 files.

| Area | Lines |
|---|---|
| Screens (`app/`) | 15,236 |
| Database (`migrations/`) | 8,091 |
| Shared pieces (`components/`) | 7,729 |
| Data layer (`lib/`) | 4,041 |
| Backend checks and settings | 2,857 |
| Edge Functions | 1,778 |
| Everything else | 784 |

Most of the screen and component lines are layout and styling. The risky
code is smaller than it looks: the database, the Edge Functions and
`lib/`.

### Every screen, and its file

All under `mobile/src/app/`.

**Signing in**

| Screen | File |
|---|---|
| Log in | `login.tsx` |
| Sign up | `signup.tsx` |
| Enter the 6-digit email code | `confirm-email.tsx` |
| Reset password | `forgot-password.tsx` |

**The main tabs**

| Screen | File |
|---|---|
| Home: the Rooms you've joined | `index.tsx` |
| Discover Rooms | `discover.tsx` |
| Search | `search.tsx` |
| Chats: DMs and Room chats in one list | `chats/index.tsx` |
| One conversation | `chats/[chatId].tsx` |
| Notifications | `notifications.tsx` |

**Inside a Room** (in `c/[communityId]/`)

| Screen | File |
|---|---|
| The Room's feed | `index.tsx` |
| One post, with comments | `post/[postId].tsx` |
| Full-screen clips | `clips.tsx` |
| Watch stories | `story.tsx` |
| New post, clip, poll or event | `create-post.tsx` |
| New story | `create-story.tsx` |
| The Room's chat: General and sub-groups | `chat/index.tsx` |
| New sub-group | `chat/create.tsx` |
| Room settings | `settings.tsx` |
| Moderation log | `moderation.tsx` |
| Prove your email for a `domain_verified` Room | `verify-email.tsx` |

**A person** (in `u/[userId]/`)

| Screen | File |
|---|---|
| Profile | `index.tsx` |
| Edit profile | `edit.tsx` |
| Settings | `settings.tsx` |
| Friends | `friends.tsx` |
| All their Rooms | `rooms.tsx` |
| Blocked accounts | `blocked.tsx` |
| Accessibility | `accessibility.tsx` |
| Delete my account | `delete-account.tsx` |

**Everything else**

| Screen | File |
|---|---|
| Create a Room | `create-community.tsx` |
| Community guidelines | `guidelines.tsx` |
| Reports (app admins only) | `admin/reports.tsx` |
| Delete the account of someone who asked by email (app admins only; Google Play requires a way to ask without the app) | `admin/delete-account.tsx` |
| The root: fonts, sign-in redirects, error screens | `_layout.tsx` |

---

## 7. How it was built, in order

The code was built in phases, and you can see their layers in it.
Knowing the order helps: later phases changed things the earlier ones
made.

| Phase | What it added |
|---|---|
| 0. Foundation | The empty app and the local Supabase, CI |
| 1. Data model | The tables and the first database rules |
| 2. Auth | Real accounts, a session that's stored encrypted on the phone |
| 3. App shell | Every screen, empty, with navigation and the theme |
| 4. Rooms | Discover, join, and own a Room |
| 5. Posts | The feed: posts, media, likes, comments, polls |
| 6. Chat | One inbox for Room chats and DMs, live messages, sub-groups |
| 7. Stories | 24-hour stories that really are deleted |
| 8. Notifications | The activity list and push notifications |
| Bones | UI polish and speed on a real phone |
| 9. Trust & safety | Block, report, moderation, account deletion (the app stores require these) |
| 10. Hardening | The security re-check, limits, error screens, working offline |
| **11. Production** (now) | The backend on a hosted Supabase project, real email from `chasien.com` |
| Next | A private Android build for testers, then Google Play |

The checklist for every phase is in `docs/roadmap.md`.

---

## Check yourself

Answer these in the chat, in your own words. Try without looking first,
then check this page.

1. Name the three parts of a Room, and say which Supabase box (from the
   map in section 4) makes new chat messages appear without a refresh.
2. A Room's URL is `/c/grit-club`. What is `grit-club`, and which table
   column holds it?
3. Someone asked to join a `request` Room. What's their join state, and
   can they see the Room's posts yet?
4. Why isn't it enough for the app to hide a private Room's posts on the
   screen? Who could get around that, and how?
5. The feed shows the wrong posts. Which folder do you open first, and
   why that one?
6. Stories' photos disappear after 24 hours. What deletes the files,
   and what starts it?

---

## Homework (optional)

1. Read `docs/architecture.md`, lines 1 to 45: the product summary and
   the table of layers.
2. If the local stack is running, open the app and visit every screen in
   section 6. For each one, open its file and read only the first
   comment and the `export default function` line.

---

## Next session

**Session 2, Your workbench:**
- what each tool is (Docker, the Supabase CLI, Expo, the dev client,
  `adb`);
- what `npx supabase start` actually starts;
- how a change travels from your laptop to production.

---

## My notes

*(Yours. Write what clicked, what didn't, and what you want to ask.)*

