import type { ReactNode } from 'react';
import type { PagamentDetallDTO, PagamentReintentDTO } from 'shared';
import { formatCurrency, formatDate, formatDateTime } from '../../lib/format';
import {
  formatPagamentConcepte,
  PAGAMENT_DETALL_FIELDS,
  PAGAMENT_DETALL_LABELS,
} from '../../lib/pagaments';
import { PagamentStatusIcon } from './PagamentStatusIcon';

interface PagamentDetallFieldsProps {
  pagament: PagamentDetallDTO;
}

// Els reintents del cobrament: una línia per reintent, amb l'estat i l'import.
function LlistaReintents({ reintents }: { reintents: PagamentReintentDTO[] }) {
  if (reintents.length === 0) return <>Aquest rebut no té cap reintent.</>;

  return (
    <ul className="space-y-1">
      {reintents.map((reintent) => (
        <li key={reintent.id} className="flex flex-wrap items-center gap-x-2">
          <PagamentStatusIcon estat={reintent.estat} />
          <span>{reintent.estat}</span>
          <span className="tabular-nums">{formatCurrency(reintent.preu)}</span>
          <span className="text-text-secondary">intent {reintent.numeroIntent}</span>
        </li>
      ))}
    </ul>
  );
}

// Valor d'un camp del detall, amb el format que li correspon.
function formatDetallValue(field: keyof PagamentDetallDTO, pagament: PagamentDetallDTO): ReactNode {
  switch (field) {
    case 'preu':
    case 'quotaConfigPreuBase':
      return formatCurrency(pagament[field]);
    case 'dataLimit':
      return formatDate(pagament.dataLimit);
    case 'dataPagament':
      return pagament.dataPagament ? formatDateTime(pagament.dataPagament) : '—';
    case 'retornatEl':
      return pagament.retornatEl ? formatDateTime(pagament.retornatEl) : '—';
    case 'createdAt':
    case 'updatedAt':
      return formatDateTime(pagament[field]);
    case 'concepte':
      return formatPagamentConcepte(pagament.concepte, pagament.createdAt);
    case 'estat':
      return (
        <span className="inline-flex items-center gap-2">
          <PagamentStatusIcon estat={pagament.estat} />
          {pagament.estat}
        </span>
      );
    case 'reintents':
      return <LlistaReintents reintents={pagament.reintents} />;
    default: {
      const value = pagament[field] as string | number | null | undefined;
      if (value === null || value === undefined || value === '') return '—';
      return String(value);
    }
  }
}

// Bloc de dades del pagament. Té el mateix format que el diàleg de l'usuari
// (`UsuariDetails`): una llista de camps (etiqueta i valor) separada per línies.
export function PagamentDetallFields({ pagament }: PagamentDetallFieldsProps) {
  return (
    <dl className="divide-y divide-muted">
      {PAGAMENT_DETALL_FIELDS.map((field) => (
        <div
          key={field}
          className="grid gap-1 px-5 py-3 sm:grid-cols-[minmax(12rem,1fr)_minmax(0,2fr)] sm:gap-5 sm:px-6"
        >
          <dt className="text-sm font-medium text-text-secondary">{PAGAMENT_DETALL_LABELS[field]}</dt>
          <dd className="min-w-0 break-words text-sm text-text">{formatDetallValue(field, pagament)}</dd>
        </div>
      ))}
    </dl>
  );
}
