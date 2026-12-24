import { NavLink } from 'react-router-dom';
import { useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { MenuIcon } from '../icons';

interface BottomNavItem {
  to: string;
  icon: ReactNode;
  label: string;
  // Secció prioritària de la barra inferior (la resta va al menú «Més»).
  primary?: boolean;
}

interface BottomNavProps {
  items: BottomNavItem[];
}

// Nombre màxim d'entrades visibles a la barra inferior. L'administrador té
// vuit seccions i, a un mòbil, no hi caben: la resta va al menú «Més».
const MAX_VISIBLES = 4;

export function BottomNav({ items }: BottomNavProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [isMoreOpen, setIsMoreOpen] = useState(false);

  const showMore = items.length > MAX_VISIBLES + 1;
  const primary = items.filter((item) => item.primary);
  const visibles = showMore
    ? (primary.length > 0 ? primary.slice(0, MAX_VISIBLES) : items.slice(0, MAX_VISIBLES))
    : items;
  const mes = items.filter((item) => !visibles.includes(item));

  function openMore() {
    setIsMoreOpen(true);
    dialogRef.current?.showModal();
  }

  function closeMore() {
    setIsMoreOpen(false);
    dialogRef.current?.close();
  }

  function handleBackdropClick(event: MouseEvent<HTMLDialogElement>) {
    // Tancar en tocar fora del panell.
    if (event.target === event.currentTarget) closeMore();
  }

  return (
    <>
      <nav
        aria-label="Navegació principal"
        className="fixed bottom-0 left-0 right-0 z-50 border-t border-brand-700 bg-brand-500 pb-[env(safe-area-inset-bottom,0px)] md:hidden"
      >
        <ul className="grid" style={{ gridTemplateColumns: `repeat(${visibles.length + (showMore ? 1 : 0)}, minmax(0, 1fr))` }}>
          {visibles.map((item) => (
            <li key={item.to}>
              <NavLink
                to={item.to}
                className={({ isActive }) =>
                    `flex min-h-16 flex-col items-center justify-center gap-1 py-2.5 text-xs font-medium transition-colors ${
                  isActive
                    ? 'text-accent-400'
                    : 'text-brand-100 hover:text-white'
                }`
                }
                end={item.to === '/'}
              >
                <span aria-hidden="true" className="flex h-6 w-6 items-center justify-center">{item.icon}</span>
                <span className="truncate px-1">{item.label}</span>
              </NavLink>
            </li>
          ))}

          {showMore ? (
            <li>
              <button
                type="button"
                onClick={openMore}
                aria-expanded={isMoreOpen}
                aria-haspopup="dialog"
                className="flex min-h-16 w-full flex-col items-center justify-center gap-1 py-2.5 text-xs font-medium text-brand-100 transition-colors hover:text-white focus-visible:ring-2 focus-visible:ring-accent-500"
              >
                <span aria-hidden="true" className="flex h-6 w-6 items-center justify-center">
                  <MenuIcon className="h-5 w-5" />
                </span>
                <span>Més</span>
              </button>
            </li>
          ) : null}
        </ul>
      </nav>

      {/* Menú «Més»: les seccions que no caben a la barra inferior. */}
      <dialog
        ref={dialogRef}
        onClose={() => setIsMoreOpen(false)}
        onClick={handleBackdropClick}
        className="fixed inset-x-0 bottom-0 top-auto m-0 max-h-[85dvh] w-full max-w-none rounded-t-2xl bg-surface p-0 text-text shadow-2xl backdrop:bg-brand-900/60 backdrop:backdrop-blur-sm open:flex open:flex-col"
      >
        <div className="flex items-center justify-between border-b border-brand-100 p-4">
          <h2 className="text-base font-bold text-text">Més seccions</h2>
          <button
            type="button"
            onClick={closeMore}
            aria-label="Tanca el menú"
            className="min-h-11 min-w-11 rounded-xl text-2xl leading-none text-text-secondary transition-colors hover:bg-brand-50"
          >
            ×
          </button>
        </div>

        <nav aria-label="Altres seccions" className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2 pb-[calc(0.5rem+env(safe-area-inset-bottom,0px))]">
          <ul className="space-y-1">
            {mes.map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  onClick={closeMore}
                  end={item.to === '/'}
                  className={({ isActive }) =>
                      `flex min-h-11 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                        isActive
                          ? 'bg-brand-500 text-white'
                          : 'text-text hover:bg-brand-50'
                      }`
                  }
                >
                  <span aria-hidden="true" className="flex h-6 w-6 items-center justify-center">{item.icon}</span>
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      </dialog>
    </>
  );
}
