import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useMemo } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { BottomNav } from './BottomNav';
import { PwaBanners } from '../pwa/PwaBanners';
import { Sidebar } from './Sidebar';
import {
  BankIcon,
  CardIcon,
  GearIcon,
  GridIcon,
  HomeIcon,
  NewsIcon,
  TrophyIcon,
  UserIcon,
  UsersIcon,
} from '../icons';
import type { ReactNode } from 'react';

interface NavItemDef {
  to: string;
  label: string;
  icon: ReactNode;
  adminOnly?: boolean;
  // Secció prioritària de la barra inferior: la resta va al menú «Més» quan
  // no hi caben (l'administrador té vuit seccions i a un mòbil no hi caben).
  primary?: boolean;
}

// L'ordre de les entrades és l'ordre en què es veuen, de dalt a baix: a la
// barra lateral (escriptori) i a la barra inferior (mòbil, on només hi caben
// les quatre prioritàries i la resta va al menú «Més»).
//
// Per a l'administrador: Inici, Notícies, Rankings, Usuaris, Categories,
// Pagaments, Remeses, Quotes i Perfil.
// Per a la resta de socis (sense les entrades d'administració): Notícies,
// Rankings, Pagaments i Perfil.
const ALL_NAV_ITEMS: NavItemDef[] = [
  { to: '/', label: 'Inici', icon: <HomeIcon className="h-5 w-5" />, adminOnly: true, primary: true },
  { to: '/noticies', label: 'Notícies', icon: <NewsIcon className="h-5 w-5" />, primary: true },
  { to: '/rankings', label: 'Rankings', icon: <TrophyIcon className="h-5 w-5" />, primary: true },
  { to: '/usuaris', label: 'Usuaris', icon: <UsersIcon className="h-5 w-5" />, adminOnly: true, primary: true },
  { to: '/categories', label: 'Categories', icon: <GridIcon className="h-5 w-5" />, adminOnly: true },
  { to: '/pagaments', label: 'Pagaments', icon: <CardIcon className="h-5 w-5" /> },
  { to: '/remeses', label: 'Remeses', icon: <BankIcon className="h-5 w-5" />, adminOnly: true },
  { to: '/quotes-config', label: 'Quotes', icon: <GearIcon className="h-5 w-5" />, adminOnly: true },
  // «Perfil» va al final: és la secció menys usada de totes.
  { to: '/perfil', label: 'Perfil', icon: <UserIcon className="h-5 w-5" /> },
];

function readSuccessMessage(state: unknown): string | null {
  if (typeof state !== 'object' || state === null || !('successMessage' in state)) return null;
  return typeof state.successMessage === 'string' ? state.successMessage : null;
}

export function AppLayout() {
  const { isAdmin } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const successMessage = readSuccessMessage(location.state);

  const items = useMemo(
    () => ALL_NAV_ITEMS.filter((item) => !item.adminOnly || isAdmin),
    [isAdmin],
  );

  return (
    <div className="min-h-screen bg-cream pb-[calc(5rem+env(safe-area-inset-bottom,0px))] md:pb-0 md:pl-64">
      <Sidebar items={items} />
      <BottomNav items={items} />

      <a
        href="#main-content"
        className="sr-only z-[60] rounded-lg bg-surface px-4 py-3 font-semibold text-brand-700 shadow-lg focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Ves a contingut
      </a>

      {/* Avisos del Service Worker (versió nova, sense connexió). Van en el
          flux: no tapen el contingut de la pàgina. */}
      <PwaBanners />

      <main id="main-content" tabIndex={-1} className="min-h-screen p-4 md:p-6 lg:p-8">
        <div className="mx-auto max-w-6xl">
          {successMessage && (
            <div role="status" aria-live="polite" className="mb-6 flex min-h-12 items-center justify-between gap-3 rounded-xl border border-green-300 bg-green-50 px-4 py-2 text-sm font-medium text-green-900">
              <span>{successMessage}</span>
              <button
                type="button"
                aria-label="Tanca l’avís"
                onClick={() => navigate(
                  { pathname: location.pathname, search: location.search, hash: location.hash },
                  { replace: true, state: null },
                )}
                className="min-h-11 min-w-11 rounded-lg text-lg leading-none text-green-900 hover:bg-green-100"
              >
                ×
              </button>
            </div>
          )}
          <Outlet />
        </div>
      </main>
    </div>
  );
}
