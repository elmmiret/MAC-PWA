import { useEffect, useState } from 'react';

// Indica si el navegador tiene conexión a internet. Se actualiza con los
// eventos 'online' y 'offline' del navegador.
export function useOnlineStatus(): boolean {
  const [isOnline, setIsOnline] = useState(() => navigator.onLine);

  useEffect(() => {
    const goOnline = () => setIsOnline(true);
    const goOffline = () => setIsOnline(false);

    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);

    // Al volver a la pestaña, el estado puede haber cambiado (por ejemplo, el
    // portátil ha pasado a modo avión sin disparar el evento).
    const sync = () => setIsOnline(navigator.onLine);
    window.addEventListener('focus', sync);

    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
      window.removeEventListener('focus', sync);
    };
  }, []);

  return isOnline;
}
