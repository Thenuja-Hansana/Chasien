// Phase 11 slice 6.2: the gate files go through on R2 (20261202120000).
//
// media_access() has to say what the 15 storage.objects policies said,
// rule for rule, because once files are on R2 it is the only thing that
// does. Each rule is checked here for who it must let through and who it
// must not: a member, a moderator, a Room admin, the owner, a pending
// member, someone outside, a chat participant, a banned one. Then
// authorize_media_upload(): path shape, type, size per kind, the 50-a-day
// limit, a duplicate. Then that neither, nor media_files, is open to the
// app. Run it before the migration to see the failures.
//
//   node supabase/tests/phase11_slice6_suite.js | docker exec -i supabase_db_chasien psql -U postgres -d postgres -X -q -t -A
const { U, createSuite } = require('./sqlsuite');
const { sql, as, asService, asOwner, section, check, refused, allowed, remember, g, begin, rollback, print } = createSuite();

const A = g('room_a'); // invite-only; members can't post (only mods and up)
const B = g('room_b'); // public
const C = g('chat'); //   Room A's General channel
const HEX = '0123456789abcdef0123456789abcdef'; // a randomId()
const HEX2 = 'fedcba9876543210fedcba9876543210';

/** A path under a Room or conversation: <folder>/<uploader>/<file>. */
const at = (folder, who, ext = 'jpg', file = HEX) => `(${folder}::text || '/${U[who]}/${file}.${ext}')`;
/** A profile picture path: <user>/<file>. */
const own = (who, ext = 'jpg', file = HEX) => `'${U[who]}/${file}.${ext}'`;
const may = (who, kind, action, path) => `exists (select 1 from media_access('${U[who]}', '${kind}', '${action}', array[${path}]))`;
const yes = (label, who, kind, action, path) => check(label, may(who, kind, action, path));
const no = (label, who, kind, action, path) => check(label, `not ${may(who, kind, action, path)}`);
const authorize = (who, kind, path, type, size) => `perform authorize_media_upload('${U[who]}', '${kind}', ${path}, '${type}', ${size})`;
const MB = 1024 * 1024;

begin();

// Room A: eve owns it, rui is an admin, kwame a mod, tobi a member, nadia
// pending; members can't post. Room B: public, eve owns it.
as('eve');
sql(`insert into rooms (slug, name, visibility, created_by, category) values ('zz-slice11-6a', 'Zz Slice 11 6 A', 'invite', '${U.eve}', 'Learning');`);
sql(`insert into rooms (slug, name, visibility, created_by, category) values ('zz-slice11-6b', 'Zz Slice 11 6 B', 'public', '${U.eve}', 'Learning');`);
remember('room_a', `select id from rooms where slug = 'zz-slice11-6a'`);
remember('room_b', `select id from rooms where slug = 'zz-slice11-6b'`);
asService();
sql(`insert into room_memberships (room_id, user_id, role, join_state) values
  (${A}, '${U.rui}', 'admin', 'approved'), (${A}, '${U.kwame}', 'mod', 'approved'),
  (${A}, '${U.tobi}', 'member', 'approved'), (${A}, '${U.nadia}', 'member', 'pending');`);
asOwner();
sql(`update rooms set members_can_post = false where id = ${A};`);
remember('chat', `select id from conversations where room_id = ${A} and is_default`);
// In the chat: kwame banned, mara pending (as in a sub-group that takes requests).
sql(`update conversation_participants set banned = true where conversation_id = ${C} and user_id = '${U.kwame}';`);
sql(`insert into conversation_participants (conversation_id, user_id, join_state) values (${C}, '${U.mara}', 'pending');`);

asService();

section('post-media: read is for members; upload for mods and up here (members can\'t post), into your own folder');
yes('a member reads', 'tobi', 'post-media', 'read', at(A, 'eve'));
yes('a mod reads', 'kwame', 'post-media', 'read', at(A, 'eve'));
no('a pending member does not read', 'nadia', 'post-media', 'read', at(A, 'eve'));
no('someone outside does not read', 'outsider', 'post-media', 'read', at(A, 'eve'));
no('a member does not upload where members can\'t post', 'tobi', 'post-media', 'upload', at(A, 'tobi'));
yes('a mod uploads there', 'kwame', 'post-media', 'upload', at(A, 'kwame'));
yes('the owner uploads there', 'eve', 'post-media', 'upload', at(A, 'eve'));
no('a mod does not upload into someone else\'s folder', 'kwame', 'post-media', 'upload', at(A, 'eve'));
no('someone outside does not upload', 'outsider', 'post-media', 'upload', at(A, 'outsider'));
asOwner();
sql(`update rooms set members_can_post = true where id = ${A};`);
asService();
yes('once members can post, a member uploads', 'tobi', 'post-media', 'upload', at(A, 'tobi'));
no('a pending member still does not', 'nadia', 'post-media', 'upload', at(A, 'nadia'));

section('story-media: read and upload are for members, into your own folder');
yes('a member reads', 'tobi', 'story-media', 'read', at(A, 'eve'));
no('someone outside does not read', 'outsider', 'story-media', 'read', at(A, 'eve'));
yes('a member uploads', 'tobi', 'story-media', 'upload', at(A, 'tobi'));
no('a pending member does not upload', 'nadia', 'story-media', 'upload', at(A, 'nadia'));
no('a member does not upload into someone else\'s folder', 'tobi', 'story-media', 'upload', at(A, 'eve'));

section('room-media: read where the Room is visible; upload for admins and the owner');
yes('a member reads an invite-only Room\'s pictures', 'tobi', 'room-media', 'read', at(A, 'eve'));
no('someone outside does not read an invite-only Room\'s pictures', 'outsider', 'room-media', 'read', at(A, 'eve'));
yes('someone outside reads a public Room\'s pictures', 'outsider', 'room-media', 'read', at(B, 'eve'));
yes('an admin uploads', 'rui', 'room-media', 'upload', at(A, 'rui'));
yes('the owner uploads', 'eve', 'room-media', 'upload', at(A, 'eve'));
no('a mod does not upload', 'kwame', 'room-media', 'upload', at(A, 'kwame'));
no('a member does not upload', 'tobi', 'room-media', 'upload', at(A, 'tobi'));

section('message-media: participants of the conversation, approved and not banned');
yes('a participant reads', 'tobi', 'message-media', 'read', at(C, 'eve'));
no('someone outside does not read', 'outsider', 'message-media', 'read', at(C, 'eve'));
no('a banned participant does not read (stricter than the old policy, on purpose)', 'kwame', 'message-media', 'read', at(C, 'eve'));
no('a pending participant does not read (stricter than the old policy, on purpose)', 'mara', 'message-media', 'read', at(C, 'eve'));
yes('a participant uploads into their own folder', 'tobi', 'message-media', 'upload', at(C, 'tobi', 'm4a'));
no('a participant does not upload into someone else\'s folder', 'tobi', 'message-media', 'upload', at(C, 'eve'));
no('a banned participant does not upload', 'kwame', 'message-media', 'upload', at(C, 'kwame'));

section('profile-media: anyone signed in reads; you upload only your own');
yes('someone outside reads a profile picture', 'outsider', 'profile-media', 'read', own('eve'));
yes('you upload your own', 'tobi', 'profile-media', 'upload', own('tobi'));
no('you do not upload someone else\'s', 'tobi', 'profile-media', 'upload', own('eve'));

section('delete: your own files only, whatever your membership now');
yes('the uploader deletes a post file', 'tobi', 'post-media', 'delete', at(A, 'tobi'));
yes('even after leaving: someone outside deletes their own old file', 'outsider', 'post-media', 'delete', at(A, 'outsider'));
no('the owner does not delete a member\'s file this way', 'eve', 'post-media', 'delete', at(A, 'tobi'));
yes('you delete your own profile picture', 'tobi', 'profile-media', 'delete', own('tobi'));
no('you do not delete someone else\'s', 'tobi', 'profile-media', 'delete', own('eve'));
no('an unknown action is refused', 'tobi', 'post-media', 'share', at(A, 'tobi'));
no('an unknown kind is refused', 'tobi', 'other-media', 'read', at(A, 'eve'));
check('several paths at once: only the readable come back', `(select count(*) from media_access('${U.outsider}', 'room-media', 'read', array[${at(A, 'eve')}, ${at(B, 'eve')}])) = 1`);

section('authorize_media_upload: the path, the type, the size, then the rule');
allowed('a mod\'s 2 MB photo in Room A', authorize('kwame', 'post-media', at(A, 'kwame'), 'image/jpeg', 2 * MB));
asOwner();
check('it is recorded, with owner, size and type', `exists (select 1 from media_files where kind = 'post-media' and path = ${at(A, 'kwame')} and owner_id = '${U.kwame}' and size_bytes = ${2 * MB} and content_type = 'image/jpeg')`);
asService();
refused('the same path again', authorize('kwame', 'post-media', at(A, 'kwame'), 'image/jpeg', 100), 'already been uploaded');
allowed('a 25 MB clip, the limit', authorize('kwame', 'post-media', at(A, 'kwame', 'mp4', HEX2), 'video/mp4', 25 * MB));
refused('one byte over 25 MB', authorize('kwame', 'post-media', at(A, 'kwame', 'mp4', 'aa'.repeat(16)), 'video/mp4', 25 * MB + 1), 'too big');
refused('an empty file', authorize('kwame', 'post-media', at(A, 'kwame', 'jpg', 'bb'.repeat(16)), 'image/jpeg', 0), 'empty');
refused('a chat file over 10 MB', authorize('tobi', 'message-media', at(C, 'tobi', 'm4a'), 'audio/m4a', 10 * MB + 1), 'too big');
refused('a profile picture over 5 MB', authorize('tobi', 'profile-media', own('tobi'), 'image/jpeg', 5 * MB + 1), 'too big');
refused('a type that doesn\'t match the name', authorize('kwame', 'post-media', at(A, 'kwame', 'jpg', 'cc'.repeat(16)), 'video/mp4', 100), 'match its name');
refused('a kind of file that can\'t go here (a clip as a profile picture)', authorize('tobi', 'profile-media', own('tobi', 'mp4'), 'video/mp4', 100), 'can.t go here');
refused('a path of the wrong shape', authorize('kwame', 'post-media', `${A}::text || '/${U.kwame}/photo.jpg'`, 'image/jpeg', 100), 'isn.t valid');
refused('a path with a folder too many', authorize('kwame', 'post-media', `${A}::text || '/${U.kwame}/x/${HEX}.jpg'`, 'image/jpeg', 100), 'isn.t valid');
refused('an unknown kind', authorize('kwame', 'other-media', at(A, 'kwame'), 'image/jpeg', 100), 'Unknown kind');
refused('a well-formed upload the rules don\'t allow', authorize('outsider', 'post-media', at(A, 'outsider'), 'image/jpeg', 100), 'can.t upload a file here');
refused('no user', `perform authorize_media_upload(null, 'post-media', ${at(A, 'kwame')}, 'image/jpeg', 100)`, 'Not signed in');

section('authorize_media_upload: 50 uploads a person in 24 hours');
asOwner();
// 49 already today for tobi (the transaction's now() doesn't move).
sql(`insert into media_files (kind, path, owner_id, size_bytes, content_type)
  select 'profile-media', '${U.tobi}/' || lpad(to_hex(i), 32, '0') || '.jpg', '${U.tobi}', 1, 'image/jpeg' from generate_series(1, 49) i;`);
asService();
allowed('the 50th', authorize('tobi', 'profile-media', own('tobi', 'jpg', 'dd'.repeat(16)), 'image/jpeg', 100));
refused('the 51st', authorize('tobi', 'profile-media', own('tobi', 'jpg', 'ee'.repeat(16)), 'image/jpeg', 100), 'uploaded a lot today');
allowed('someone else is not affected', authorize('rui', 'room-media', at(A, 'rui'), 'image/jpeg', 100));
asOwner();
sql(`update media_files set created_at = now() - interval '25 hours' where owner_id = '${U.tobi}';`);
asService();
allowed('uploads older than 24 hours no longer count', authorize('tobi', 'profile-media', own('tobi', 'jpg', 'ff'.repeat(16)), 'image/jpeg', 100));

section('closed to the app: the functions and the table');
as('tobi');
refused('the app can\'t call media_access()', `perform media_access('${U.tobi}', 'post-media', 'read', array['x'])`, 'permission denied');
refused('the app can\'t call authorize_media_upload()', authorize('tobi', 'profile-media', own('tobi'), 'image/jpeg', 100), 'permission denied');
refused('the app can\'t read media_files', `perform 1 from media_files`, 'permission denied');
refused('the app can\'t write media_files', `insert into media_files (kind, path, owner_id, size_bytes, content_type) values ('profile-media', ${own('tobi')}, '${U.tobi}', 1, 'image/jpeg')`, 'permission denied');
check('signed out, neither function is callable', `not has_function_privilege('anon', 'media_access(uuid, text, text, text[])', 'execute') and not has_function_privilege('anon', 'authorize_media_upload(uuid, text, text, text, bigint)', 'execute')`);

section('everything above is rolled back');
rollback();
sql(`select 'after rollback: ' || (select count(*) from rooms where slug like 'zz-%') || ' zz Rooms, ' || (select count(*) from media_files) || ' media_files rows';`);

print();
