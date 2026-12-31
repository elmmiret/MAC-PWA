import { createContext } from 'react';
import type { UsuariResponseDTO } from 'shared';

export type AuthUser = UsuariResponseDTO;

export interface AuthContextValue {
  user: AuthUser | null;
  isAdmin: boolean;
  isLoading: boolean;
  isSigningIn: boolean;
  /** Cert de l'usuari que acaba de tornar del redireccionament de Google. */
  isCompletingRedirect: boolean;
  error: string | null;
  /** Cert de l'usuari que pot continuar l'inici de sessió amb un redireccionament. */
  showRedirectOption: boolean;
  loginWithGoogle: () => Promise<void>;
  loginWithGoogleRedirect: () => Promise<void>;
  logout: () => Promise<void>;
  clearError: () => void;
}

export const AuthContext = createContext<AuthContextValue | null>(null);
