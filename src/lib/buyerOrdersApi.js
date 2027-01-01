// The signed-in buyer's own orders, from Supabase. RLS lets a buyer read
// orders where buyer_id = auth.uid(), plus their items and events. The only
// change a buyer can make is confirming delivery, through the
// buyer_confirm_delivery database function, which also releases the held
// money to the seller.
import { requireSupabase } from './supabaseClient';
import { createUserCache } from './userCache';

const UNPAID_VISIBLE_MS = 24 * 60 * 60 * 1000;

function mapOrder(row) {
  const events = [...(row.order_events ?? [])].sort((a, b) => new Date(a.at) - new Date(b.at));
  const shipped = [...events].reverse().find((event) => event.event === 'shipped');
  return {
    id: `ORD-${row.order_number}`,
    uuid: row.id,
    store: row.stores ? { name: row.stores.name, slug: row.stores.slug } : null,
    status: row.status,
    payment: row.payment_status,
    subtotal: Number(row.subtotal ?? 0),
    escrowFee: Number(row.escrow_fee ?? 0),
    deliveryFee: Number(row.delivery_fee ?? 0),
    total: Number(row.total ?? 0),
    currency: row.currency ?? 'GBP',
    createdAt: row.created_at,
    items: (row.order_items ?? []).map((item) => ({
      name: item.product_name,
      quantity: Number(item.quantity ?? 0),
      total: Number(item.line_total ?? 0),
    })),
    shipping: shipped ? { carrier: shipped.carrier, tracking: shipped.tracking, at: shipped.at } : null,
    cancelReason: [...events].reverse().find((event) => event.event === 'cancelled')?.reason ?? null,
  };
}

const cache = createUserCache({
  initial: [],
  async load(supabase, session) {
    if (!session) return [];
    const { data, error } = await supabase
      .from('orders')
      .select(`id, order_number, status, payment_status, subtotal, escrow_fee, delivery_fee, total, currency, created_at,
        stores(name, slug),
        order_items(product_name, quantity, line_total),
        order_events(event, at, carrier, tracking, reason)`)
      .eq('buyer_id', session.user.id)
      .order('created_at', { ascending: false });
    if (error) throw error;
    // An unpaid order is a checkout that went to Paystack but was not paid.
    // Keep recent ones (a payment may still be confirming); hide the rest.
    const cutoff = Date.now() - UNPAID_VISIBLE_MS;
    return (data ?? [])
      .filter((row) => row.payment_status !== 'unpaid' || new Date(row.created_at).getTime() >= cutoff)
      .map(mapOrder);
  },
});

export function useBuyerOrders() {
  return cache.useState().data;
}

/** 'loading' | 'ready' | 'error' */
export function useBuyerOrdersStatus() {
  return cache.useState().status;
}

export const refreshBuyerOrders = cache.refresh;

/**
 * The buyer confirms the parcel arrived. Resolves to { error }.
 */
export async function confirmDelivery(order) {
  const { error } = await requireSupabase().rpc('buyer_confirm_delivery', { p_order: order.uuid });
  if (!error) await cache.refresh();
  return { error };
}
