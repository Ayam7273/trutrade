// place-order: turns one store's items in the buyer's cart into an unpaid
// order and starts a Paystack payment for it.
//
// Request (POST, signed-in buyer): { storeId, delivery }
// Response: { authorizationUrl, reference, orderNumber }
//
// The browser never sends prices: create_checkout_order() reads them, and
// the stock, from the database. The order only becomes paid through
// mark_order_paid(), after Paystack's API confirms the payment.
//
// Secrets (besides those in _shared/paystack.ts):
//   SITE_URLS        comma-separated sites allowed to start a payment, e.g.
//                    "https://trutrade.example,http://localhost:5173".
//                    Paystack sends the buyer back to <site>/checkout/complete.
//   ESCROW_FEE_RATE  optional, default 0.05; must match src/lib/marketplace.js
import { adminClient, corsHeaders, json, requireUser } from '../_shared/http.ts';
import { chargeSettings, initializeTransaction, toMinorUnits } from '../_shared/paystack.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Codes raised by create_checkout_order(), with the HTTP status to return.
const ORDER_ERRORS: Record<string, number> = {
  buyer_only: 403,
  store_unavailable: 409,
  empty_cart: 409,
  unavailable: 409,
  invalid_delivery: 400,
};

function callbackUrl(origin: string | null): string | null {
  const sites = (Deno.env.get('SITE_URLS') ?? 'http://localhost:5173')
    .split(',')
    .map((site) => site.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  if (!origin || !sites.includes(origin)) return null;
  return `${origin}/checkout/complete`;
}

function escrowRate(): number {
  const rate = Number(Deno.env.get('ESCROW_FEE_RATE') ?? '0.05');
  return Number.isFinite(rate) ? rate : 0.05;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const admin = adminClient();
  const user = await requireUser(req, admin);
  if (!user) return json({ error: 'unauthorized' }, 401);
  if (!user.email) return json({ error: 'email_required' }, 400);

  let body: { storeId?: unknown; delivery?: unknown };
  try {
    body = await req.json();
  } catch {
    return json({ error: 'invalid_request' }, 400);
  }
  const { storeId, delivery } = body ?? {};
  if (typeof storeId !== 'string' || !UUID.test(storeId) || !delivery || typeof delivery !== 'object') {
    return json({ error: 'invalid_request' }, 400);
  }

  const callback = callbackUrl(req.headers.get('Origin'));
  if (!callback) return json({ error: 'origin_not_allowed' }, 403);

  let charge: { currency: string; rate: number };
  try {
    charge = chargeSettings();
  } catch (error) {
    console.error('place-order: payments not configured', error);
    return json({ error: 'payments_not_configured' }, 503);
  }

  const { data: order, error: orderError } = await admin.rpc('create_checkout_order', {
    p_buyer: user.id,
    p_store: storeId,
    p_email: user.email,
    p_delivery: delivery,
    p_escrow_rate: escrowRate(),
  });
  if (orderError || !order) {
    const code = Object.keys(ORDER_ERRORS).find((key) => orderError?.message?.includes(key));
    if (code) return json({ error: code }, ORDER_ERRORS[code]);
    console.error('place-order: could not create order', orderError);
    return json({ error: 'order_failed' }, 500);
  }

  const reference = `TT-${order.order_number}-${crypto.randomUUID().slice(0, 8)}`;
  const amount = toMinorUnits(Number(order.total), charge.rate);

  const { error: saveError } = await admin
    .from('orders')
    .update({
      payment_reference: reference,
      charge_currency: charge.currency,
      charge_amount: amount,
      fx_rate: charge.rate,
    })
    .eq('id', order.id);
  if (saveError) {
    console.error('place-order: could not save payment details', saveError);
    await admin.from('orders').delete().eq('id', order.id);
    return json({ error: 'order_failed' }, 500);
  }

  try {
    const transaction = await initializeTransaction({
      email: user.email,
      amount,
      currency: charge.currency,
      reference,
      callbackUrl: callback,
      metadata: { order_id: order.id, order_number: order.order_number },
    });
    return json({
      authorizationUrl: transaction.authorization_url,
      reference,
      orderNumber: order.order_number,
    });
  } catch (error) {
    console.error('place-order: Paystack did not start the payment', error);
    // Nothing was charged; remove the unpaid order so it does not linger.
    await admin.from('orders').delete().eq('id', order.id);
    return json({ error: 'payment_start_failed' }, 502);
  }
});
