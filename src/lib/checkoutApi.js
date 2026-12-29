// Checkout with Paystack, through Supabase Edge Functions
// (supabase/functions/place-order and verify-payment).
//
// The browser only says which store and where to deliver. place-order reads
// the buyer from the JWT and prices and stock from the database, creates an
// unpaid order, starts a Paystack payment and returns its authorization URL.
// The order is marked paid only after Paystack's API confirms the payment,
// by the webhook or by verify-payment, never by this page.
import { requireSupabase } from './supabaseClient';

export const CHECKOUT_ENABLED = import.meta.env.VITE_CHECKOUT_ENABLED === 'true';

/** Reads the { error: code } body an Edge Function returned with a non-2xx status. */
async function errorCode(error) {
  try {
    const body = await error?.context?.json();
    return typeof body?.error === 'string' ? body.error : null;
  } catch {
    return null;
  }
}

async function invoke(name, body) {
  const { data, error } = await requireSupabase().functions.invoke(name, { body });
  if (error) {
    const failure = new Error(`${name} failed`);
    failure.code = await errorCode(error);
    throw failure;
  }
  return data;
}

/**
 * Resolves to { authorizationUrl, reference, orderNumber }. Throws an Error
 * whose `code` is one of: empty_cart, unavailable, store_unavailable,
 * invalid_delivery, buyer_only, or null for anything else.
 */
export async function startCheckout({ storeId, delivery }) {
  const data = await invoke('place-order', { storeId, delivery });
  if (!data?.authorizationUrl) throw new Error('No payment link returned.');
  return data;
}

/**
 * Asks the server whether the payment for `reference` went through.
 * Resolves to { status, orderNumber }, status being one of
 * paid | pending | not_paid | review | refunded.
 */
export async function verifyPayment(reference) {
  return invoke('verify-payment', { reference });
}
