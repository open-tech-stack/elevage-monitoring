'use client';
import { useCallback, useState } from 'react';
import { useToast } from '@/context/ToastContext';

/** Exécute une écriture : état « en cours », message de succès ou d'erreur. Renvoie true si réussi. */
export function useAction() {
  const toast = useToast();
  const [pending, setPending] = useState(false);
  const run = useCallback(async <T,>(action: () => Promise<T>, success?: string): Promise<T | undefined> => {
    setPending(true);
    try {
      const result = await action();
      if (success) toast(success);
      return result ?? (true as T);
    } catch (e) {
      toast((e as Error).message, 'error');
      return undefined;
    } finally {
      setPending(false);
    }
  }, [toast]);
  return { run, pending };
}
