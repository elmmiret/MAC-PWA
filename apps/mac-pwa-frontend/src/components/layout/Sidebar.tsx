import { useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { LogotipClubResponseDTO } from 'shared';
import { useAuth } from '../../hooks/useAuth';
import { apiGet } from '../../lib/api';
import { NavItem } from './NavItem';
import { LogoutIcon } from '../icons';

interface SidebarItem {
  to: string;
  icon: ReactNode;
  label: string;
}

interface SidebarProps {
  items: SidebarItem[];
}

// El logotip del club (al Storage de Firebase). Si el club no en té, o si la
// imatge no es pot carregar, es mostra la lletra «M».
function LogotipClub() {
  const logotipQuery = useQuery({
    queryKey: ['configuracioClub', 'logotip'],
    queryFn: () => apiGet<LogotipClubResponseDTO>('/configuracioClub/logotip'),
    staleTime: 10 * 60 * 1000,
  });

  const [hasError, setHasError] = useState(false);
  const logotip = logotipQuery.data?.logotip ?? null;

  if (!logotip || hasError) {
    return (
      <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent-500 text-brand-500">
        <span className="text-lg font-black">M</span>
      </div>
    );
  }

  return (
    <img
      src={logotip}
      alt=""
      onError={() => setHasError(true)}
      className="h-9 w-9 rounded-lg border border-brand-400 bg-surface object-contain"
    />
  );
}

export function Sidebar({ items }: SidebarProps) {
  const { user, isAdmin, logout } = useAuth();

  return (
    <aside className="fixed left-0 top-0 hidden h-screen w-64 flex-col bg-brand-500 text-white md:flex">
      <div className="flex h-16 items-center gap-3 border-b border-brand-600 px-6">
        <LogotipClub />
        <div>
          <p className="text-sm font-bold leading-tight">MAC</p>
          <p className="text-xs text-brand-200">Portal del club</p>
        </div>
      </div>

      <nav aria-label="Navegació principal" className="flex-1 overflow-y-auto px-4 py-6">
        <ul className="space-y-1">
          {items.map((item) => (
            <li key={item.to}>
              <NavItem to={item.to} icon={item.icon} label={item.label} />
            </li>
          ))}
        </ul>
      </nav>

      <div className="border-t border-brand-600 p-4">
        <div className="mb-3 rounded-xl bg-brand-600 p-3">
          <p className="truncate text-sm font-medium">{user?.nom ?? user?.emailPrincipal}</p>
          <p className="text-xs text-brand-200">{isAdmin ? 'Administrador' : 'Atleta'}</p>
        </div>
        <button
          type="button"
          onClick={logout}
          className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-brand-100 transition-colors hover:bg-brand-600 hover:text-white"
        >
          <span aria-hidden="true" className="flex h-6 w-6 items-center justify-center">
            <LogoutIcon className="h-5 w-5" />
          </span>
          Tancar sessió
        </button>
      </div>
    </aside>
  );
}
