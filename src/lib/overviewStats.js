// Figures for the dashboard Overview, worked out from the seller's real
// orders, products and reviews (see ordersApi, productsApi, reviewsApi).
// Pure functions: no fetching here.
//
// A "sale" is an order the seller can see (paid) that was not cancelled.
import { stockLevel } from './products';

const DAY = 24 * 60 * 60 * 1000;
const CURRENCY = 'GBP';

const timeOf = (value) => new Date(value).getTime();
const isSale = (order) => order.status !== 'cancelled';
const total = (orders) => orders.reduce((sum, order) => sum + order.amount, 0);

function percentChange(recent, previous) {
  if (previous === 0) return recent > 0 ? 100 : 0;
  return Math.round(((recent - previous) / Math.abs(previous)) * 1000) / 10;
}

function between(items, from, to, field) {
  return items.filter((item) => {
    const at = timeOf(item[field]);
    return at >= from && at < to;
  });
}

function startOfToday(now) {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
}

/** [start, end) of the current window and of the window before it. */
function windows(period, now) {
  const end = now.getTime();
  const start = period === 'today' ? startOfToday(now) : end - (period === 'week' ? 7 : 30) * DAY;
  const length = period === 'today' ? DAY : end - start;
  return { start, end, previousStart: start - length };
}

function averageRating(reviews) {
  if (reviews.length === 0) return null;
  return Math.round((reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length) * 10) / 10;
}

/** The four stat cards for 'today' | 'week' | 'month'. */
export function overviewStats(period, { orders, products, reviews }, now = new Date()) {
  const { start, end, previousStart } = windows(period, now);
  const sales = orders.filter(isSale);
  const current = between(sales, start, end, 'createdAt');
  const previous = between(sales, previousStart, start, 'createdAt');

  const rating = averageRating(reviews);
  const ratingBefore = averageRating(reviews.filter((review) => timeOf(review.postedAt) < start));

  return {
    sales: { amount: total(current), currency: CURRENCY, delta: percentChange(total(current), total(previous)) },
    orders: { count: current.length, delta: percentChange(current.length, previous.length) },
    products: {
      count: products.filter((product) => product.status === 'active').length,
      newCount: products.filter((product) => timeOf(`${product.dateAdded}T00:00:00`) >= start).length,
    },
    rating: {
      value: rating ?? 0,
      delta: rating != null && ratingBefore != null ? Math.round((rating - ratingBefore) * 10) / 10 : 0,
    },
  };
}

function series(sales, buckets, previousTotal) {
  const points = buckets.map(({ label }) => ({ label, value: 0 }));
  sales.forEach((order) => {
    const at = timeOf(order.createdAt);
    const index = buckets.findIndex((bucket) => at >= bucket.from && at < bucket.to);
    if (index >= 0) points[index].value += order.amount;
  });
  const sum = points.reduce((acc, point) => acc + point.value, 0);
  return { total: sum, currency: CURRENCY, delta: percentChange(sum, previousTotal), points };
}

/** Sales chart data for today (4-hour slots), 7 days, 30 days and 12 months. */
export function salesSeries(orders, now = new Date()) {
  const sales = orders.filter(isSale);
  const today = startOfToday(now);
  const sumBetween = (from, to) => total(between(sales, from, to, 'createdAt'));
  const dayLabel = (time) => new Date(time).toLocaleDateString('en-GB', { weekday: 'short' });
  const dateLabel = (time) => new Date(time).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  const hourLabel = (hour) => (hour === 0 ? '12am' : hour === 12 ? '12pm' : hour < 12 ? `${hour}am` : `${hour - 12}pm`);

  const hours = Array.from({ length: 6 }, (_, i) => ({
    label: hourLabel(i * 4), from: today + i * 4 * 60 * 60 * 1000, to: today + (i + 1) * 4 * 60 * 60 * 1000,
  }));
  const days = Array.from({ length: 7 }, (_, i) => {
    const from = today - (6 - i) * DAY;
    return { label: dayLabel(from), from, to: from + DAY };
  });
  const monthStart = today - 29 * DAY;
  const thirds = Array.from({ length: 10 }, (_, i) => {
    const from = monthStart + i * 3 * DAY;
    return { label: dateLabel(from), from, to: from + 3 * DAY };
  });
  const months = Array.from({ length: 12 }, (_, i) => {
    const first = new Date(now.getFullYear(), now.getMonth() - (11 - i), 1);
    const next = new Date(now.getFullYear(), now.getMonth() - (10 - i), 1);
    return { label: first.toLocaleDateString('en-GB', { month: 'short' }), from: first.getTime(), to: next.getTime() };
  });
  const yearStart = months[0].from;

  return {
    today: series(sales, hours, sumBetween(today - DAY, today)),
    week: series(sales, days, sumBetween(days[0].from - 7 * DAY, days[0].from)),
    month: series(sales, thirds, sumBetween(monthStart - 30 * DAY, monthStart)),
    year: series(sales, months, sumBetween(new Date(now.getFullYear() - 1, now.getMonth() - 11, 1).getTime(), yearStart)),
  };
}

/**
 * Store performance bars. There are no seller targets yet, so each bar shows
 * a share of something real:
 *   listed       – active products out of all products
 *   sold         – units sold out of units ordered (cancellations lower it)
 *   averageOrder – average order out of the largest order
 *   rating       – out of 5
 */
export function storePerformance({ orders, products, reviews }) {
  const sales = orders.filter(isSale);
  const units = (list) => list.reduce(
    (sum, order) => sum + order.details.lines.reduce((acc, line) => acc + line.quantity, 0), 0,
  );
  const sold = units(sales);
  const largest = sales.reduce((max, order) => Math.max(max, order.amount), 0);
  const listed = products.filter((product) => product.status === 'active').length;

  return {
    listed: { value: listed, target: Math.max(1, products.length) },
    sold: { value: sold, target: Math.max(1, units(orders)) },
    averageOrder: {
      amount: sales.length ? Math.round((total(sales) / sales.length) * 100) / 100 : 0,
      currency: CURRENCY,
      target: Math.max(1, largest),
    },
    rating: { value: averageRating(reviews) ?? 0 },
  };
}

/** Best sellers by units sold, from order lines, joined to current products. */
export function topProducts({ orders, products }, limit = 3) {
  const byProduct = new Map();
  orders.filter(isSale).forEach((order) => {
    order.details.lines.forEach((line) => {
      const key = line.productId ?? line.name;
      const entry = byProduct.get(key) ?? { id: key, name: line.name, sold: 0, revenue: 0 };
      entry.sold += line.quantity;
      entry.revenue += line.total;
      byProduct.set(key, entry);
    });
  });
  return [...byProduct.values()]
    .sort((a, b) => b.sold - a.sold)
    .slice(0, limit)
    .map((entry) => {
      const product = products.find((item) => item.id === entry.id);
      return {
        ...entry,
        id: String(entry.id),
        name: product?.name ?? entry.name,
        currency: product?.currency ?? CURRENCY,
        stock: product ? stockLevel(product) : 'out',
        imageUrl: product?.imageUrl ?? null,
      };
    });
}

