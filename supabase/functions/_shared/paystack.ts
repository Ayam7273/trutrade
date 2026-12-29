// Paystack API calls and charge settings. The secret key comes from the
// Edge Function secret PAYSTACK_SECRET_KEY and never leaves the server.
//
// Secrets read here (Supabase → Edge Functions → Secrets):
//   PAYSTACK_SECRET_KEY  sk_test_… while testing, sk_live_… at launch
//   PAYSTACK_CURRENCY    currency Paystack charges in (default NGN)
//   GBP_EXCHANGE_RATE    units of that currency per £1, e.g. 2000; required
//                        unless PAYSTACK_CURRENCY is GBP. Set by the team.

const API = 'https://api.paystack.co';

export function secretKey(): string {
  const key = Deno.env.get('PAYSTACK_SECRET_KEY');
  if (!key) throw new Error('PAYSTACK_SECRET_KEY is not set');
  return key;
}

export function chargeSettings(): { currency: string; rate: number } {
  const currency = (Deno.env.get('PAYSTACK_CURRENCY') ?? 'NGN').trim().toUpperCase();
  if (currency === 'GBP') return { currency, rate: 1 };
  const rate = Number(Deno.env.get('GBP_EXCHANGE_RATE'));
  if (!Number.isFinite(rate) || rate <= 0) {
    throw new Error(`GBP_EXCHANGE_RATE must be set to the number of ${currency} per £1`);
  }
  return { currency, rate };
}

/** A GBP amount (e.g. 52.5) as the charge currency's lowest unit (kobo, cents). */
export function toMinorUnits(totalGbp: number, rate: number): number {
  return Math.round(Math.round(totalGbp * 100) * rate);
}

type InitializeInput = {
  email: string;
  amount: number;
  currency: string;
  reference: string;
  callbackUrl: string;
  metadata: Record<string, unknown>;
};

export async function initializeTransaction(input: InitializeInput): Promise<{ authorization_url: string }> {
  const res = await fetch(`${API}/transaction/initialize`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${secretKey()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: input.email,
      amount: input.amount,
      currency: input.currency,
      reference: input.reference,
      callback_url: input.callbackUrl,
      metadata: input.metadata,
    }),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok || !body?.status || !body?.data?.authorization_url) {
    throw new Error(`Paystack initialize failed (${res.status}): ${body?.message ?? 'no message'}`);
  }
  return body.data;
}

export type VerifiedTransaction = {
  id: number;
  status: string;
  reference: string;
  amount: number;
  currency: string;
};

/**
 * Asks Paystack what happened to a payment. Returns null if Paystack has no
 * transaction with that reference; throws on other errors so callers retry.
 */
export async function verifyTransaction(reference: string): Promise<VerifiedTransaction | null> {
  const res = await fetch(`${API}/transaction/verify/${encodeURIComponent(reference)}`, {
    headers: { Authorization: `Bearer ${secretKey()}` },
  });
  const body = await res.json().catch(() => null);
  if (res.status === 400 || res.status === 404) return null;
  if (!res.ok || !body?.status || !body?.data) {
    throw new Error(`Paystack verify failed (${res.status}): ${body?.message ?? 'no message'}`);
  }
  const { id, status, amount, currency } = body.data;
  return { id, status, reference: body.data.reference, amount, currency };
}
