import type { UsuariResponseDTO } from 'shared';
import { formatUsuariField, USUARI_FIELD_LABELS, USUARI_FIELDS } from '../../lib/usuari';

interface UsuariDetailsProps {
  usuari: UsuariResponseDTO;
  categoryName?: string;
}

export function UsuariDetails({ usuari, categoryName }: UsuariDetailsProps) {
  return (
    <dl className="divide-y divide-muted">
      {USUARI_FIELDS.map((field) => {
        const value = field === 'categoriaId' && usuari.categoriaId && categoryName
          ? `${categoryName} (${usuari.categoriaId})`
          : formatUsuariField(field, usuari[field]);

        return (
          <div key={field} className="grid gap-1 px-5 py-3 sm:grid-cols-[minmax(12rem,1fr)_minmax(0,2fr)] sm:gap-5 sm:px-6">
            <dt className="text-sm font-medium text-text-secondary">{USUARI_FIELD_LABELS[field]}</dt>
            <dd className="min-w-0 break-words text-sm text-text">{value}</dd>
          </div>
        );
      })}
    </dl>
  );
}
