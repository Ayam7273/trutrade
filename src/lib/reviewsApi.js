// Customer reviews of the signed-in seller's store, from the Supabase `reviews`
// table. Buyers write reviews (RLS: only for their own delivered orders); the
// seller can only set `reply_body`, and only once their account is verified.
import { requireSupabase } from './supabaseClient';
import { createUserCache, myStoreId } from './userCache';

function mapReview(row) {
  return {
    id: row.id,
    displayId: row.review_number != null ? `REV-${row.review_number}` : row.id,
    author: row.author_name ?? '',
    rating: Number(row.rating ?? 0),
    product: row.product_name ?? '',
    body: row.body ?? '',
    postedAt: row.created_at,
    reply: row.reply_body ? { body: row.reply_body, postedAt: row.replied_at ?? row.created_at } : null,
  };
}

const cache = createUserCache({
  initial: [],
  async load(supabase, session) {
    const storeId = await myStoreId(supabase, session);
    if (!storeId) return [];
    const { data, error } = await supabase
      .from('reviews')
      .select('id, review_number, author_name, rating, product_name, body, reply_body, replied_at, created_at')
      .eq('store_id', storeId)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return (data ?? []).map(mapReview);
  },
});

/** All reviews for the seller's store, newest first. */
export function useReviews() {
  return cache.useState().data;
}

/** 'loading' | 'ready' | 'error' */
export function useReviewsStatus() {
  return cache.useState().status;
}

/**
 * Change over the last 30 days, for the stat cards: how many reviews (and
 * five- and four-star reviews) arrived, and how much they moved the average.
 */
export function reviewTrend(reviews, now = Date.now()) {
  const since = now - 30 * 24 * 60 * 60 * 1000;
  const recent = reviews.filter((review) => new Date(review.postedAt).getTime() >= since);
  const older = reviews.filter((review) => new Date(review.postedAt).getTime() < since);
  const average = (list) => (list.length ? list.reduce((sum, r) => sum + r.rating, 0) / list.length : 0);
  return {
    rating: older.length && recent.length ? average(reviews) - average(older) : 0,
    total: recent.length,
    five: recent.filter((review) => review.rating === 5).length,
    four: recent.filter((review) => review.rating === 4).length,
  };
}

/**
 * Saves the seller's public reply to a review. Resolves to { data, error }.
 */
export async function replyToReview(reviewId, body) {
  const { data, error } = await requireSupabase()
    .from('reviews')
    .update({ reply_body: body })
    .eq('id', reviewId)
    .select('reply_body, replied_at')
    .maybeSingle();
  if (error) return { data: null, error };
  // No row back means RLS refused the update (for example, an unverified seller).
  if (!data) return { data: null, error: new Error('Reply was not saved') };

  const reply = { body: data.reply_body, postedAt: data.replied_at };
  cache.update((reviews) => reviews.map((review) => (review.id === reviewId ? { ...review, reply } : review)));
  return { data: reply, error: null };
}
