import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from 'firebase/auth';
import { useQueryClient } from '@tanstack/react-query';
import { firebaseAuth, googleProvider } from '../firebase';
import { ApiError, apiPost } from '../lib/api';
import { AuthContext, type AuthUser } from './auth-context';

// Espera entre reintents quan el backend no respon.
const RETRY_MS = 2000;

// Nombre màxim de reintents seguits per error transitori (xarxa o servidor).
const MAX_REINTENTS = 3;

/**
 * Detecta si la pàgina actual és el retorn del redireccionament de Google.
 *
 * El SDK llegeix l'`eventId` de la URL per recuperar la credencial. Si l'app
 * navegués a una altra ruta (per exemple a /login) abans deixo, React
 * Router esborraria els paràmetres i el resultat es perdria.
 */
function detectRedirectParams(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.has('eventId') || params.has('apiKey') || params.has('__firebase_auth_hash');
}

/**
 * Errors de Firebase que NO s'han de convertir en un redireccionament: l'usuari
 * ha tancat la finestra emergent ell mateix.
 */
const POPUP_CANCELLAT = ['auth/popup-closed-by-user', 'auth/cancelled-popup-request'];

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const activeFirebaseUid = useRef<string | null>(null);
  const retryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reintents = useRef(0);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Cert de l'usuari que acaba de tornar del redireccionament de Google. Mentre
  // és cert, l'aplicació no navega enlloc: el resultat del redirect encara s'ha
  // de llegir de la URL i una ruta nova esborraria els seus paràmetres.
  const [isCompletingRedirect, setIsCompletingRedirect] = useState(() => detectRedirectParams());
  // Quan la finestra emergent de Google es tanca sola, es ofereix el
  // redireccionament: així l'usuari sempre té una manera d'entrar.
  const [showRedirectOption, setShowRedirectOption] = useState(false);

  useEffect(() => {
    // Intercanvia el token de Firebase per les dades de l'usuari del backend.
    //
    // La sessió ha de sobreviure a una recàrrega de la pàgina: només es tanca
    // quan el servidor rebutja el token (401). Un error transitori (xarxa o
    // servidor caigut) no desconnecta l'usuari: es torna a provar i, si no hi
    // ha sortida, l'error es mostra a la pantalla d'inici de sessió amb la
    // sessió de Firebase intacta.
    async function sincronitza(firebaseUser: User): Promise<void> {
      setIsLoading(true);

      try {
        // getIdToken() sense forçar: reutilitza el token que ja té el SDK i
        // només el refresca si ha caducat. Forçar-lo faria dependre
        // l'inici de sessió de la xarxa en cada recàrrega.
        const token = await firebaseUser.getIdToken();
        const loggedUser = await apiPost<AuthUser>('/auth/google', { firebaseToken: token });

        setUser(loggedUser);
        setError(null);
        reintents.current = 0;
        setIsLoading(false);
        setIsSigningIn(false);
      } catch (reason) {
        // Un 401 vol dir que el servidor no accepta el token: la sessió s'ha de
        // tancar. Qualsevol altre error és transitori i no ha de desconnectar.
        const invalida = reason instanceof ApiError && reason.status === 401;

        if (invalida) {
          await signOut(firebaseAuth).catch(() => undefined);
          setUser(null);
          reintents.current = 0;
          setIsLoading(false);
          setIsSigningIn(false);
        } else {
          reintents.current += 1;
          setError(reason instanceof Error ? reason.message : 'Error d\'autenticació.');

          if (reintents.current <= MAX_REINTENTS) {
            // Es torna a provar d'aquí a uns segons. Mentre hi ha un reintent
            // programat, la pantalla segueix mostrant «Comprovant la sessió…».
            retryTimer.current = setTimeout(() => {
              retryTimer.current = null;
              void sincronitza(firebaseUser);
            }, RETRY_MS);
            return;
          }

          setIsLoading(false);
          setIsSigningIn(false);
        }
      }
    }

    // Si l'usuari ve del redireccionament de Google, el resultat s'ha de
    // completar. Sense aquesta crida el SDK no acaba el procés i la sessió no
    // s'estableix.
    void getRedirectResult(firebaseAuth)
      .then((result) => {
        // Un resultat correcte deixa la pàgina en marxa; el canvi d'estat de
        // l'usuari el recull el listener de sota.
        if (result) setError(null);
      })
      .catch((reason: unknown) => {
        // L'usuari ha cancel·lat o Google ha rebutjat l'accés.
        setError(reason instanceof Error ? reason.message : 'No s\'ha pogut iniciar sessió.');
        setIsSigningIn(false);
      })
      .finally(() => {
        // El resultat ja s'ha processat: l'aplicació ja pot navegar.
        setIsCompletingRedirect(false);
      });

    const unsubscribe = onAuthStateChanged(firebaseAuth, (firebaseUser) => {
      const nextUid = firebaseUser?.uid ?? null;
      if (activeFirebaseUid.current !== nextUid) {
        activeFirebaseUid.current = nextUid;
        queryClient.clear();
      }

      if (!firebaseUser) {
        if (retryTimer.current) {
          clearTimeout(retryTimer.current);
          retryTimer.current = null;
        }
        reintents.current = 0;
        setUser(null);
        setIsLoading(false);
        return;
      }

      void sincronitza(firebaseUser);
    });

    return () => {
      unsubscribe();
      if (retryTimer.current) {
        clearTimeout(retryTimer.current);
        retryTimer.current = null;
      }
    };
  }, [queryClient]);

  const loginWithGoogle = useCallback(async () => {
    setError(null);
    setIsSigningIn(true);

    try {
      // Finestra emergent i, si el navegador no la deixa obrir, redireccionament.
      //
      // El popup és l'experiència millor (no carrega l'aplicació de nou), però
      // no funciona en mode standalone de la PWA instal·lada, ni amb el
      // bloqueig de finestres del navegador (Firefox amb protecció de
      // rastreig, extensions, iFrames sense 'allow-popups'). En aquests casos
      // es fa el redireccionament, que funciona a tot arreu.
      await signInWithPopup(firebaseAuth, googleProvider);
    } catch (reason) {
      const code = typeof reason === 'object' && reason !== null && 'code' in reason
        ? String((reason as { code?: unknown }).code ?? '')
        : '';

      // Qualsevol altre error (el navegador no deixa obrir la finestra, una
      // politíctica de privacitat, una extensió…) es resol amb el
      // redireccionament, que no depèn de cap finestra emergent.
      if (POPUP_CANCELLAT.includes(code)) {
        setShowRedirectOption(true);
        setError("La finestra de Google s'ha tancat. Pots continuar en aquesta pestanya.");
        setIsSigningIn(false);
        return;
      }

      try {
        await signInWithRedirect(firebaseAuth, googleProvider);
      } catch (redirectReason) {
        await signOut(firebaseAuth).catch(() => undefined);
        setUser(null);
        setError(redirectReason instanceof Error ? redirectReason.message : 'No s\'ha pogut iniciar sessió.');
        setIsSigningIn(false);
      }

      await signOut(firebaseAuth).catch(() => undefined);
      setUser(null);
      setError(reason instanceof Error ? reason.message : 'No s\'ha pogut iniciar sessió.');
      setIsSigningIn(false);
    }
  }, []);

  const loginWithGoogleRedirect = useCallback(async () => {
    setError(null);
    setShowRedirectOption(false);
    setIsSigningIn(true);

    try {
      await signInWithRedirect(firebaseAuth, googleProvider);
    } catch (reason) {
      await signOut(firebaseAuth).catch(() => undefined);
      setUser(null);
      setError(reason instanceof Error ? reason.message : 'No s\'ha pogut iniciar sessió.');
      setIsSigningIn(false);
    }
  }, []);

  const logout = useCallback(async () => {
    await signOut(firebaseAuth);
    queryClient.clear();
    setUser(null);
    setError(null);
  }, [queryClient]);

  const clearError = useCallback(() => setError(null), []);

  const isAdmin = user?.admin === true;
  const value = useMemo(() => ({
    user,
    isAdmin,
    isLoading,
    isSigningIn,
    isCompletingRedirect,
    error,
    showRedirectOption,
    loginWithGoogle,
    loginWithGoogleRedirect,
    logout,
    clearError,
  }), [user, isAdmin, isLoading, isSigningIn, isCompletingRedirect, error, showRedirectOption, loginWithGoogle, loginWithGoogleRedirect, logout, clearError]);

  return (
    <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
  );
}
