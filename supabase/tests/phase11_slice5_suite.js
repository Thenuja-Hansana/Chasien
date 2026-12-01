// Phase 11 slice 5: opening a domain-verification link is one transaction
// (20261201120000, confirm_room_email_verification()).
//
//  - only the service role can call it (the verify-room-email Edge Function)
//  - each outcome: invalid, mismatch, expired, joined, already
//  - joining through it does what every other join does: an approved
//    membership, and a seat in the Room's General channel
//  - a membership that's already there keeps its role
//  - a failed membership write fails the call and leaves nothing behind
//
// Run it before the migration to see the failures.
//
//   node supabase/tests/phase11_slice5_suite.js | docker exec -i supabase_db_chasien psql -U postgres -d postgres -X -q -t -A
const { U, createSuite } = require('./sqlsuite');
const { sql, as, asService, asOwner, section, check, refused, remember, g, begin, rollback, print } = createSuite();

const ROOM = g('room');
const confirm = (token) => `confirm_room_email_verification('${token}')`;
const outcome = (token) => `(select outcome from ${confirm(token)})`;
const membership = (who) => `(select join_state::text || '/' || role::text from room_memberships where room_id = ${ROOM} and user_id = '${U[who]}')`;
const verifiedAt = (token) => `(select verified_at from room_email_verifications where token = '${token}')`;

begin();

// A Room that admits @example.com, owned by eve. Requests are written as the
// owner, the way request-room-verification writes them as the service role.
as('eve');
sql(`insert into rooms (slug, name, visibility, required_email_domain, created_by, category) values ('zz-slice11-5', 'Zz Slice 11 5', 'domain_verified', 'example.com', '${U.eve}', 'Learning');`);
remember('room', `select id from rooms where slug = 'zz-slice11-5'`);
asOwner();
sql(`insert into room_email_verifications (room_id, user_id, email, token, expires_at) values
  (${ROOM}, '${U.tobi}', 'tobi@example.com', 'zz-valid', now() + interval '1 hour'),
  (${ROOM}, '${U.kwame}', 'kwame@example.com', 'zz-expired', now() - interval '1 minute'),
  (${ROOM}, '${U.nadia}', 'nadia@other.com', 'zz-other-domain', now() + interval '1 hour'),
  (${ROOM}, '${U.rui}', 'rui@example.com', 'zz-mod', now() + interval '1 hour'),
  (${ROOM}, '${U.mara}', 'mara@example.com', 'zz-fails', now() + interval '1 hour');`);
// rui is already in the Room, as a moderator, before rui's link is opened.
sql(`insert into room_memberships (room_id, user_id, role, join_state) values (${ROOM}, '${U.rui}', 'mod', 'approved');`);

section('who can call it: the Edge Function, not the app');
as('tobi');
refused('a signed-in person calling it directly', `perform ${confirm('zz-valid')}`, 'permission denied');
check('signed out, it is not callable either', `not has_function_privilege('anon', 'confirm_room_email_verification(text)', 'execute')`);
check('the service role can call it', `has_function_privilege('service_role', 'confirm_room_email_verification(text)', 'execute')`);

section('the outcomes, as the Edge Function sees them');
asService();
check('a token nobody was sent: invalid', `${outcome('no-such-token')} = 'invalid'`);
check('a link past its hour: expired', `${outcome('zz-expired')} = 'expired'`);
check('a request for an address off the Room\'s domain: mismatch', `${outcome('zz-other-domain')} = 'mismatch'`);
check('a good link: joined, with the Room\'s name', `(select outcome || ' ' || room_name from ${confirm('zz-valid')}) = 'joined Zz Slice 11 5'`);
check('the same link again: already', `${outcome('zz-valid')} = 'already'`);

section('what joining wrote');
asOwner();
check('tobi is an approved member', `${membership('tobi')} = 'approved/member'`);
check('tobi\'s request is marked verified',`${verifiedAt('zz-valid')} is not null`);
check('tobi has a seat in the Room\'s General channel, like any other join',`exists (select 1 from conversation_participants cp join conversations c on c.id = cp.conversation_id where c.room_id = ${ROOM} and c.is_default and cp.user_id = '${U.tobi}')`);
check('the expired link let nobody in', `${membership('kwame')} is null and ${verifiedAt('zz-expired')} is null`);
check('the off-domain link let nobody in', `${membership('nadia')} is null and ${verifiedAt('zz-other-domain')} is null`);

section('a membership already there keeps its role');
asService();
check('rui\'s link: joined', `${outcome('zz-mod')} = 'joined'`);
asOwner();
check('and rui is still a moderator (the old Edge Function wrote role member)',`${membership('rui')} = 'approved/mod'`);

section('a failed membership write fails the whole call');
// A trigger that refuses mara's membership, for this transaction only.
sql(`create function zz_refuse_mara() returns trigger language plpgsql set search_path = public as $f$ begin
  if new.user_id = '${U.mara}' then raise exception 'zz: membership write refused'; end if; return new; end $f$;`);
sql(`create trigger zz_refuse_mara before insert or update on room_memberships for each row execute function zz_refuse_mara();`);
asService();
refused('the call reports the error instead of "joined"', `perform ${confirm('zz-fails')}`, 'zz: membership write refused');
asOwner();
check('mara\'s request is still unverified, so the same link works once the fault is gone',`${verifiedAt('zz-fails')} is null and ${membership('mara')} is null`);
sql(`drop trigger zz_refuse_mara on room_memberships; drop function zz_refuse_mara();`);
asService();
check('with the fault gone, the same link joins', `${outcome('zz-fails')} = 'joined'`);

section('everything above is rolled back');
rollback();
sql(`select 'after rollback: ' || (select count(*) from rooms where slug like 'zz-%') || ' zz Rooms, ' || (select count(*) from room_email_verifications where token like 'zz-%') || ' zz requests';`);

print();
