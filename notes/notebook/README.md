# Study notebook

Onboarding to Chasien, one session at a time, as if you'd just joined as
an intern and a senior engineer were walking you through it. The goal is
for you to know every part of this project well enough to find a bug in
it on your own.

Started 2026-11-30.

## How a session works

1. **Each session has its own page here.** It's the written version of
   what we go through together, so you can reread it later.
2. **You take notes.** Every page ends with a **My notes** section that's
   yours. Write in your own words: what clicked, what didn't, what you'd
   ask next. Nobody else writes there.
3. **Every session ends with questions.** Answer them in the chat. I
   mark the answers, and anything you missed gets explained again before
   we move on.
4. **We don't move on until you can answer.** Going fast is how the code
   got ahead of you in the first place.

## The sessions

### Part 1: Orientation
- [x] **1. [The big picture](01-the-big-picture.md):** what Chasien is,
  the words, the one rule, the system map, the repo tour.
- [ ] **2. Your workbench:** the tools, running everything locally, and
  how a change travels from your laptop to production.

### Part 2: The backend
- [ ] **3. The tables:** what's stored where, and how the tables connect.
- [ ] **4. The locks:** grants, RLS policies, function grants,
  `security definer`.
- [ ] **5. One tap through every layer:** following a single request
  from the screen to the database and back.
- [ ] **6. Writes:** database functions (RPCs) and Edge Functions.
- [ ] **7. Signing in:** Auth from start to finish.

### Part 3: Features, end to end
Each one followed through screen → `lib/` → database.
- [ ] **8. The app's skeleton:** Expo Router, `_layout.tsx`, `AuthGate`,
  theme, offline handling, error screens.
- [ ] **9. Rooms:** create, discover, join, visibility, roles, settings.
- [ ] **10. The feed:** posts, clips, polls, events, comments, likes.
- [ ] **11. Chat:** General, sub-groups, DMs, Realtime.
- [ ] **12. Stories and media:** uploads, private files, signed links.
- [ ] **13. Notifications and push.**
- [ ] **14. Trust & safety:** block, report, moderation, account
  deletion.

### Part 4: Keeping it safe and alive
- [ ] **15. Limits:** text limits, rate limits, cleanup jobs.
- [ ] **16. The safety net:** the security re-check and CI.
- [ ] **17. Production:** the hosted project, Vault, the keep-alive.

### Part 5: Every line
- [ ] **[Every file](every-file.md):** all 238 code and config files
  (about 40,500 lines), in order of risk. We read them together and you
  tick each one off.

## Already in the repo, for later

- `docs/phase/phase00.md` … `phase11.md`: one detailed write-up per
  phase, including what was tested. Good extra reading once a session
  has covered that area.
- `notes/my-notes.md`: your own overview of the codebase.
- `notes/journal.md`: the day-by-day log of what we did.
