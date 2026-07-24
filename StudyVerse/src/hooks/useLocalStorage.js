import { useState, useCallback } from "react";

/* Small localStorage-backed state hook. Falls back to in-memory state
   only if localStorage throws (e.g. private browsing / disabled storage). */
export function useLocalStorage(key, initialValue) {
  const [value, setValue] = useState(() => {
    try {
      const stored = window.localStorage.getItem(key);
      return stored !== null ? JSON.parse(stored) : initialValue;
    } catch (e) {
      return initialValue;
    }
  });

  const setAndStore = useCallback(
    (next) => {
      setValue((prev) => {
        const resolved = typeof next === "function" ? next(prev) : next;
        try {
          window.localStorage.setItem(key, JSON.stringify(resolved));
        } catch (e) {
          // Ignore storage failures — state still updates for this session.
        }
        return resolved;
      });
    },
    [key]
  );

  return [value, setAndStore];
}