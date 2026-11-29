# Chasien
 
A mix of Telegram and Instagram, built around **Rooms**.
 
Each Room has:
 
- **A feed** with posts, clips, polls and events
- **Stories** that expire after 24 hours
- **A group chat**, made up of a General channel plus sub-groups
There is **no algorithm**. Everything is shown newest first.
 
---
 
## Repository structure
 
```
Chasien/
├── mobile/          # Phone app (Expo / React Native, TypeScript, ~27,000 lines)
├── supabase/        # Backend (Postgres, Auth, Storage, Realtime, 9 Edge Functions, 90 migrations)
├── app_reference/   # Throwaway web mockup (for visual reference only)
└── docs/            # Detailed project journal
```
 
| Folder | Purpose |
|---|---|
| `mobile/` | The phone app. Expo / React Native, TypeScript, about 27,000 lines. |
| `supabase/` | The backend. Postgres, Auth, Storage, Realtime, 9 Edge Functions and 90 migrations. |
| `app_reference/` | A throwaway web mockup. Use it to see how a screen should look. |
| `docs/` | A very detailed project journal. |
 
> ⚠️ **Never copy code from `app_reference/`.** It is only a visual guide.
 
---
 
## Edge Functions
 
An **Edge Function** is a small TypeScript program that runs on Supabase's servers.
 
Chasien uses one **only when the database can't do the job itself**. That happens in two cases:
 
1. **The job needs a service outside Postgres.** For example: deleting files from Storage, banning or deleting a login account, sending an email, or sending a push notification.
2. **The job writes to a table the app isn't allowed to touch.** The function checks the rules first, then writes with full rights.
### Started by the app
 
| Function | What it does |
|---|---|
| `room-membership` | Everything about who is in a Room: join, approve requests, invite, change roles, leave, remove someone. Does the same for sub-group chats. |
| `request-room-verification` | Sends the "verify your email" message for Rooms that require an address at a certain domain (e.g. a school's). |
| `moderate` | **App admins only** (admin screens). Suspends an account and opens the photos attached to a report so they can be reviewed. |
| `delete-account` | Real account deletion. Hands over or deletes the person's Rooms, and deletes their content, their login and their files. |
 
### Started by an email link
 
| Function | What it does |
|---|---|
| `verify-room-email` | The link inside the verification email. |
 
> `verify-room-email` is the **only public function** (no login needed), because it is opened from a mail app. The secret token in the link proves who you are.
 
### Started by the database
 
| Function | Trigger | What it does |
|---|---|---|
| `notify-new-message` | A chat message is saved | Sends a push notification for the new message. |
| `notify-activity` | A notification row is saved | Sends pushes for likes, replies, mentions, join requests, new posts and so on. |
 
### Started by a timer
 
| Function | Schedule | What it does |
|---|---|---|
| `cleanup-expired-stories` | Hourly | Deletes the photo and video files of stories older than 24 hours. |
| `cleanup-unused-media` | _TODO: add schedule_ | Deletes files nothing points to any more: abandoned uploads, replaced profile pictures, media from deleted posts. |
 
---
 
## Migrations
 
A **migration** is one step of change to the database, written as a SQL file.
 
- Files run in **date order**. The number at the start of each file name is a timestamp.
- Running all 90 migrations on an empty database **rebuilds it exactly**.
- This is how the hosted project in **Singapore** was created: it replayed all 90.
### Why there are so many
 
A migration that has already run is **never edited**. Both the local database and the hosted one have recorded it as done, so they won't run it again.
 
That means every change, however small, becomes a **new file**:
 
- a new column
- a bug fix
- a tightened rule
> 💡 Think of migrations as **git commits for the database**.
 