// paystack-webhook: Paystack calls this when something happens to a payment.
// Deploy with --no-verify-jwt: Paystack does not send a Supabase token, so
// the request is checked by its signature instead.
//
// The event body is never trusted for money: on charge.success we ask
// Paystack's API about the payment and act on that answer.
//
// Signatures:
//   x-paystack-signature  HMAC-SHA512 (hex) of the raw body, keyed with
//                         PAYSTACK_SECRET_KEY (Paystack's original scheme).
//   paystack-signature    newer scheme, keyed with PAYSTACK_WEBHOOK_SECRET
//                         (whsec_…), over "<t>.<raw body>". Checked if present.
// A request passes if either matches.
//
// Status codes: 200 when handled or ignored, 401 for a bad signature, 500
// for a temporary failure so Paystack retries.
import { adminClient } from '../_shared/http.ts';
import { secretKey, verifyTransaction } from '../_shared/paystack.ts';

const encoder = new TextEncoder();

async function hmacSha512(key: string, message: string): Promise<Uint8Array> {
  const cryptoKey = await crypto.subtle.importKey(
    'raw', encoder.encode(key), { name: 'HMAC', hash: 'SHA-512' }, false, ['sign'],
  );
  return new Uint8Array(await crypto.subtle.sign('HMAC', cryptoKey, encoder.encode(message)));
}

const toHex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
const toBase64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function signatureIsValid(headers: Headers, raw: string): Promise<boolean> {
  const legacy = headers.get('x-paystack-signature');
  if (legacy) {
    const expected = toHex(await hmacSha512(secretKey(), raw));
    if (safeEqual(legacy.trim().toLowerCase(), expected)) return true;
  }

  const modern = headers.get('paystack-signature');
  const signingSecret = Deno.env.get('PAYSTACK_WEBHOOK_SECRET');
  if (!modern || !signingSecret) return false;

  // Expected shape "t=<timestamp>,v1=<signature>"; split on the first "=" only.
  const fields = modern.split(',').map((part) => {
    const at = part.indexOf('=');
    return at === -1 ? ['', part.trim()] : [part.slice(0, at).trim(), part.slice(at + 1).trim()];
  });
  const timestamp = fields.find(([key]) => key === 't')?.[1];
  const signatures = fields.filter(([key]) => key !== 't').map(([, value]) => value);

  if (timestamp) {
    let seconds = Number(timestamp);
    if (seconds > 1e12) seconds /= 1000; // milliseconds
    if (!Number.isFinite(seconds) || Math.abs(Date.now() / 1000 - seconds) > 300) return false;
    const mac = await hmacSha512(signingSecret, `${timestamp}.${raw}`);
    const hex = toHex(mac);
    const b64 = toBase64(mac);
    return signatures.some((sig) => safeEqual(sig, hex) || safeEqual(sig, b64));
  }

  const mac = await hmacSha512(signingSecret, raw);
  const value = modern.trim();
  return safeEqual(value, toHex(mac)) || safeEqual(value, toBase64(mac));
}

async function handleChargeSuccess(reference: unknown) {
  // This Paystack business may take other payments; only ours start with TT-.
  if (typeof reference !== 'string' || !reference.startsWith('TT-')) {
    console.log('paystack-webhook: not a TruTrade reference, ignored');
    return;
  }

  const transaction = await verifyTransaction(reference);
  if (!transaction || transaction.status !== 'success') {
    console.warn('paystack-webhook: Paystack does not confirm success for', reference, transaction?.status);
    return;
  }

  const { data: result, error } = await adminClient().rpc('mark_order_paid', {
    p_reference: reference,
    p_amount: transaction.amount,
    p_currency: transaction.currency,
    p_transaction_id: transaction.id,
  });
  if (error) throw error;
  if (result === 'mismatch') {
    console.error('paystack-webhook: AMOUNT OR CURRENCY MISMATCH, needs review', reference, transaction);
  } else {
    console.log('paystack-webhook:', reference, result);
  }
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });

  const raw = await req.text();
  if (!(await signatureIsValid(req.headers, raw))) {
    console.warn('paystack-webhook: invalid signature');
    return new Response('Invalid signature', { status: 401 });
  }

  let event: { event?: string; data?: { reference?: unknown } };
  try {
    event = JSON.parse(raw);
  } catch {
    return new Response('Invalid body', { status: 400 });
  }

  try {
    if (event.event === 'charge.success') {
      await handleChargeSuccess(event.data?.reference);
    } else {
      // Refunds, disputes and transfers are logged until they are built.
      console.log('paystack-webhook: event not handled yet:', event.event);
    }
  } catch (error) {
    console.error('paystack-webhook: temporary failure', error);
    return new Response('Temporary error', { status: 500 });
  }

  return new Response('ok', { status: 200 });
});
