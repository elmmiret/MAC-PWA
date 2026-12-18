import { useEffect, useRef, useState, type FormEvent, type MouseEvent } from 'react';
import type { QuotaConfigResponseDTO, TipusSequencia } from 'shared';
import { ApiError, apiPatch } from '../../lib/api';
import { isValidTemporada, sanitizeYear } from '../../lib/quota-config-filters';
import { TIPUS_SEQUENCIA, TIPUS_SEQUENCIA_LABELS } from '../../lib/sepa';

interface QuotaConfigEditDialogProps {
  quota: QuotaConfigResponseDTO;
  onClose: () => void;
  // Se llama con la quota actualizada después de cada cambio.
  onUpdated: (quota: QuotaConfigResponseDTO) => void;
}

const inputClasses = 'mt-1.5 min-h-11 w-full rounded-xl border border-brand-200 bg-surface px-3 py-2 text-sm text-text transition-colors hover:border-brand-400 focus-visible:ring-2 focus-visible:ring-accent-500';
const labelClasses = 'block text-sm font-medium text-text';

export function QuotaConfigEditDialog({ quota, onClose, onUpdated }: QuotaConfigEditDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [current, setCurrent] = useState(quota);
  const [nom, setNom] = useState(quota.nom);
  const [tipusSequencia, setTipusSequencia] = useState<TipusSequencia>(quota.tipusSequenciaDefecte);
  const [anyInici, setAnyInici] = useState('');
  const [anyFi, setAnyFi] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isSavingName, setIsSavingName] = useState(false);
  const [isSavingSequence, setIsSavingSequence] = useState(false);
  const [isSavingSeason, setIsSavingSeason] = useState(false);
  const [removingSeason, setRemovingSeason] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  function handleBackdropClick(event: MouseEvent<HTMLDialogElement>) {
    if (event.target === event.currentTarget && !isSavingName && !isSavingSeason) onClose();
  }

  function applyUpdate(updated: QuotaConfigResponseDTO) {
    setCurrent(updated);
    setNom(updated.nom);
    setTipusSequencia(updated.tipusSequenciaDefecte);
    onUpdated(updated);
  }

  async function handleSaveName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const trimmed = nom.trim();
    if (!trimmed) {
      setError('El nom no pot estar buit.');
      return;
    }
    if (trimmed.length > 120) {
      setError('El nom és massa llarg (màxim 120 caràcters).');
      return;
    }
    if (trimmed === current.nom) return;

    setIsSavingName(true);
    setError(null);
    setSuccessMessage(null);

    try {
      const updated = await apiPatch<QuotaConfigResponseDTO>(`/quotaConfigs/edit/${current.id}`, { nom: trimmed });
      applyUpdate(updated);
      setSuccessMessage('Nom desat.');
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : 'No s’ha pogut desar el nom.');
    } finally {
      setIsSavingName(false);
    }
  }

  // Desa la seqüència de pagament per defecte dels rebuts de la quota (SeqTp
  // del fitxer SEPA).
  async function handleSaveSequence(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (tipusSequencia === current.tipusSequenciaDefecte) return;

    setIsSavingSequence(true);
    setError(null);
    setSuccessMessage(null);

    try {
      const updated = await apiPatch<QuotaConfigResponseDTO>(`/quotaConfigs/edit/${current.id}`, {
        tipusSequenciaDefecte: tipusSequencia,
      });
      applyUpdate(updated);
      setSuccessMessage('Seqüència de pagament desada.');
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : 'No s’ha pogut desar la seqüència de pagament.');
    } finally {
      setIsSavingSequence(false);
    }
  }

  async function handleAddSeason(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!isValidTemporada(anyInici, anyFi)) {
      setError('Indica una temporada completa: l’any final ha de ser l’inicial + 1.');
      return;
    }

    const temporada = `${anyInici}-${anyFi}`;

    setIsSavingSeason(true);
    setError(null);
    setSuccessMessage(null);

    try {
      const updated = await apiPatch<QuotaConfigResponseDTO>(`/quotaConfigs/addTemporades/${current.id}`, {
        temporadesAplicada: [temporada],
      });
      applyUpdate(updated);
      setAnyInici('');
      setAnyFi('');
      setSuccessMessage(`Temporada ${temporada} afegida.`);
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : 'No s’ha pogut afegir la temporada.');
    } finally {
      setIsSavingSeason(false);
    }
  }

  async function handleRemoveSeason(temporada: string) {
    setRemovingSeason(temporada);
    setError(null);
    setSuccessMessage(null);

    try {
      const response = await apiPatch<{
        quotaConfig: QuotaConfigResponseDTO;
        removed: string[];
        notFound: string[];
        message: string;
      }>(`/quotaConfigs/removeTemporades/${current.id}`, { temporadesAplicada: [temporada] });

      applyUpdate(response.quotaConfig);
      setSuccessMessage(
        response.notFound.length > 0
          ? `La temporada ${temporada} no estava a la quota.`
          : `Temporada ${temporada} eliminada.`,
      );
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : 'No s’ha pogut eliminar la temporada.');
    } finally {
      setRemovingSeason(null);
    }
  }

  const temporadaInvalida = anyInici !== '' && anyFi !== '' && !isValidTemporada(anyInici, anyFi);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="quota-config-edit-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!isSavingName && !isSavingSeason) onClose();
      }}
      onClick={handleBackdropClick}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg overflow-hidden rounded-2xl bg-surface p-0 text-text shadow-2xl backdrop:bg-brand-900/60 backdrop:backdrop-blur-sm open:flex open:flex-col"
    >
      <header className="flex shrink-0 items-start justify-between gap-4 border-b border-muted bg-brand-50 px-5 py-4 sm:px-6">
        <div className="min-w-0">
          <h2 id="quota-config-edit-title" className="text-lg font-semibold text-text">Edita la quota</h2>
          <p className="mt-0.5 truncate text-sm text-text-secondary">{current.nom}</p>
        </div>
        <button
          type="button"
          aria-label="Tanca la finestra"
          onClick={onClose}
          disabled={isSavingName || isSavingSeason}
          className="min-h-11 min-w-11 shrink-0 rounded-xl text-2xl leading-none text-brand-700 transition-colors hover:bg-brand-100 disabled:opacity-60"
        >
          ×
        </button>
      </header>

      <div className="min-h-0 space-y-6 overflow-y-auto overscroll-contain p-5 sm:p-6">
        {error ? (
          <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
            {error}
          </p>
        ) : null}

        {successMessage ? (
          <p role="status" aria-live="polite" className="rounded-xl border border-green-200 bg-green-50 p-3 text-sm text-green-900">
            {successMessage}
          </p>
        ) : null}

        <section>
          <h3 className="text-sm font-semibold text-text">Nom</h3>
          <form onSubmit={(event) => void handleSaveName(event)} className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1">
              <label className={labelClasses} htmlFor="quota-edit-nom">Nom de la quota</label>
              <input
                id="quota-edit-nom"
                type="text"
                className={inputClasses}
                value={nom}
                maxLength={120}
                autoComplete="off"
                onChange={(event) => {
                  setNom(event.target.value);
                  setError(null);
                }}
              />
            </div>
            <button
              type="submit"
              disabled={isSavingName || nom.trim() === current.nom}
              className="min-h-11 shrink-0 rounded-xl bg-brand-500 px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-600 disabled:cursor-wait disabled:opacity-60"
            >
              {isSavingName ? 'Desant…' : 'Desa el nom'}
            </button>
          </form>
        </section>

        <section>
          <h3 className="text-sm font-semibold text-text">Seqüència de pagament</h3>
          <p className="mt-0.5 text-xs text-text-secondary">
            És el camp SeqTp del fitxer SEPA: les quotes periòdiques són RCUR i les puntuals, OOFF.
          </p>

          <form onSubmit={(event) => void handleSaveSequence(event)} className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1">
              <label className={labelClasses} htmlFor="quota-edit-sequencia">Seqüència per defecte</label>
              <select
                id="quota-edit-sequencia"
                className={inputClasses}
                value={tipusSequencia}
                onChange={(event) => {
                  setTipusSequencia(event.target.value as TipusSequencia);
                  setError(null);
                }}
              >
                {TIPUS_SEQUENCIA.map((valor) => (
                  <option key={valor} value={valor}>{TIPUS_SEQUENCIA_LABELS[valor]}</option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              disabled={isSavingSequence || tipusSequencia === current.tipusSequenciaDefecte}
              className="min-h-11 shrink-0 rounded-xl bg-brand-500 px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-600 disabled:cursor-wait disabled:opacity-60"
            >
              {isSavingSequence ? 'Desant…' : 'Desa la seqüència'}
            </button>
          </form>
        </section>

        <section>
          <h3 className="text-sm font-semibold text-text">Temporades aplicades</h3>

          {current.temporadesAplicada.length > 0 ? (
            <ul className="mt-2 flex flex-wrap gap-2">
              {current.temporadesAplicada.map((temporada) => (
                <li key={temporada}>
                  <span className="inline-flex items-center gap-1 rounded-full bg-brand-100 py-1 pl-3 pr-1 text-sm font-medium text-brand-900">
                    {temporada}
                    <button
                      type="button"
                      onClick={() => void handleRemoveSeason(temporada)}
                      disabled={removingSeason !== null}
                      aria-label={`Elimina la temporada ${temporada}`}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-full text-brand-700 transition-colors hover:bg-brand-200 disabled:cursor-wait disabled:opacity-60"
                    >
                      ×
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-text-secondary">Aquesta quota no té temporades aplicades.</p>
          )}

          <form onSubmit={(event) => void handleAddSeason(event)} className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1">
              <label className={labelClasses} htmlFor="quota-edit-any-inici">Any inicial</label>
              <input
                id="quota-edit-any-inici"
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={4}
                autoComplete="off"
                className={inputClasses}
                value={anyInici}
                onChange={(event) => {
                  setAnyInici(sanitizeYear(event.target.value));
                  setError(null);
                }}
              />
            </div>
            <div className="flex-1">
              <label className={labelClasses} htmlFor="quota-edit-any-fi">Any final</label>
              <input
                id="quota-edit-any-fi"
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={4}
                autoComplete="off"
                className={inputClasses}
                value={anyFi}
                aria-invalid={temporadaInvalida}
                onChange={(event) => {
                  setAnyFi(sanitizeYear(event.target.value));
                  setError(null);
                }}
              />
            </div>
            <button
              type="submit"
              disabled={isSavingSeason || !isValidTemporada(anyInici, anyFi)}
              className="min-h-11 shrink-0 rounded-xl border border-brand-200 bg-surface px-4 text-sm font-semibold text-brand-700 transition-colors hover:bg-brand-50 disabled:cursor-wait disabled:opacity-60"
            >
              {isSavingSeason ? 'Afegint…' : 'Afegeix'}
            </button>
          </form>

          <p className={`mt-2 text-xs ${temporadaInvalida ? 'text-red-700' : 'text-text-secondary'}`}>
            L’any final ha de ser l’inicial + 1 (per exemple, 2024 i 2025).
          </p>
        </section>
      </div>

      <div className="flex shrink-0 justify-end border-t border-muted p-5 sm:px-6">
        <button
          type="button"
          onClick={onClose}
          disabled={isSavingName || isSavingSeason}
          className="min-h-11 rounded-xl border border-brand-200 bg-surface px-4 text-sm font-semibold text-brand-700 transition-colors hover:bg-brand-50 disabled:cursor-wait disabled:opacity-60"
        >
          Tanca
        </button>
      </div>
    </dialog>
  );
}
