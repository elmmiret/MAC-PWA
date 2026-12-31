import type { ReactNode } from 'react';

interface TableHeaderProps {
  children: ReactNode;
}

// Cabecera común de las tablas: fondo azul oscuro (brand-500) y títulos
// blancos de 16 px. Todas las tablas deben usar este componente para que el
// aspecto de las cabeceras sea siempre el mismo.
export function TableHeader({ children }: TableHeaderProps) {
  return (
    <thead className="bg-brand-500 text-base font-semibold text-white">
      {children}
    </thead>
  );
}
