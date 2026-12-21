'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { subscribeDb } from '@/lib/api/mock/db';

/**
 * Lecture « API » : charge, puis se rafraîchit sans clignoter quand les données changent
 * (dans cet onglet ou dans un autre). Avec le vrai backend : WebSocket ou SSE.
 */
export function useApi<T>(key: string | null, fetcher: () => Promise<T>) {
  const [state, setState] = useState<{ key: string | null; data: T | null; error: string | null }>({ key: null, data: null, error: null });
  const fetcherRef = useRef(fetcher);
  const seq = useRef(0);
  useEffect(() => { fetcherRef.current = fetcher; });

  const reload = useCallback(() => {
    if (!key) return;
    const n = ++seq.current;
    fetcherRef.current().then(
      (data) => n === seq.current && setState({ key, data, error: null }),
      (e: Error) => n === seq.current && setState({ key, data: null, error: e.message }),
    );
  }, [key]);

  useEffect(() => { reload(); return subscribeDb(reload); }, [reload]);

  const fresh = state.key === key;
  return { data: fresh ? state.data : null, error: fresh ? state.error : null, loading: !!key && !fresh, reload };
}
