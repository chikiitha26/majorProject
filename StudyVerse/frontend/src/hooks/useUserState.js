import { useState, useEffect, useRef, useCallback } from "react";
import { supabase } from "../supabaseClient";

/*
  Per-user state stored in Supabase (table: user_state) instead of the
  browser's localStorage, so it follows the account -- not the browser --
  and one user can never see another user's values.

      const [theme, setTheme, themeLoaded] = useUserState("theme", "light");

  `column` is a column of user_state (theme, settings, streak, focus_log,
  session_history). The returned [value, setValue] works like useState.
  The third item turns true once the saved value has been loaded.

  Row Level Security guarantees a user can only ever read/write their own row.
*/

const SAVE_DELAY_MS = 500;

// One shared copy of the user's row, so several hooks on a page make a
// single request. It is dropped whenever a different user signs in.
const store = { userId: null, row: null, promise: null };

function resetStore(userId) {
  store.userId = userId;
  store.row = null;
  store.promise = null;
}

supabase.auth.onAuthStateChange((_event, session) => {
  const id = session?.user?.id ?? null;
  if (id !== store.userId) resetStore(id);
});

function loadRow(userId) {
  if (store.userId !== userId) resetStore(userId);
  if (store.row) return Promise.resolve(store.row);

  if (!store.promise) {
    store.promise = supabase
      .from("user_state")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (error) throw error;
        store.row = data || {};
        return store.row;
      })
      .catch((error) => {
        store.promise = null;
        throw error;
      });
  }

  return store.promise;
}

const isPlainObject = (v) =>
  v !== null && typeof v === "object" && !Array.isArray(v);

export function useUserState(column, initialValue) {
  const [value, setValue] = useState(initialValue);
  const [loaded, setLoaded] = useState(false);

  const initialRef = useRef(initialValue);
  const userIdRef = useRef(null);
  const lastSavedRef = useRef(null); // JSON of what the DB already holds
  const timerRef = useRef(null);
  const latestRef = useRef(initialValue);
  const dirtyRef = useRef(false);

  const save = useCallback(
    async (next) => {
      const userId = userIdRef.current;
      if (!userId) return;

      const { error } = await supabase
        .from("user_state")
        .upsert({ user_id: userId, [column]: next }, { onConflict: "user_id" });

      if (error) {
        console.error(`Could not save "${column}":`, error.message);
        return;
      }

      lastSavedRef.current = JSON.stringify(next);
      if (latestRef.current === next) dirtyRef.current = false;
    },
    [column]
  );

  // ---- Load the saved value for the logged-in user ----
  useEffect(() => {
    let active = true;

    (async () => {
      const { data } = await supabase.auth.getSession();
      const userId = data?.session?.user?.id;
      if (!userId) return;

      userIdRef.current = userId;

      let applied = initialRef.current;

      try {
        const row = await loadRow(userId);
        const saved = row[column];

        if (saved !== null && saved !== undefined) {
          // Keep any default keys that were added after the value was saved
          applied =
            isPlainObject(saved) && isPlainObject(initialRef.current)
              ? { ...initialRef.current, ...saved }
              : saved;
        }
      } catch (error) {
        console.error(`Could not load "${column}":`, error.message);
      }

      if (!active) return;

      lastSavedRef.current = JSON.stringify(applied);
      latestRef.current = applied;
      setValue(applied);
      setLoaded(true);
    })();

    return () => {
      active = false;
    };
  }, [column]);

  // ---- Save (debounced) whenever the value changes ----
  useEffect(() => {
    if (!loaded) return;
    if (JSON.stringify(value) === lastSavedRef.current) return;

    latestRef.current = value;
    dirtyRef.current = true;

    if (store.row && store.userId === userIdRef.current) {
      store.row[column] = value; // keep the shared copy current
    }

    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => save(value), SAVE_DELAY_MS);

    return () => clearTimeout(timerRef.current);
  }, [value, loaded, column, save]);

  // ---- Don't lose a pending change if the page is left quickly ----
  useEffect(() => {
    return () => {
      if (dirtyRef.current) save(latestRef.current);
    };
  }, [save]);

  return [value, setValue, loaded];
}
