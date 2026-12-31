import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import type { PaginatedUsuarisResponseDTO } from 'shared';
import { ApiError, apiGet, apiPatch } from '../../lib/api';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { getUsuariDisplayName } from '../../lib/usuari';

interface UsuariFamiliarDialogProps {
  // Ids dels usuaris seleccionats: són els que s'envien al backend.
  usuariIds: string[];
  onClose: () => void;
  onAssigned: (message: string) => void;
}

const inputClasses = 'w-full rounded-xl border border-brand-200 bg-surface px-3 py-2 text-sm text-text transition-colors hover:border-brand-400';

/**
 * Diàleg «Assigna familiar»: es tria el familiar pel seu número de soci i
 * s'assigna a tots els usuaris que hi ha seleccionats a la taula.
 */
export function UsuariFamiliarDialog({ usuariIds, onClose, onAssigned }: UsuariFamiliarDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [numeroSoci, setNumeroSoci] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  // La cerca es fa amb retard per no demanar el llistat per cada tecla.
  const cercaDebounced = useDebouncedValue(numeroSoci.trim(), 300);

  const familiarQuery = useQuery({
    // Clave propia: no debe compartir prefijo con la lista de usuarios, porque
    // su forma de datos es distinta (no tiene 'pages').
    queryKey: ['cercaFamiliar', cercaDebounced],
    queryFn: () =>
      apiGet<PaginatedUsuarisResponseDTO>(
        `/usuaris/allUsuaris/paginated?numeroSoci=${encodeURIComponent(cercaDebounced)}&limit=100`,
      ),
    enabled: cercaDebounced !== '',
    staleTime: 30_000,
  });

  // El filtre per número de soci del backend és exacte (tota la cadena ha de
  // coincidir), de manera que ja només torna l'usuari buscat. La comparació es
  // repeteix aquí com a xarxa de seguretat.
  const familiar = useMemo(
    () =>
      (familiarQuery.data?.data ?? []).find(
        (usuari) => usuari.numeroSoci === numeroSoci.trim(),
      ) ?? null,
    [familiarQuery.data, numeroSoci],
  );

  const selectedCount = usuariIds.length;
  const isSelected = familiar !== null && usuariIds.includes(familiar.id);

  const mutation = useMutation({
    mutationFn: (familiarId: string) =>
      apiPatch<{ message: string }>(`/usuaris/setFamiliar/${familiarId}`, { usuariIds }),
    onSuccess: () => {
      const nom = familiar ? ` ${familiar.numeroSoci}` : '';
      onAssigned(
        `S’ha assignat el familiar${nom} a ${selectedCount} ${selectedCount === 1 ? 'usuari' : 'usuaris'}.`,
      );
    },
  });

  function handleBackdropClick(event: MouseEvent<HTMLDialogElement>) {
    if (event.target === event.currentTarget) onClose();
  }

  function handleAssign() {
    if (!numeroSoci.trim()) {
      setValidationError('El número de soci del familiar és obligatori.');
      return;
    }
    if (!familiar) {
      setValidationError(`No s’ha trobat cap usuari amb el número de soci «${numeroSoci.trim()}».`);
      return;
    }
    if (isSelected) {
      setValidationError('El familiar no pot ser un dels usuaris seleccionats.');
      return;
    }

    setValidationError(null);
    mutation.mutate(familiar.id);
  }

  const errorMessage = mutation.error instanceof ApiError
    ? mutation.error.message
    : mutation.isError
      ? 'No s’ha pogut assignar el familiar. Torna-ho a provar.'
      : null;

  const isSearching = numeroSoci.trim() !== '' && cercaDebounced !== numeroSoci.trim();

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="usuari-familiar-dialog-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={handleBackdropClick}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg overflow-hidden rounded-2xl bg-surface p-0 text-text shadow-2xl backdrop:bg-brand-900/60 backdrop:backdrop-blur-sm open:flex open:flex-col"
    >
      <header className="flex shrink-0 items-start justify-between gap-4 border-b border-muted bg-brand-50 px-5 py-4">
        <div className="min-w-0">
          <h2 id="usuari-familiar-dialog-title" className="text-lg font-semibold text-text">
            Assigna un familiar
          </h2>
          <p className="text-sm text-text-secondary">
            S’assignarà a {selectedCount} {selectedCount === 1 ? 'usuari seleccionat' : 'usuaris seleccionats'}.
          </p>
        </div>
        <button
          type="button"
          aria-label="Tanca la finestra"
          onClick={onClose}
          className="min-h-11 min-w-11 shrink-0 rounded-xl text-2xl leading-none text-brand-700 transition-colors hover:bg-brand-100"
        >
          ×
        </button>
      </header>

      <div className="min-h-0 space-y-5 overflow-y-auto p-5">
        <div>
          <label htmlFor="usuari-familiar-numero-soci" className="mb-1.5 block text-sm font-medium text-text">
            Número de soci del familiar *
          </label>
          <input
            id="usuari-familiar-numero-soci"
            type="text"
            required
            autoFocus
            value={numeroSoci}
            onChange={(event) => {
              setNumeroSoci(event.target.value);
              setValidationError(null);
            }}
            className={inputClasses}
          />
          {isSearching ? (
            <p className="mt-1.5 text-xs text-text-secondary">S’està cercant l’usuari…</p>
          ) : null}
        </div>

        {familiar ? (
          <div className="rounded-xl border border-brand-100 bg-brand-50 p-3">
            <p className="text-sm font-semibold text-text">{getUsuariDisplayName(familiar)}</p>
            <p className="text-sm text-text-secondary">Número de soci: {familiar.numeroSoci}</p>
          </div>
        ) : null}

        {validationError || errorMessage ? (
          <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm leading-6 text-red-800">
            {validationError ?? errorMessage}
          </p>
        ) : null}

        <div className="flex flex-col-reverse gap-3 border-t border-muted pt-4 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            disabled={mutation.isPending}
            className="min-h-11 rounded-xl border border-brand-200 px-4 text-sm font-semibold text-brand-700 transition-colors hover:bg-brand-50 disabled:opacity-60"
          >
            Cancel·la
          </button>
          <button
            type="button"
            onClick={handleAssign}
            disabled={mutation.isPending || !familiar || isSelected}
            aria-busy={mutation.isPending}
            className="min-h-11 rounded-xl bg-brand-500 px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-600 disabled:cursor-wait disabled:opacity-60"
          >
            {mutation.isPending ? 'Assignant…' : 'Assigna el familiar'}
          </button>
        </div>
      </div>
    </dialog>
  );
}
