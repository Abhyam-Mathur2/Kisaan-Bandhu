import { useCallback, useEffect, useState } from "react";

export function useLiveResource(fetcher) {
  const [result, setResult] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let active = true;
    Promise.resolve()
      .then(fetcher)
      .then((data) => {
        if (active) {
          setResult({ fetcher, refreshKey, data, error: null });
        }
      })
      .catch((loadError) => {
        if (active) {
          setResult({
            fetcher,
            refreshKey,
            data: null,
            error: loadError.message || "Failed to load live data.",
          });
        }
      });

    return () => {
      active = false;
    };
  }, [fetcher, refreshKey]);

  const retry = useCallback(() => setRefreshKey((key) => key + 1), []);
  const isCurrent = result?.fetcher === fetcher && result.refreshKey === refreshKey;

  return {
    data: isCurrent ? result.data : null,
    isLoading: !isCurrent,
    error: isCurrent ? result.error : null,
    retry,
  };
}
