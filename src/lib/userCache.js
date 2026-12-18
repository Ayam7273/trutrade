// A per-tab cache of data that belongs to the signed-in user, shared by every
// component that reads it. Sign-out does not reload the page, so the cache is
// dropped and reloaded when a different account signs in, and results from a
// load that started for the previous user are discarded.
import { useEffect, useSyncExternalStore } from 'react';
import { requireSupabase } from './supabaseClient';

/**
 * `load(supabase, session)` resolves to the data for that session (session may
 * be null). `initial` is the data shown while loading and after an error.
 */
export function createUserCache({ initial, load }) {
  let state = { status: 'loading', data: initial };
  let started = false;
  let loadedFor; // user id the data belongs to; undefined until a load reads the session
  let generation = 0;
  let authWatched = false;
  const listeners = new Set();

  function setState(next) {
    state = next;
    listeners.forEach((listener) => listener());
  }

  async function run() {
    const gen = generation;
    try {
      const supabase = requireSupabase();
      const { data: { session } } = await supabase.auth.getSession();
      if (gen !== generation) return;
      loadedFor = session?.user.id ?? null;
      const data = await load(supabase, session);
      if (gen !== generation) return;
      setState({ status: 'ready', data });
    } catch {
      if (gen === generation) setState({ status: 'error', data: initial });
    }
  }

  function watchAuth() {
    if (authWatched) return;
    authWatched = true;
    try {
      requireSupabase().auth.onAuthStateChange((_event, session) => {
        const userId = session?.user.id ?? null;
        if (!started || loadedFor === undefined || userId === loadedFor) return;
        generation += 1;
        started = false;
        loadedFor = undefined;
        setState({ status: 'loading', data: initial });
        // Supabase advises against querying inside this callback.
        if (listeners.size > 0) setTimeout(ensureLoaded, 0);
      });
    } catch {
      // Supabase is not configured; run() reports the error.
    }
  }

  function ensureLoaded() {
    watchAuth();
    if (started) return;
    started = true;
    run();
  }

  function subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  const getState = () => state;

  return {
    /** Re-renders with { status: 'loading' | 'ready' | 'error', data }. */
    useState() {
      const snapshot = useSyncExternalStore(subscribe, getState);
      useEffect(() => {
        ensureLoaded();
      }, []);
      return snapshot;
    },
    /** Loads again from the database, keeping the current data on screen meanwhile. */
    refresh() {
      if (!started) {
        ensureLoaded();
        return Promise.resolve();
      }
      return run();
    },
    /** Applies an optimistic change: update(data) returns the new data. */
    update(change) {
      setState({ ...state, data: change(state.data) });
    },
    getData: () => state.data,
  };
}

/** The signed-in seller's store id, or null if they have none yet. */
export async function myStoreId(supabase, session) {
  if (!session) return null;
  const { data, error } = await supabase.from('stores').select('id').eq('owner_id', session.user.id).maybeSingle();
  if (error) throw error;
  return data?.id ?? null;
}
