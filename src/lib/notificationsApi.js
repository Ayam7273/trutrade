// The signed-in user's notifications, from the Supabase `notifications` table.
// Rows are created on the server (Edge Functions or triggers), never by the
// browser; the user can only flip `read`.
//
// Contract for whatever creates them: `type` is one of new_order, payment,
// low_stock, new_review, payout, system; `params` fills the templates in
// notificationsPageContent.types, where money is { money, currency } and an
// item count is { count }; `link` is an in-app path such as /dashboard/orders/<id>.
import { requireSupabase } from './supabaseClient';
import { createUserCache } from './userCache';

function mapNotification(row) {
  return {
    id: row.id,
    type: row.type,
    read: !!row.read,
    createdAt: row.created_at,
    params: row.params ?? {},
    link: row.link ?? '/dashboard/notifications',
  };
}

const cache = createUserCache({
  initial: [],
  async load(supabase, session) {
    if (!session) return [];
    const { data, error } = await supabase
      .from('notifications')
      .select('id, type, params, link, read, created_at')
      .eq('user_id', session.user.id)
      .order('created_at', { ascending: false })
      .limit(200);
    if (error) throw error;
    return (data ?? []).map(mapNotification);
  },
});

/** All notifications, newest first. */
export function useNotifications() {
  return cache.useState().data;
}

/** 'loading' | 'ready' | 'error' */
export function useNotificationsStatus() {
  return cache.useState().status;
}

export function refreshNotifications() {
  return cache.refresh();
}

export async function markNotificationRead(id) {
  if (!cache.getData().some((item) => item.id === id && !item.read)) return { error: null };
  cache.update((items) => items.map((item) => (item.id === id ? { ...item, read: true } : item)));
  const { error } = await requireSupabase().from('notifications').update({ read: true }).eq('id', id);
  if (error) cache.refresh();
  return { error };
}

export async function markAllNotificationsRead() {
  const unread = cache.getData().filter((item) => !item.read).map((item) => item.id);
  if (unread.length === 0) return { error: null };
  cache.update((items) => items.map((item) => (item.read ? item : { ...item, read: true })));
  const { error } = await requireSupabase().from('notifications').update({ read: true }).in('id', unread);
  if (error) cache.refresh();
  return { error };
}
