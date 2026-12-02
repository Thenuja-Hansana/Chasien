# Backend checks

Scripts that exercise the local Supabase stack as real accounts, against
`supabase start` with the seed data loaded (`docs/running-locally.md`).
They use the seed accounts (password `password123`) and the local stack's
well-known demo keys, so they only ever work against a local stack.

```bash
# from the repo root
node supabase/tests/run.js           # every SQL suite; leaves nothing behind
node supabase/tests/run.js --live    # those, then the scripts that use the real API, then cleans up
```

That is the full security re-check: 662 checks, a few minutes with
`--live`. **Run it after any change to a
migration, a policy, a grant or an Edge Function.** It prints one line per
suite, the failures in full, and the row counts before and after, which
must match. It is not in CI: it needs the Docker stack.

Started in Phase 10 (2026-10-02). The checks written for earlier phases
were run once and never kept.

## The three that aren't about one change

- **`security_invariants.js`** — the rules the schema is meant to keep,
  read back from the database's own catalogs: every table has RLS, no
  function is an endpoint unless listed, no client can set a server-set
  column, every text column has a limit, every writable table has a rate
  limit, nothing new starts open. It looks at no data. A migration that
  breaks a rule fails here without anyone remembering to test for it. Its
  allow-lists (which functions the app calls, which columns are secret)
  are at the top of the file: **a new function the app calls is added
  there in the same change.**
- **`security_isolation_suite.js`** — one throwaway Room with one of
  everything, read table by table as a member, an outsider, a pending
  requester, a removed member, a member the author has blocked, and a
  signed-out caller.
- **`security_edge_live.js`** — every Edge Function action called by an
  outsider, a plain member and a mod, and that nothing changed.

## The ones written with each slice

| Script | What it proves | Leaves behind |
|---|---|---|
| `phase10_slice2_suite.js` | Prints SQL. 52 checks that every function the app calls still works, the membership helpers answer only about the caller, and non-members read nothing. Runs as each account the way PostgREST would, in one transaction. | Nothing: it rolls back, and no push is sent. |
| `phase10_slice2_live.js` | 22 checks over the real API for what a transaction can't cover: signup, the `room-membership` and `delete-account` Edge Functions, a file uploaded and read through the `media` function (since Phase 11 slice 6), and account deletion removing that file from storage and from `media_files`. | A Room `zz-live2` and one Mailpit email. Delete both afterwards. |
| `phase10_slice3_suite.js` | Prints SQL. 50 checks: a DM can only be opened through `start_dm()`, sub-groups only through the service role, timestamps on likes, reactions, hidden posts and push tokens come from the server, unused grants are gone, and every direct write the app makes still works. | Nothing: it rolls back. |
| `phase10_slice3_live.js` | 21 checks over the real API: the direct DM and sub-group writes are refused, friends can DM, sub-groups work through the Edge Function. | A Room `zz-live3`, one DM between tobi and kwame, and two friend notifications. Delete them afterwards. |
| `phase10_slice4_suite.js` | Prints SQL. 42 checks: the two post functions still make every kind of post, the server applies the 10-media and 4-option limits and checks media paths, nothing can be attached or changed around the functions, and who may post is who could before (member, moderators-only Room, pending, removed, outsider, signed out). | Nothing: it rolls back. |
| `phase10_slice5_suite.js` | Prints SQL. 26 checks: the `profiles` table gives out names but not bio, banner or last active (not to select, filter or sort by), `get_profile()` returns them and blanks them between blocked people in both directions, and everything that shows a name still reads it. | Nothing: it rolls back. |
| `phase10_slice6_suite.js` | Prints SQL. 58 checks: every text limit (the limit accepted, one more refused), every rate limit (the last allowed, the next refused, someone else and the service role unaffected), the daily message cap (the 50-file upload allowance moved to `phase11_slice6_suite.js` with Phase 11 slice 6), the counters closed to clients, and which notifications and stored files the cleanup jobs take. | Nothing: it rolls back. |
| `security_invariants.js` | Prints SQL. 23 rules read from the catalogs (above). | Nothing: it only reads. |
| `security_isolation_suite.js` | Prints SQL. 156 checks: the isolation matrix (above). | Nothing: it rolls back. |
| `security_edge_live.js` | 54 checks over the real API: no key, the anon key with no session, and 34 actions by someone who may not. | A Room `zz-edge`. |
| `phase11_slice2_live.js` | 14 checks over the real Auth API: the confirmation and reset emails carry a 6-digit code and no link, logging in unconfirmed is refused, a wrong code is refused and a right one signs in, no code works twice, a reset request answers the same for an unknown address, and after a reset only the new password works. | Nothing: it deletes its account; run.js clears the emails. |
| `phase10_slice6_live.js` | 16 checks over the real API: the verification email's limit and that it leaves the earlier link working, a 26 MB video refused, 50 real uploads and the 51st refused (`429`) in any kind, the allowance back after deleting, all through the `media` function since Phase 11 slice 6, the 11th comment in a minute as the app sees it. | A Room `zz-live6`, one Mailpit email, rate-limit counters. Clean up afterwards. |
| `phase11_slice6_suite.js` | Prints SQL. 65 checks on the file gate (20261202120000). `media_access()` against each of the 15 old `storage.objects` policies: who may read, upload and delete, for each kind, as a member, mod, admin, owner, pending member, outsider, chat participant and banned participant. Then `authorize_media_upload()`: path shape, type against name, the size limit per kind (and an empty file), a duplicate, a well-formed upload the rules refuse, 50 uploads a day. And that neither function nor `media_files` is open to the app. | Nothing: it rolls back. |
| `phase11_slice6_live.js` | 40 checks on the `media` Edge Function over the real API, against the local stand-in for R2. An upload URL is locked to its size and type, and storage refuses a bigger file or another type. No URL for an outsider, or into someone else's folder. The limits are refused before signing. A read URL returns the bytes, and none is given to an outsider. Only the uploader deletes, and the file is then gone (`404`). No key and no session are both refused. Since 6.3 also: the daily cleanup removes an unused file and the story cleanup an expired story's file, each with its row, and an app admin's evidence URL for a reported post opens the photo. And a video's read URL is the same all day (APK Beta Phase, the clip cache): identical across requests and members, signed as of 00:00 UTC for 48 hours, working with range requests, while a photo's stays an hour. | A Room `zz-live11-6`, which `run.js` deletes along with any `media_files` rows under it. Its files are deleted by the script itself. |
| `phase11_slice5_suite.js` | Prints SQL. 18 checks on `confirm_room_email_verification()`, which the verification link's page calls (20261201120000): only the service role can call it; each outcome (invalid, mismatch, expired, joined, already); joining writes an approved membership and a seat in General; an existing moderator keeps the role; a failed membership write fails the call and leaves the request unverified, so the same link works afterwards. | Nothing: it rolls back. |

`sqlsuite.js` is the shared builder for the SQL suites: `as('tobi')` to
become an account, `check`, `refused` (with the reason it must be refused
for), `allowed`, and `invariant` (a query that returns what breaks a
rule).

Any one of them by itself:

```bash
# from the repo root
node supabase/tests/phase10_slice2_suite.js | docker exec -i supabase_db_chasien psql -U postgres -d postgres -X -q -t -A
node supabase/tests/phase10_slice2_live.js
node supabase/tests/phase10_slice3_suite.js | docker exec -i supabase_db_chasien psql -U postgres -d postgres -X -q -t -A
node supabase/tests/phase10_slice3_live.js
node supabase/tests/phase10_slice4_suite.js | docker exec -i supabase_db_chasien psql -U postgres -d postgres -X -q -t -A
node supabase/tests/phase10_slice5_suite.js | docker exec -i supabase_db_chasien psql -U postgres -d postgres -X -q -t -A
node supabase/tests/phase10_slice6_suite.js | docker exec -i supabase_db_chasien psql -U postgres -d postgres -X -q -t -A
node supabase/tests/phase10_slice6_live.js
```

**The live scripts are rate-limited like anyone else** (since slice 6).
They sign in as seed accounts and create Rooms, and a person can create 5
Rooms a day, so a third or fourth run in one day is refused with "You're
doing that too often." unless the counters are cleared first (the last
line of the cleanup below). The SQL suites aren't affected: their counts
roll back with their transaction.

A SQL suite's transaction has one `now()`, so everything in it falls in
the same minute, hour and day. That is what lets a suite reach "the 31st
message this minute" without waiting.

Cleaning up after a live script run by itself (`run.js --live` does this
for you), as the database owner:

```sql
delete from rooms where slug like 'zz-live%';
delete from conversations where kind = 'dm' and dm_user_a = '22222222-2222-2222-2222-222222222222' and dm_user_b = '44444444-4444-4444-4444-444444444444';
delete from notifications where type in ('friend_request', 'friend_accept') and created_at > now() - interval '1 hour';
delete from rate_limit_counters;
```

Emails land in Mailpit (http://127.0.0.1:54324); delete them there. A
test file left in storage with nothing pointing at it is removed by the
daily `cleanup-unused-media` job once it is a day old.

A check prints `PASS` or `FAIL`. A refusal prints the reason it was
refused, because a refusal for the wrong reason is a failure that looks
like a pass.
