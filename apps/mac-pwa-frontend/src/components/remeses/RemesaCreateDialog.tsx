import { useEffect, useMemo, useRef, useState, type FormEvent, type MouseEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { QuotaTipus, RemesaPreviewResponseDTO, RemesaResponseDTO } from 'shared';
import { ApiError, apiPost } from '../../lib/api';
import { QUOTA_TIPUS, QUOTA_TIPUS_LABELS } from '../../lib/quota-config-filters';
import { formatCurrency } from '../../lib/format';
import { todayInAppTimeZone } from '../../lib/date';
import { isValidPeriodeFacturacio, PERIODE_FACTURACIO_EXAMPLE } from '../../lib/pagaments';

interface RemesaCreateDialogProps {
  onClose: () => void;
  // Recibe la remesa creada para que la página pueda avisar.
  onCreated: (remesa: RemesaResponseDTO) => void;
}

const inputClasses = 'mt-1.5 min-h-11 w-full rounded-xl border border-brand-200 bg-surface px-3 py-2 text-sm text-text transition-colors hover:border-brand-400 focus-visible:ring-2 focus-visible:ring-accent-500';
const labelClasses = 'block text-sm font-medium text-text';

export function RemesaCreateDialog({ onClose, onCreated }: RemesaCreateDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [nom, setNom] = useState('');
  const [dataCobrament, setDataCobrament] = useState(todayInAppTimeZone());
  const [periodeFacturacio, setPeriodeFacturacio] = useState('');
  const [tipus, setTipus] = useState<QuotaTipus | ''>('');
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

  // El període ha de tenir el format AAAA-MM: és la clau d'idempotència de la
  // generació dels rebuts.
  const periodeValid = periodeFacturacio.trim() === '' || isValidPeriodeFacturacio(periodeFacturacio);
  const periodeIncorrecte = periodeFacturacio.trim() !== '' && !periodeValid;

  // Els filtres de la previsualització: només es filtren els rebuts elegibles.
  const filtres = useMemo(
    () => ({
      ...(periodeFacturacio.trim() ? { periodeFacturacio: periodeFacturacio.trim() } : {}),
      ...(tipus ? { tipus } : {}),
    }),
    [periodeFacturacio, tipus],
  );

  // Previsualització: no crea res, solo dice qué recibos entrarían en la remesa
  // y cuáles quedan fuera (con el motivo exacto).
  const previewQuery = useQuery({
    queryKey: ['remeses', 'preview', filtres],
    queryFn: () => apiPost<RemesaPreviewResponseDTO>('/remeses/preview', filtres),
    staleTime: 30_000,
  });

  const valids = previewQuery.data?.pagamentsValids ?? [];
  const exclusos = previewQuery.data?.pagamentsExclusos ?? [];
  const importTotal = previewQuery.data?.importTotal ?? 0;

  const blocked = nom.trim() === '' || dataCobrament === '' || !periodeValid || previewQuery.isFetching || valids.length === 0;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (blocked) return;

    setIsSaving(true);
    setError(null);

    try {
      const remesa = await apiPost<RemesaResponseDTO>('/remeses', {
        nom: nom.trim(),
        dataCobrament,
        ...filtres,
      });
      onCreated(remesa);
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : 'No s’ha pogut crear la remesa.');
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="remesa-create-dialog-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!isSaving) onClose();
      }}
      onClick={handleBackdropClick}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg overflow-hidden rounded-2xl bg-surface p-0 text-text shadow-2xl backdrop:bg-brand-900/60 backdrop:backdrop-blur-sm open:flex open:flex-col"
    >
      <header className="flex shrink-0 items-start justify-between gap-4 border-b border-muted bg-brand-50 px-5 py-4 sm:px-6">
        <h2 id="remesa-create-dialog-title" className="text-lg font-semibold text-text">Crea una remesa</h2>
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
            <label className={labelClasses} htmlFor="remesa-create-nom">Nom de la remesa</label>
            <input
              id="remesa-create-nom"
              type="text"
              required
              maxLength={120}
              placeholder="Mensualitat Desembre 2026"
              className={inputClasses}
              value={nom}
              onChange={(event) => setNom(event.target.value)}
            />
          </div>

          <div>
            <label className={labelClasses} htmlFor="remesa-create-cobrament">Data de cobrament</label>
            <input
              id="remesa-create-cobrament"
              type="date"
              required
              className={inputClasses}
              value={dataCobrament}
              onChange={(event) => setDataCobrament(event.target.value)}
            />
            <p className="mt-1.5 text-xs text-text-secondary">
              Data en què el banc fa el càrrec (ReqdColltnDt del fitxer SEPA).
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className={labelClasses} htmlFor="remesa-create-periode">Període facturat</label>
              <input
                id="remesa-create-periode"
                type="text"
                inputMode="numeric"
                maxLength={7}
                placeholder={PERIODE_FACTURACIO_EXAMPLE}
                aria-invalid={periodeIncorrecte}
                aria-describedby="remesa-create-periode-help"
                className={`${inputClasses} ${periodeIncorrecte ? 'border-red-400 focus-visible:ring-red-400' : ''}`}
                value={periodeFacturacio}
                onChange={(event) => setPeriodeFacturacio(event.target.value)}
              />
              {periodeIncorrecte ? (
                <p role="alert" className="mt-1.5 text-xs text-red-700">
                  El període ha de tenir el format AAAA-MM (per exemple, «{PERIODE_FACTURACIO_EXAMPLE}»).
                </p>
              ) : (
                <p id="remesa-create-periode-help" className="mt-1.5 text-xs text-text-secondary">
                  Opcional: només els rebuts d’aquest període.
                </p>
              )}
            </div>

            <div>
              <label className={labelClasses} htmlFor="remesa-create-tipus">Tipus de quota</label>
              <select
                id="remesa-create-tipus"
                className={inputClasses}
                value={tipus}
                onChange={(event) => setTipus(event.target.value as QuotaTipus | '')}
              >
                <option value="">Tots</option>
                {QUOTA_TIPUS.map((valor) => (
                  <option key={valor} value={valor}>{QUOTA_TIPUS_LABELS[valor]}</option>
                ))}
              </select>
              <p className="mt-1.5 text-xs text-text-secondary">Opcional: tots els tipus de quota.</p>
            </div>
          </div>

          {/* Previsualitzación: qué recibos entran y cuáles quedan fuera. */}
          <div aria-live="polite">
            {previewQuery.isError ? (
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
                <div className="rounded-xl border border-brand-100 p-3">
                  <p className="text-sm font-semibold text-text">
                    {valids.length === 0
                      ? 'No hi ha cap rebut elegible'
                      : `S’han inclòs ${valids.length} ${valids.length === 1 ? 'rebut' : 'rebuts'}`}
                  </p>
                  {valids.length > 0 ? (
                    <p className="mt-1 text-xs text-text-secondary">
                      Import total de la remesa: {formatCurrency(importTotal)}
                    </p>
                  ) : null}
                </div>

                {exclusos.length > 0 ? (
                  <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                    <p className="font-semibold">
                      {exclusos.length} {exclusos.length === 1 ? 'rebut queda' : 'rebuts queden'} fora
                    </p>
                    <ul className="mt-2 space-y-2">
                      {exclusos.map((pagament) => (
                        <li key={pagament.id}>
                          <p className="text-xs font-medium">
                            {pagament.usuariNumeroSoci ?? pagament.usuariEmail}
                            {pagament.usuariNom ? ` · ${pagament.usuariNom}` : ''} · {formatCurrency(pagament.preu)}
                          </p>
                          <ul className="mt-0.5 list-disc pl-5 text-xs">
                            {pagament.motius.map((motiu) => (
                              <li key={motiu}>{motiu}</li>
                            ))}
                          </ul>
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
            {isSaving ? 'Creant…' : 'Crea la remesa'}
          </button>
        </div>
      </form>
    </dialog>
  );
}
