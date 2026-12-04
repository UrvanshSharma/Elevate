import { useEffect, useState } from 'react';

export function useDashboardFeed(path) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let timer;
    async function load() {
      let delay = 60_000;
      try {
        const response = await fetch(path, { signal: controller.signal });
        if (!response.ok) throw new Error('Feed unavailable');
        const result = await response.json();
        if (controller.signal.aborted) return;
        setData(result);
        setError(false);
        if (result.refreshing) delay = 5_000;
      } catch {
        if (!controller.signal.aborted) setError(true);
      }
      if (!controller.signal.aborted) timer = setTimeout(load, delay);
    }
    load();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [path, attempt]);

  return { data, error, retry: () => setAttempt(value => value + 1) };
}
