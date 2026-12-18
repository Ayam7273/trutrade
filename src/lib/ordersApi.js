// The signed-in seller's orders, from Supabase (`orders` with their
// `order_items` and `order_events`). Row-level security shows a seller only
// paid (or refunded) orders for their own store; unpaid orders stay hidden.
// Orders are created on the server by the checkout function, never here.
//
// Each order's `id` is its display number (ORD-10001), which is also the URL
// segment; `uuid` is the database id used for updates.
import { requireSupabase } from './supabaseClient';
import { createUserCache, myStoreId } from './userCache';

const DAY = 24 * 60 * 60 * 1000;

function mapOrder(row) {
  const lines = (row.order_items ?? []).map((item) => ({
    productId: item.product_id,
    name: item.product_name,
    quantity: item.quantity,
    total: Number(item.line_total ?? item.unit_price * item.quantity),
  }));
  const history = [...(row.order_events ?? [])]
    .sort((a, b) => new Date(a.at) - new Date(b.at))
    .map((event) => ({
      event: event.event,
      at: event.at,
      ...(event.carrier ? { carrier: event.carrier } : {}),
      ...(event.tracking ? { tracking: event.tracking } : {}),
      ...(event.reason ? { reason: event.reason } : {}),
    }));

  return {
    id: `ORD-${row.order_number}`,
    uuid: row.id,
    customer: row.customer_name ?? '',
    items: lines.reduce((sum, line) => sum + line.quantity, 0),
    // What the seller earns from the order: the item subtotal. The escrow fee
    // belongs to TruTrade; refunds in wallet_transactions use the same figure.
    amount: Number(row.subtotal ?? 0),
    currency: row.currency ?? 'GBP',
    status: row.status,
    payment: row.payment_status,
    date: String(row.created_at).slice(0, 10),
    createdAt: row.created_at,
    history,
    details: {
      email: row.customer_email ?? '',
      phone: row.customer_phone ?? '',
      // Positional: [street, area, city, country], as OrderDetail reads it.
      address: [row.ship_street, row.ship_area, row.ship_city, row.ship_country].map((part) => part ?? ''),
      delivery: row.delivery_method ?? '',
      lines,
    },
  };
}

const cache = createUserCache({
  initial: [],
  async load(supabase, session) {
    const storeId = await myStoreId(supabase, session);
    if (!storeId) return [];
    const { data, error } = await supabase
      .from('orders')
      .select(`id, order_number, customer_name, customer_email, customer_phone, delivery_method,
        ship_street, ship_area, ship_city, ship_country, subtotal, currency, status, payment_status, created_at,
        order_items(product_id, product_name, quantity, unit_price, line_total),
        order_events(event, at, carrier, tracking, reason)`)
      .eq('store_id', storeId)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return (data ?? []).map(mapOrder);
  },
});

/** All of the seller's orders, newest first. */
export function useOrders() {
  return cache.useState().data;
}

/** 'loading' | 'ready' | 'error' */
export function useOrdersStatus() {
  return cache.useState().status;
}

export function refreshOrders() {
  return cache.refresh();
}

/** Contact, delivery and line-item details for one order. */
export function getOrderDetails(order) {
  return order.details;
}

/** The order's status history, oldest first. */
export function getOrderHistory(order) {
  return order.history;
}

/**
 * Percentage change in the number of orders over the last 30 days compared
 * with the 30 days before, for the stat card.
 */
export function ordersTrend(orders, now = Date.now()) {
  const inWindow = (from, to) => orders.filter((order) => {
    const at = new Date(order.createdAt).getTime();
    return at >= from && at < to;
  }).length;
  const recent = inWindow(now - 30 * DAY, now + DAY);
  const previous = inWindow(now - 60 * DAY, now - 30 * DAY);
  if (previous === 0) return { delta: recent > 0 ? 100 : 0 };
  return { delta: ((recent - previous) / previous) * 100 };
}

// What a seller is allowed to do from each status. Delivery is confirmed by
// the buyer, which is what releases the escrow funds. The database function
// seller_update_order_status enforces the same rules.
export const SELLER_TRANSITIONS = {
  pending: ['processing', 'cancelled'],
  processing: ['shipped', 'cancelled'],
  shipped: [],
  delivered: [],
  cancelled: [],
};

/**
 * Moves an order to `status` through the database function, which checks
 * ownership, verification and the allowed transitions, records the history
 * event (carrier, tracking, reason) and, on cancellation, the refund entry and
 * restocking. Resolves to { data, error }.
 */
export async function updateOrderStatus(id, status, extra = {}) {
  const order = cache.getData().find((item) => item.id === id);
  if (!order) return { data: null, error: new Error('Order not found') };
  if (!SELLER_TRANSITIONS[order.status]?.includes(status)) {
    return { data: null, error: new Error(`Cannot move an order from ${order.status} to ${status}`) };
  }

  const { error } = await requireSupabase().rpc('seller_update_order_status', {
    p_order: order.uuid,
    p_status: status,
    p_carrier: extra.carrier ?? null,
    p_tracking: extra.tracking ?? null,
    p_reason: extra.reason ?? null,
  });
  if (error) return { data: null, error };

  await cache.refresh();
  return { data: cache.getData().find((item) => item.id === id) ?? null, error: null };
}
