// The seller's money, from Supabase: `wallet_transactions` (sales, fees,
// refunds and payouts for their store) and `withdrawal_accounts` (where
// payouts go). Every row is written on the server; the browser only reads.
//
// Balances are derived from the transactions:
//   in escrow (pending) = sales still held, status 'pending'
//   available           = everything completed, minus payouts in progress
// SECURITY: moving money is never decided in the browser. requestWithdrawal()
// will call a server function that re-checks the balance and account; until
// payouts are built it refuses.
import { localIsoDate } from './format';
import { createUserCache, myStoreId } from './userCache';

const DAY = 24 * 60 * 60 * 1000;

/** Promised payout time shown to sellers. A business setting; confirm before launch. */
export const PAYOUT_SPEED_HOURS = 24;

export const MIN_WITHDRAWAL = 1000;

const NO_ACCOUNT = { bank: '', holder: '', last4: '', verified: false, missing: true };

function mapTransaction(row) {
  return {
    id: `TXN-${row.txn_number}`,
    uuid: row.id,
    type: row.type,
    amount: Number(row.amount ?? 0),
    currency: row.currency ?? 'GBP',
    status: row.status,
    orderId: row.orders?.order_number != null ? `ORD-${row.orders.order_number}` : null,
    note: row.note ?? null,
    date: String(row.created_at).slice(0, 10),
    createdAt: row.created_at,
  };
}

const sum = (list) => list.reduce((total, txn) => total + txn.amount, 0);

function percentChange(recent, previous) {
  if (previous === 0) return recent > 0 ? 100 : 0;
  return ((recent - previous) / Math.abs(previous)) * 100;
}

function inLast(txns, fromDays, toDays, now) {
  return txns.filter((txn) => {
    const at = new Date(txn.createdAt).getTime();
    return at >= now - fromDays * DAY && at < now - toDays * DAY;
  });
}

function buildBalances(txns, now = Date.now()) {
  const completed = txns.filter((txn) => txn.status === 'completed');
  const payoutsInProgress = txns.filter((txn) => txn.type === 'payout' && txn.status === 'pending');
  const held = txns.filter((txn) => txn.type === 'sale' && txn.status === 'pending');
  const sales = txns.filter((txn) => txn.type === 'sale' && txn.status !== 'failed');
  const payouts = txns.filter((txn) => txn.type === 'payout' && txn.status !== 'failed');

  const salesRecent = sum(inLast(sales, 30, 0, now));
  const salesPrevious = sum(inLast(sales, 60, 30, now));
  const payoutsRecent = -sum(inLast(payouts, 30, 0, now));
  const payoutsPrevious = -sum(inLast(payouts, 60, 30, now));

  return {
    currency: 'GBP',
    available: { amount: sum(completed) + sum(payoutsInProgress), delta: 0 },
    pending: { amount: sum(held), delta: 0 },
    earnings: { amount: salesRecent, delta: percentChange(salesRecent, salesPrevious) },
    withdrawals: { amount: payoutsRecent, delta: percentChange(payoutsRecent, payoutsPrevious) },
  };
}

// Sales grouped for the earnings chart: today in 2-hour slots, the last 7
// days, the last 4 weeks, and the last 6 months.
function buildEarningsSeries(txns, now = new Date()) {
  const sales = txns.filter((txn) => txn.type === 'sale' && txn.status !== 'failed');
  const bucket = (points, pick) => {
    sales.forEach((txn) => {
      const index = pick(new Date(txn.createdAt));
      if (index >= 0 && index < points.length) points[index].value += txn.amount;
    });
    return { total: points.reduce((total, point) => total + point.value, 0), currency: 'GBP', points };
  };
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const dayLabel = (date) => date.toLocaleDateString('en-GB', { weekday: 'short' });
  const monthLabel = (date) => date.toLocaleDateString('en-GB', { month: 'short' });

  const today = Array.from({ length: 6 }, (_, i) => {
    const hour = 8 + i * 2;
    return { label: hour === 12 ? '12pm' : hour < 12 ? `${hour}am` : `${hour - 12}pm`, value: 0 };
  });
  const week = Array.from({ length: 7 }, (_, i) => ({
    label: dayLabel(new Date(startOfDay.getTime() - (6 - i) * DAY)), value: 0,
  }));
  const month = Array.from({ length: 4 }, (_, i) => ({ label: `Week ${i + 1}`, value: 0 }));
  const year = Array.from({ length: 6 }, (_, i) => ({
    label: monthLabel(new Date(now.getFullYear(), now.getMonth() - (5 - i), 1)), value: 0,
  }));

  return {
    today: bucket(today, (date) => (date >= startOfDay ? Math.min(5, Math.max(0, Math.floor((date.getHours() - 8) / 2))) : -1)),
    week: bucket(week, (date) => 6 - Math.floor((startOfDay.getTime() - new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()) / DAY)),
    month: bucket(month, (date) => 3 - Math.floor((now.getTime() - date.getTime()) / (7 * DAY))),
    year: bucket(year, (date) => 5 - ((now.getFullYear() - date.getFullYear()) * 12 + (now.getMonth() - date.getMonth()))),
  };
}

const cache = createUserCache({
  initial: { transactions: [], account: NO_ACCOUNT },
  async load(supabase, session) {
    const storeId = await myStoreId(supabase, session);
    if (!storeId) return { transactions: [], account: NO_ACCOUNT };
    const [txnRes, accountRes] = await Promise.all([
      supabase
        .from('wallet_transactions')
        .select('id, txn_number, type, amount, currency, status, note, created_at, orders(order_number)')
        .eq('store_id', storeId)
        .order('created_at', { ascending: false }),
      supabase.from('withdrawal_accounts').select('bank, holder, last4, verified').eq('store_id', storeId).maybeSingle(),
    ]);
    if (txnRes.error) throw txnRes.error;
    if (accountRes.error) throw accountRes.error;
    return {
      transactions: (txnRes.data ?? []).map(mapTransaction),
      account: accountRes.data ? { ...accountRes.data, missing: false } : NO_ACCOUNT,
    };
  },
});

export function useTransactions() {
  return cache.useState().data.transactions;
}

/** 'loading' | 'ready' | 'error' */
export function usePaymentsStatus() {
  return cache.useState().status;
}

export function useBalances() {
  return buildBalances(cache.useState().data.transactions);
}

export function useEarningsSeries() {
  return buildEarningsSeries(cache.useState().data.transactions);
}

/** The next payout (the available balance) and the account it goes to. */
export function useWithdrawal() {
  const { transactions, account } = cache.useState().data;
  const { available, currency } = buildBalances(transactions);
  return {
    nextAmount: Math.max(0, available.amount),
    currency,
    estimatedDate: localIsoDate(new Date(Date.now() + PAYOUT_SPEED_HOURS * 60 * 60 * 1000)),
    account,
  };
}

/**
 * Requests a payout. Payouts need the payment provider and a server function
 * that re-checks the balance, so this refuses until they exist.
 * Resolves to { data, error }.
 */
export async function requestWithdrawal() {
  return { data: null, error: new Error('Payouts are not available yet.') };
}
