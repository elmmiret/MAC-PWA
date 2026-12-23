import { useEffect, type ReactNode } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';

// Avisos del Service Worker y del estado de la conexión:
//  - «Hi ha una versió nova»: la actualización está pendiente y el usuario decide
//    cuándo aplicarla (el Service Worker espera; no se cambia a escondidas).
//  - «Sense connexió»: el navegador no tiene red, así que los datos que se
//    muestran pueden estar desactualizados.
//  - «Es pot fer servir sense connexió»: aviso de que la aplicación ya está
//    cacheada y se puede abrir sin red.
export function PwaBanners() {
  const isOnline = useOnlineStatus();
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    offlineReady: [offlineReady, setOfflineReady],
    updateServiceWorker,
  } = useRegisterSW();

  // El aviso de «listo para usar sin conexión» se autoculta.
  useEffect(() => {
    if (!offlineReady) return undefined;

    const timeoutId = window.setTimeout(() => setOfflineReady(false), 6000);
    return () => window.clearTimeout(timeoutId);
  }, [offlineReady, setOfflineReady]);

  const avisos: ReactNode[] = [];

  if (needRefresh) {
    avisos.push(
      <div
        key="versio"
        role="status"
        aria-live="polite"
        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand-300 bg-brand-50 px-4 py-3 text-sm font-medium text-brand-900 shadow-sm"
      >
        <span>Hi ha una versió nova disponible.</span>
        <span className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setNeedRefresh(false)}
            className="min-h-11 rounded-xl px-3 text-sm font-semibold text-brand-700 transition-colors hover:bg-brand-100 focus-visible:ring-2 focus-visible:ring-accent-500"
          >
            Ara no
          </button>
          <button
            type="button"
            onClick={() => void updateServiceWorker(true)}
            className="min-h-11 rounded-xl bg-brand-500 px-4 text-sm font-semibold text-white shadow-md transition-colors hover:bg-brand-600 focus-visible:ring-2 focus-visible:ring-accent-500"
          >
            Actualitza ara
          </button>
        </span>
      </div>,
    );
  }

  if (!isOnline) {
    avisos.push(
      <div
        key="sense-connexio"
        role="status"
        aria-live="polite"
        className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900 shadow-sm"
      >
        No tens connexió: les dades que veus poden estar desactualitzades.
      </div>,
    );
  }

  if (offlineReady) {
    avisos.push(
      <div
        key="llest"
        role="status"
        aria-live="polite"
        className="rounded-xl border border-green-300 bg-green-50 px-4 py-3 text-sm font-medium text-green-900 shadow-sm"
      >
        L’aplicació ja es pot fer servir sense connexió.
      </div>,
    );
  }

  // Sin avisos no se reserva espacio: los banners van en el flujo para no tapar
  // el contenido de la página.
  if (avisos.length === 0) return null;

  return (
    <div className="mx-auto w-full max-w-6xl space-y-2 px-4 pt-4 md:px-6 lg:px-8">
      {avisos}
    </div>
  );
}
