// Starts a Paystack payment for one store's items in the buyer's cart.
//
// The browser only says which store and where to deliver. The `place-order`
// Edge Function must read the buyer from the JWT, read prices and stock from
// the database, create the order in a pending-payment state, initialise a
// Paystack transaction with the secret key (amount in the lowest currency
// unit) and a server-chosen callback URL, and return its authorization URL.
// The order is only marked paid by the Paystack webhook, never by this page.
import { requireSupabase } from './supabaseClient';

export const CHECKOUT_ENABLED = import.meta.env.VITE_CHECKOUT_ENABLED === 'true';

/**
 * Resolves to { authorizationUrl, reference } or throws.
 */
export async function startCheckout({ storeId, delivery }) {
  const { data, error } = await requireSupabase().functions.invoke('place-order', {
    body: { storeId, delivery },
  });
  if (error) throw error;
  if (!data?.authorizationUrl) throw new Error('No payment link returned.');
  return data;
}
