import { useEffect, useMemo, useRef, useState, type FormEvent, type MouseEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import type {
  CategoriaResponseDTO,
  GeneracioPagamentsResponseDTO,
  PagamentsPreviewResponseDTO,
  QuotaTipus,
} from 'shared';
import { ApiError, apiPost } from '../../lib/api';
import { QUOTA_TIPUS, QUOTA_TIPUS_LABELS } from '../../lib/quota-config-filters';
import { formatCurrency } from '../../lib/format';
import { PERIODE_FACTURACIO_EXAMPLE, isValidPeriodeFacturacio } from '../../lib/pagaments';

interface PagamentCreateDialogProps {
  categories: CategoriaResponseDTO[];
  onClose: () => void;
  // Recibe el resumen de la generación para que la página pueda avisar.
  onCreated: (resumen: GeneracioPagamentsResponseDTO) => void;
}

const inputClasses = 'mt-1.5 min-h-11 w-full rounded-xl border border-brand-200 bg-surface px-3 py-2 text-sm text-text transition-colors hover:border-brand-400 focus-visible:ring-2 focus-visible:ring-accent-500';
const labelClasses = 'block text-sm font-medium text-text';

// Període facturat per defecte: el mes en curs (p. ex. «2026-12»).
function currentPeriod(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(new Date()).slice(0, 7);
}

export function PagamentCreateDialog({ categories, onClose, onCreated }: PagamentCreateDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [tipus, setTipus] = useState<QuotaTipus>(QUOTA_TIPUS[0]);
  const [periodeFacturacio, setPeriodeFacturacio] = useState(currentPeriod);
  const [selectedCategoriaIds, setSelectedCategoriaIds] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  function handleBackdropClick(event: MouseEvent<HTMLDialogElement>) {
    if (event.target === event.currentTarget && !isSaving) onClose();
  }

  // Las ids se ordenan para que la clave de la consulta no cambie según el orden
  // en el que el administrador ha ido marcando las categorías.
  const categoriaIds = useMemo(() => [...selectedCategoriaIds].sort(), [selectedCategoriaIds]);

  // El període ha de tenir el format AAAA-MM: és la clau d'idempotència de la
  // generació, de manera que un mateix usuari no pugui ser facturat dues
  // vegades pel mateix mes.
  const periodeValid = isValidPeriodeFacturacio(periodeFacturacio);
  const periodeIncorrecte = periodeFacturacio.trim() !== '' && !periodeValid;

  // Previsualización: no crea nada, solo dice qué combinaciones faltan la quota
  // config activa y cuántos pagaments se generarían por categoría.
  const previewQuery = useQuery({
    queryKey: ['pagaments', 'preview', tipus, categoriaIds, periodeFacturacio],
    queryFn: () =>
      apiPost<PagamentsPreviewResponseDTO>(`/pagaments/preview/${tipus}`, {
        categoriaIds,
        periodeFacturacio: periodeFacturacio.trim(),
      }),
    enabled: categoriaIds.length > 0 && periodeValid,
    staleTime: 30_000,
  });

  const faltants = previewQuery.data?.combinacionsFaltants ?? [];
  const resumen = previewQuery.data?.resum ?? [];
  // Los usuarios que ya tienen un recibo del mismo período no se facturan otra vez.
  const totalPagaments = resumen.reduce(
    (total, item) => total + item.numUsuaris - (item.numUsuarisJaExistents ?? 0),
    0,
  );
  const totalJaExistents = resumen.reduce((total, item) => total + (item.numUsuarisJaExistents ?? 0), 0);

  // No se puede generar si no hay categorías, si la previsualización está en curso
  // (los datos serían antiguos) o si alguna combinación no tiene quota config activa.
  const blocked =
    categoriaIds.length === 0 ||
    previewQuery.isFetching ||
    faltants.length > 0 ||
    !periodeValid;



  function toggleCategoria(categoriaId: string) {
    setSelectedCategoriaIds((current) =>
      current.includes(categoriaId)
        ? current.filter((id) => id !== categoriaId)
        : [...current, categoriaId],
    );
    setError(null);
  }

  function selectAll() {
    setSelectedCategoriaIds(categories.map((categoria) => categoria.id));
    setError(null);
  }

  function clearAll() {
    setSelectedCategoriaIds([]);
    setError(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (blocked) return;

    setIsSaving(true);
    setError(null);

    try {
      const result = await apiPost<GeneracioPagamentsResponseDTO>(`/pagaments/byCategories/${tipus}`, {
        categoriaIds,
        periodeFacturacio: periodeFacturacio.trim(),
      });
      onCreated(result);
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : 'No s’han pogut crear els pagaments.');
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="pagament-create-dialog-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!isSaving) onClose();
      }}
      onClick={handleBackdropClick}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg overflow-hidden rounded-2xl bg-surface p-0 text-text shadow-2xl backdrop:bg-brand-900/60 backdrop:backdrop-blur-sm open:flex open:flex-col"
    >
      <header className="flex shrink-0 items-start justify-between gap-4 border-b border-muted bg-brand-50 px-5 py-4 sm:px-6">
        <h2 id="pagament-create-dialog-title" className="text-lg font-semibold text-text">Crea pagaments</h2>
        <button
          type="button"
          aria-label="Tanca la finestra"
          onClick={onClose}
          disabled={isSaving}
          className="min-h-11 min-w-11 shrink-0 rounded-xl text-2xl leading-none text-brand-700 transition-colors hover:bg-brand-100 disabled:opacity-60"
        >
          ×
        </button>
      </header>

      <form onSubmit={(event) => void handleSubmit(event)} className="min-h-0 overflow-y-auto overscroll-contain">
        <div className="space-y-4 p-5 sm:p-6">
          {error ? (
            <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
              {error}
            </p>
          ) : null}

          <div>
            <label className={labelClasses} htmlFor="pagament-create-tipus">Tipus de quota</label>
            <select
              id="pagament-create-tipus"
              className={inputClasses}
              value={tipus}
              onChange={(event) => setTipus(event.target.value as QuotaTipus)}
            >
              {QUOTA_TIPUS.map((valor) => (
                <option key={valor} value={valor}>{QUOTA_TIPUS_LABELS[valor]}</option>
              ))}
            </select>
          </div>

          <div>
            <label className={labelClasses} htmlFor="pagament-create-periode">Període de facturació</label>
            <input
              id="pagament-create-periode"
              type="text"
              required
              inputMode="numeric"
              maxLength={7}
              placeholder={PERIODE_FACTURACIO_EXAMPLE}
              aria-invalid={periodeIncorrecte}
              aria-describedby="pagament-create-periode-help"
              className={`${inputClasses} ${periodeIncorrecte ? 'border-red-400 focus-visible:ring-red-400' : ''}`}
              value={periodeFacturacio}
              onChange={(event) => setPeriodeFacturacio(event.target.value)}
            />
            {periodeIncorrecte ? (
              <p role="alert" className="mt-1.5 text-xs text-red-700">
                El període ha de tenir el format AAAA-MM (per exemple, «{PERIODE_FACTURACIO_EXAMPLE}»).
              </p>
            ) : (
              <p id="pagament-create-periode-help" className="mt-1.5 text-xs text-text-secondary">
                Mes de facturació en format AAAA-MM. Un mateix usuari només rebrà un pagament de cada quota per mes.
              </p>
            )}
          </div>

          <fieldset>
            <legend className={labelClasses}>Categories</legend>
            <p className="mt-0.5 text-xs text-text-secondary">
              Es generarà un pagament per cada usuari de les categories seleccionades.
            </p>

            <div className="mt-2 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={selectAll}
                disabled={isSaving}
                className="min-h-11 rounded-xl border border-brand-200 bg-surface px-3 text-sm font-semibold text-brand-700 transition-colors hover:bg-brand-50 disabled:opacity-60"
              >
                Totes
              </button>
              <button
                type="button"
                onClick={clearAll}
                disabled={isSaving}
                className="min-h-11 rounded-xl border border-brand-200 bg-surface px-3 text-sm font-semibold text-brand-700 transition-colors hover:bg-brand-50 disabled:opacity-60"
              >
                Cap
              </button>
            </div>

            <div className="mt-2 max-h-56 space-y-1 overflow-y-auto rounded-xl border border-brand-100 p-1">
              {categories.length === 0 ? (
                <p className="px-3 py-2 text-sm text-text-secondary">S’estan carregant les categories…</p>
              ) : categories.map((categoria) => (
                <label
                  key={categoria.id}
                  className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-3 py-2 transition-colors hover:bg-brand-50"
                >
                  <input
                    type="checkbox"
                    className="h-5 w-5 shrink-0 rounded border-brand-300 text-brand-600 focus-visible:ring-2 focus-visible:ring-accent-500"
                    checked={selectedCategoriaIds.includes(categoria.id)}
                    onChange={() => toggleCategoria(categoria.id)}
                  />
                  <span className="flex-1 text-sm text-text">{categoria.tipus}</span>
                  <span className="text-xs tabular-nums text-text-secondary">
                    {categoria.numUsuarisNoAdmin} {categoria.numUsuarisNoAdmin === 1 ? 'usuari' : 'usuaris'}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          {/* Previsualización: se actualiza sola al cambiar el tipo o las categorías. */}
          <div aria-live="polite">
            {categoriaIds.length === 0 ? (
              <p className="rounded-xl border border-brand-100 bg-brand-50 p-3 text-sm text-text-secondary">
                Selecciona almenys una categoria per veure la previsualització.
              </p>
            ) : previewQuery.isError ? (
              <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
                {previewQuery.error instanceof ApiError
                  ? previewQuery.error.message
                  : 'No s’ha pogut fer la previsualització.'}
              </p>
            ) : previewQuery.isFetching ? (
              <p className="rounded-xl border border-brand-100 bg-brand-50 p-3 text-sm text-text-secondary">
                S’està calculant la previsualització…
              </p>
            ) : (
              <div className="space-y-3">
                {faltants.length > 0 ? (
                  <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
                    <p className="font-semibold">Falten quotes actives</p>
                    <p className="mt-1">
                      Aquestes combinacions de tipus i categoria no tenen cap combinació de quota activa, així que
                      no es poden generar pagaments:
                    </p>
                    <ul className="mt-1 list-disc pl-5">
                      {faltants.map((combinacio) => (
                        <li key={combinacio.categoriaId}>
                          {combinacio.categoriaTipus} ({QUOTA_TIPUS_LABELS[combinacio.tipus]})
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                {resumen.length > 0 ? (
                  <div className="rounded-xl border border-brand-100 p-3">
                    <p className="text-sm font-semibold text-text">
                      Es crearan {totalPagaments} {totalPagaments === 1 ? 'pagament' : 'pagaments'}
                    </p>
                    {totalJaExistents > 0 ? (
                      <p className="mt-1 text-xs text-amber-700">
                        {totalJaExistents} {totalJaExistents === 1 ? 'usuari ja té' : 'usuaris ja tenen'} un rebut
                        d’aquest període i no es tornen a facturar.
                      </p>
                    ) : null}
                    <ul className="mt-2 divide-y divide-muted">
                      {resumen.map((item) => (
                        <li key={item.categoriaId} className="flex items-center justify-between gap-3 py-2">
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-text">{item.categoriaTipus}</p>
                            <p className="text-xs text-text-secondary">
                              {item.quotaConfigNom} · {formatCurrency(item.preuBase)}
                            </p>
                          </div>
                          <span className="shrink-0 text-sm tabular-nums text-text-secondary">
                            {item.numUsuaris - (item.numUsuarisJaExistents ?? 0)}{' '}
                            {item.numUsuaris - (item.numUsuarisJaExistents ?? 0) === 1 ? 'usuari' : 'usuaris'}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap justify-end gap-3 border-t border-muted p-5 sm:p-6">
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="min-h-11 rounded-xl border border-brand-200 bg-surface px-4 text-sm font-semibold text-brand-700 transition-colors hover:bg-brand-50 disabled:cursor-wait disabled:opacity-60"
          >
            Cancel·la
          </button>
          <button
            type="submit"
            disabled={isSaving || blocked}
            className="min-h-11 rounded-xl bg-brand-500 px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-600 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSaving ? 'Creant…' : 'Crea els pagaments'}
          </button>
        </div>
      </form>
    </dialog>
  );
}
