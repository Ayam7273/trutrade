// verify-payment: called by /checkout/complete when Paystack sends the buyer
// back. Checks the payment with Paystack's API and, if it succeeded, marks the
// order paid. The webhook does the same; whichever runs first wins and the
// other finds the order already paid.
//
// Request (POST, the order's buyer): { reference }
// Response: { status, orderNumber } where status is one of
//   paid | pending | not_paid | review | refunded
import { adminClient, corsHeaders, json, requireUser } from '../_shared/http.ts';
import { verifyTransaction } from '../_shared/paystack.ts';

const REFERENCE = /^TT-\d+-[0-9a-f]{8}$/;
const STILL_RUNNING = ['ongoing', 'pending', 'processing', 'queued'];

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const admin = adminClient();
  const user = await requireUser(req, admin);
  if (!user) return json({ error: 'unauthorized' }, 401);

  let reference: unknown;
  try {
    ({ reference } = await req.json());
  } catch {
    return json({ error: 'invalid_request' }, 400);
  }
  if (typeof reference !== 'string' || !REFERENCE.test(reference)) {
    return json({ error: 'invalid_request' }, 400);
  }

  const { data: order, error } = await admin
    .from('orders')
    .select('buyer_id, order_number, payment_status')
    .eq('payment_reference', reference)
    .maybeSingle();
  if (error) {
    console.error('verify-payment: order lookup failed', error);
    return json({ error: 'lookup_failed' }, 500);
  }
  // Same answer for "no such order" and "not your order".
  if (!order || order.buyer_id !== user.id) return json({ error: 'not_found' }, 404);

  const orderNumber = order.order_number;
  if (order.payment_status !== 'unpaid') return json({ status: order.payment_status, orderNumber });

  try {
    const transaction = await verifyTransaction(reference);
    if (!transaction) return json({ status: 'not_paid', orderNumber });
    if (STILL_RUNNING.includes(transaction.status)) return json({ status: 'pending', orderNumber });
    if (transaction.status !== 'success') return json({ status: 'not_paid', orderNumber });

    const { data: result, error: markError } = await admin.rpc('mark_order_paid', {
      p_reference: reference,
      p_amount: transaction.amount,
      p_currency: transaction.currency,
      p_transaction_id: transaction.id,
    });
    if (markError) throw markError;
    if (result === 'mismatch') {
      console.error('verify-payment: AMOUNT OR CURRENCY MISMATCH, needs review', reference, transaction);
      return json({ status: 'review', orderNumber });
    }
    return json({ status: 'paid', orderNumber });
  } catch (err) {
    console.error('verify-payment: could not verify', err);
    return json({ status: 'pending', orderNumber });
  }
});
