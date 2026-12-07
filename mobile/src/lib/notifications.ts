import { supabase } from '@/lib/supabase';

// See lib/chat.ts's uniqueSuffix for why this can't be Date.now(): React
// double-invoking an effect on mount is normal in dev builds, and the
// cleanup's removeChannel() call is async, so a same-named channel can
// get reused by the second invocation's channel() call before the first
// one finishes tearing down — Supabase then rejects the second .on()
// call because that channel already called .subscribe(). Date.now() can
// collide across that gap (same millisecond); a monotonic counter can't.
let channelSeq = 0;
function uniqueSuffix() {
  channelSeq += 1;
  return channelSeq;
}

/**
 * Phase 8. Every row here is created by a database trigger
 * (supabase/migrations/20260902100100_notification_triggers.sql) —
 * `notifications` has no client INSERT policy at all, deliberately, so
 * nothing here ever writes a new notification directly, only reads,
 * marks read, or clears the caller's own rows (all three already have
 * real RLS policies from Phase 1).
 */

export type NotificationType =
  | 'reply'
  | 'like'
  | 'mention'
  | 'join_request'
  | 'pinned_post'
  | 'new_post'
  | 'new_story'
  | 'message'
  | 'friend_request'
  | 'friend_accept'
  | 'tag'
  /** Phase 9: an app admin's alert for a new report (20260921120100_reports.sql). */
  | 'report_filed';

export type AppNotification = {
  id: string;
  type: NotificationType;
  actor_id: string | null;
  actorHandle: string;
  actorName: string;
  /** The actor's profile photo, a storage path for <Avatar photoPath> (lib/avatars.ts). Null for none. */
  actorAvatarPath: string | null;
  room_id: string | null;
  roomSlug: string | null;
  roomName: string | null;
  data: Record<string, unknown>;
  read_at: string | null;
  created_at: string;
};

type NotificationRow = {
  id: string;
  type: NotificationType;
  actor_id: string | null;
  room_id: string | null;
  data: Record<string, unknown>;
  read_at: string | null;
  created_at: string;
  profiles: { handle: string; name: string; avatar_url: string | null } | null;
  rooms: { slug: string; name: string } | null;
};

function toAppNotification(row: NotificationRow): AppNotification {
  return {
    id: row.id,
    type: row.type,
    actor_id: row.actor_id,
    actorHandle: row.profiles?.handle ?? '',
    actorName: row.profiles?.name ?? 'Someone',
    actorAvatarPath: row.profiles?.avatar_url ?? null,
    room_id: row.room_id,
    roomSlug: row.rooms?.slug ?? null,
    roomName: row.rooms?.name ?? null,
    data: row.data,
    read_at: row.read_at,
    created_at: row.created_at,
  };
}

/**
 * `notifications` has TWO foreign keys to `profiles` (user_id the
 * recipient, actor_id who did it) — the same ambiguous-embed trap
 * `posts`/`comments` already hit (see lib/posts.ts's POST_SELECT
 * comment): a bare `profiles(...)` embed is rejected outright by
 * PostgREST with PGRST201, so the constraint must be named.
 */
const NOTIFICATION_SELECT =
  'id, type, actor_id, room_id, data, read_at, created_at, profiles!notifications_actor_id_fkey(handle, name, avatar_url), rooms(slug, name)';

/**
 * Most recent 50 — this is an activity feed, not paginated history; matches
 * the mock's own scope. `roomId`, when given, scopes this to one Room's own
 * activity only (every row already carries `room_id`, so this is a plain
 * equality filter, not a second query shape) — the per-Room bell icon uses
 * this so a Room's own Activity view never shows another Room's notices.
 */
export async function fetchNotifications(userId: string, roomId?: string): Promise<AppNotification[]> {
  let query = supabase
    .from('notifications')
    .select(NOTIFICATION_SELECT)
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(50);
  if (roomId) query = query.eq('room_id', roomId);

  const { data, error } = await query;
  if (error) throw error;
  return ((data ?? []) as unknown as NotificationRow[]).map(toAppNotification);
}

export async function fetchUnreadCount(userId: string): Promise<number> {
  const { count, error } = await supabase
    .from('notifications')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .is('read_at', null);
  if (error) throw error;
  return count ?? 0;
}

/**
 * Home's Room list needs "how much unseen activity in this specific
 * Room" — a per-Room unread bubble, Telegram/WhatsApp-style — which is
 * this same `notifications` table grouped by room_id instead of
 * collapsed into one total the way fetchUnreadCount() is for the bell
 * icon. PostgREST has no GROUP BY over REST, so this pulls the caller's
 * unread, room-scoped rows (bounded by how much they actually have
 * unread — never large in practice) and counts them client-side.
 */
export async function fetchRoomUnreadCounts(userId: string): Promise<Map<string, number>> {
  const { data, error } = await supabase
    .from('notifications')
    .select('room_id')
    .eq('user_id', userId)
    .is('read_at', null)
    .not('room_id', 'is', null);
  if (error) throw error;

  const counts = new Map<string, number>();
  for (const row of data ?? []) {
    const roomId = row.room_id as string;
    counts.set(roomId, (counts.get(roomId) ?? 0) + 1);
  }
  return counts;
}

export async function markNotificationRead(id: string): Promise<void> {
  const { error } = await supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', id);
  if (error) throw error;
}

/**
 * `roomId`, when given, scopes this to one Room's own notifications —
 * used when a member actually opens that Room (its feed, or its
 * Activity view) so that Room's badge clears the way a real chat app's
 * does, without touching unread activity from any other Room.
 */
export async function markAllNotificationsRead(userId: string, roomId?: string): Promise<void> {
  let query = supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('user_id', userId).is('read_at', null);
  if (roomId) query = query.eq('room_id', roomId);

  const { error } = await query;
  if (error) throw error;
}

/** Dismissing a join_request notification (Skip) is separate from clearing it — see respondToRequest in lib/rooms.ts for the actual membership decision. */
export async function deleteNotification(id: string): Promise<void> {
  const { error } = await supabase.from('notifications').delete().eq('id', id);
  if (error) throw error;
}

/**
 * Live badge count and feed updates — one unfiltered `notifications`
 * INSERT/UPDATE subscription, RLS-gated the same way every other
 * postgres_changes channel in this app already is (see
 * subscribeToInbox()'s comment, lib/chat.ts): a row that isn't the
 * caller's own never fires this, so no `eq('user_id', ...)` filter is
 * needed in the subscription itself.
 */
export function subscribeToNotifications(userId: string, onChange: () => void) {
  const channel = supabase
    .channel(`notifications:${userId}:${uniqueSuffix()}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications' }, () => onChange())
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'notifications' }, () => onChange())
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}

/** Mirrors post-media/message-media's pattern: security definer RPC, not a widened posts UPDATE policy — see 20260902100000_notification_preferences_and_pin.sql. */
export async function togglePostPin(postId: string, pinned: boolean): Promise<void> {
  const { error } = await supabase.rpc('toggle_post_pin', { p_post_id: postId, p_pinned: pinned });
  if (error) throw error;
}

/**
 * Through a SECURITY DEFINER RPC, not a direct update: room_memberships is
 * read-only to clients by design (no UPDATE policy), so the direct update
 * this used to be matched 0 rows without an error and muting silently did
 * nothing — see 20260916150000_lock_down_client_writable_columns.sql. The
 * RPC can only change the caller's own row, and only this column.
 */
export async function setRoomNotificationsMuted(roomId: string, muted: boolean): Promise<void> {
  const { error } = await supabase.rpc('set_room_notifications_muted', { p_room_id: roomId, p_muted: muted });
  if (error) throw error;
}

export async function fetchRoomNotificationsMuted(roomId: string, userId: string): Promise<boolean> {
  const { data, error } = await supabase
    .from('room_memberships')
    .select('notifications_muted')
    .eq('room_id', roomId)
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  return data?.notifications_muted ?? false;
}
