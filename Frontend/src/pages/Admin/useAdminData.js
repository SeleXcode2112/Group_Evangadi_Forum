/**
 * Hooks shared by the Admin Console tabs.
 */
import { useCallback, useEffect, useState } from "react";
import { getAdminErrorMessage } from "../../services/admin/admin.service.js";

/** Debounces a fast-changing value (search boxes). */
export function useDebouncedValue(value, delay = 350) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);
  return debounced;
}

/**
 * Loads data with `fetcher` (a useCallback-memoized async function) and
 * re-runs whenever the fetcher changes (i.e. its filters changed).
 * State is only set after the request settles, and stale responses are
 * ignored, so fast filter changes never show the wrong page.
 *
 * @returns {{ data, error, loading, reload: () => void, setData: (fn) => void }}
 */
export function useAdminData(fetcher, fallbackError = "Could not load data.") {
  const [reloadToken, setReloadToken] = useState(0);
  const [state, setState] = useState({
    data: null,
    error: "",
    fetcher: null,
    token: -1,
  });

  useEffect(() => {
    let cancelled = false;
    fetcher().then(
      (data) => {
        if (!cancelled) setState({ data, error: "", fetcher, token: reloadToken });
      },
      (error) => {
        if (!cancelled) {
          setState((prev) => ({
            data: prev.data,
            error: getAdminErrorMessage(error, fallbackError),
            fetcher,
            token: reloadToken,
          }));
        }
      },
    );
    return () => {
      cancelled = true;
    };
  }, [fetcher, reloadToken, fallbackError]);

  const reload = useCallback(() => setReloadToken((t) => t + 1), []);
  const setData = useCallback(
    (update) => setState((prev) => ({ ...prev, data: update(prev.data) })),
    [],
  );

  return {
    data: state.data,
    error: state.error,
    loading: state.fetcher !== fetcher || state.token !== reloadToken,
    reload,
    setData,
  };
}
