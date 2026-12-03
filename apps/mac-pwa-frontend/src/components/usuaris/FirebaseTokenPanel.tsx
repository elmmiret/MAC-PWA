import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getFirebaseToken } from '../../lib/api';
import { LoadingSkeleton, QueryError } from '../ui/QueryFeedback';

interface FirebaseTokenPanelProps {
  userId: string;
}

export function FirebaseTokenPanel({ userId }: FirebaseTokenPanelProps) {
  const [copyStatus, setCopyStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const tokenQuery = useQuery({
    queryKey: ['firebase-id-token', userId],
    queryFn: async () => {
      const token = await getFirebaseToken();
      if (!token) throw new Error('No hi ha cap sessió de Firebase activa.');
      return token;
    },
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });

  async function copyToken() {
    if (!tokenQuery.data) return;
    try {
      await navigator.clipboard.writeText(tokenQuery.data);
      setCopyStatus('success');
    } catch {
      setCopyStatus('error');
    }
  }

  return (
    <section aria-labelledby="firebase-token-title" className="rounded-2xl border border-accent-300 bg-accent-50 p-5">
      <h2 id="firebase-token-title" className="text-lg font-semibold text-brand-800">Token per a proves del backend</h2>
      <p className="mt-2 text-sm leading-6 text-brand-800">
        Aquest token dona accés al teu compte. Comparteix-lo només amb eines de prova confiables i no el publiquis.
      </p>

      <div className="mt-4">
        {tokenQuery.isLoading ? <LoadingSkeleton rows={1} label="Obtenint el token de Firebase…" /> : null}
        {tokenQuery.isError ? (
          <QueryError
            message="No s’ha pogut obtenir el token. Torna-ho a provar."
            onRetry={() => void tokenQuery.refetch()}
            isRetrying={tokenQuery.isRefetching}
          />
        ) : null}
        {tokenQuery.data ? (
          <>
            <label htmlFor="firebase-id-token" className="mb-2 block text-sm font-medium text-brand-800">ID token de Firebase</label>
            <textarea
              id="firebase-id-token"
              name="firebaseIdToken"
              readOnly
              rows={4}
              value={tokenQuery.data}
              spellCheck={false}
              autoComplete="off"
              onFocus={(event) => event.currentTarget.select()}
              className="w-full resize-y rounded-xl border border-accent-400 bg-surface p-3 font-mono text-xs leading-5 text-text"
            />
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => void copyToken()}
                className="min-h-11 rounded-xl bg-brand-500 px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-600"
              >
                Copia el token
              </button>
              <span aria-live="polite" className={`text-sm ${copyStatus === 'error' ? 'text-red-800' : 'text-green-900'}`}>
                {copyStatus === 'success' ? 'Token copiat al porta-retalls.' : null}
                {copyStatus === 'error' ? 'No s’ha pogut copiar. Selecciona el token i copia’l manualment.' : null}
              </span>
            </div>
          </>
        ) : null}
      </div>
    </section>
  );
}
