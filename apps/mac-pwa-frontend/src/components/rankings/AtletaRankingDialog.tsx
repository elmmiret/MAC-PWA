import { useEffect, useRef, useState, type FormEvent, type MouseEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import type {
  AtletaRankingListResponseDTO,
  PaginatedUsuarisResponseDTO,
  RankingListResponseDTO,
  UsuariResponseDTO,
} from 'shared';
import { ApiError, apiGet, apiPatch, apiPost } from '../../lib/api';
import { todayInAppTimeZone } from '../../lib/date';
import {
  PROVA_TIPUS_LABELS,
  formatEsperatMarca,
  isValidMarca,
  unitatMarca,
  type ProvaTipus,
} from '../../lib/rankings-filters';

interface AtletaRankingDialogProps {
  // En mode «edit» l'atleta no es pot canviar: el backend només accepta la
  // localitat, la data i la marca.
  mode: 'create' | 'edit';
  ranking: RankingListResponseDTO;
  atleta?: AtletaRankingListResponseDTO;
  onClose: () => void;
  onSaved: (message: string) => void;
}

const inputClasses =
  'mt-1.5 min-h-11 w-full rounded-xl border border-brand-200 bg-surface px-3 py-2 text-sm text-text transition-colors hover:border-brand-400 focus-visible:ring-2 focus-visible:ring-accent-500';
const labelClasses = 'block text-sm font-medium text-text';

export function AtletaRankingDialog({
  mode,
  ranking,
  atleta,
  onClose,
  onSaved,
}: AtletaRankingDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [cerca, setCerca] = useState('');
  const [usuari, setUsuari] = useState<UsuariResponseDTO | null>(null);
  const [localitatMarca, setLocalitatMarca] = useState(atleta?.localitatMarca ?? '');
  const [dataMarca, setDataMarca] = useState(atleta?.dataMarca.slice(0, 10) ?? '');
  const [marca, setMarca] = useState(atleta?.marcaFormatada ?? '');
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  // Cerca de l'atleta: només pel número de soci. La cerca és parcial (el
  // filtre «numeroSociCerca»), de manera que un «1» troba el «1», el «11» i
  // el «201», però mai un usuari que només tingui un «1» al nom.
  const cercaTrim = cerca.trim();
  const cercaQuery = useQuery({
    queryKey: ['cercaAtletaNumeroSoci', cercaTrim],
    queryFn: () =>
      apiGet<PaginatedUsuarisResponseDTO>(
        `/usuaris/allUsuaris/paginated?numeroSociCerca=${encodeURIComponent(cercaTrim)}&limit=100`,
      ),
    enabled: mode === 'create' && cercaTrim.length > 0,
  });

  const tipus = ranking.tipus as ProvaTipus;
  const unitat = unitatMarca(tipus);

  function handleBackdropClick(event: MouseEvent<HTMLDialogElement>) {
    if (event.target === event.currentTarget && !isSaving) onClose();
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (mode === 'create' && !usuari) {
      setError('Selecciona l’atleta del ranking.');
      return;
    }

    if (!localitatMarca.trim()) {
      setError('La localitat de la marca és obligatòria.');
      return;
    }

    if (!dataMarca) {
      setError('La data de la marca és obligatòria.');
      return;
    }

    if (dataMarca > todayInAppTimeZone()) {
      setError('La data de la marca no pot ser posterior a avui.');
      return;
    }

    if (!isValidMarca(tipus, marca)) {
      setError(
        `La marca no té un format vàlid. Per a aquest tipus de prova s'escriu així: ${formatEsperatMarca(tipus)}.`,
      );
      return;
    }

    setIsSaving(true);
    setError(null);

    try {
      if (mode === 'edit' && atleta) {
        await apiPatch(`/atletaRankings/${atleta.id}`, {
          localitatMarca: localitatMarca.trim(),
          dataMarca,
          marca: marca.trim(),
        });
        onSaved('S’ha actualitzat la marca.');
        return;
      }

      await apiPost('/atletaRankings', {
        usuariId: usuari?.id,
        rankingId: ranking.id,
        localitatMarca: localitatMarca.trim(),
        dataMarca,
        marca: marca.trim(),
      });
      onSaved('S’ha afegit la marca al ranking.');
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : 'No s’ha pogut desar la marca.');
    } finally {
      setIsSaving(false);
    }
  }

  const resultats = cercaQuery.data?.data ?? [];

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="atleta-ranking-dialog-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!isSaving) onClose();
      }}
      onClick={handleBackdropClick}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg overflow-hidden rounded-2xl bg-surface p-0 text-text shadow-2xl backdrop:bg-brand-900/60 backdrop:backdrop-blur-sm open:flex open:flex-col"
    >
      <header className="flex shrink-0 items-start justify-between gap-4 border-b border-muted bg-brand-50 px-5 py-4 sm:px-6">
        <div className="min-w-0">
          <h2 id="atleta-ranking-dialog-title" className="text-lg font-semibold text-text">
            {mode === 'edit' ? 'Edita la marca' : 'Afegeix un atleta'}
          </h2>
          <p className="mt-1 truncate text-sm text-text-secondary">
            {ranking.nom} · {PROVA_TIPUS_LABELS[tipus] ?? ranking.tipus}
          </p>
        </div>
        <button
          type="button"
          aria-label="Tanca la finestra"
          onClick={onClose}
          disabled={isSaving}
          className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl text-2xl leading-none text-brand-700 transition-colors hover:bg-brand-100 disabled:opacity-60"
        >
          ×
        </button>
      </header>

      <form onSubmit={(event) => void handleSubmit(event)} className="min-h-0 overflow-y-auto overscroll-contain p-5 sm:p-6">
        <div className="space-y-4">
          {mode === 'create' ? (
            <div>
              <label className={labelClasses} htmlFor="atleta-cerca">Atleta</label>
              <input
                id="atleta-cerca"
                type="search"
                className={inputClasses}
                value={cerca}
                maxLength={100}
                autoComplete="off"
                placeholder="Número de soci"
                onChange={(event) => {
                  setCerca(event.target.value);
                  setError(null);
                }}
              />
              <p className="mt-1.5 text-xs text-text-secondary">
                Escriu el número de soci de l&apos;atleta. L&apos;atleta ha de ser d&apos;una categoria
                competitiva i del mateix sexe que el ranking.
              </p>

              {usuari ? (
                <p className="mt-2 rounded-xl border border-brand-200 bg-brand-50 px-3 py-2 text-sm text-text">
                  <strong>{usuari.numeroSoci ?? usuari.emailPrincipal}</strong>
                  {usuari.nom ? ` · ${[usuari.nom, usuari.cognom1, usuari.cognom2].filter(Boolean).join(' ')}` : ''}
                  <button
                    type="button"
                    onClick={() => setUsuari(null)}
                    className="ml-2 min-h-11 text-sm font-semibold text-brand-700 underline underline-offset-2"
                  >
                    Tria&apos;ne un altre
                  </button>
                </p>
              ) : null}

              {cercaTrim && !cercaQuery.isLoading ? (
                <ul className="mt-2 max-h-56 space-y-1 overflow-y-auto">
                  {resultats.length === 0 ? (
                    <li className="rounded-xl border border-brand-100 bg-surface/60 px-3 py-2 text-sm text-text-secondary">
                      No s&apos;ha trobat cap usuari amb el número de soci «{cercaTrim}».
                    </li>
                  ) : (
                    resultats.map((usuari) => {
                      const nomComplet = [usuari.nom, usuari.cognom1, usuari.cognom2]
                        .filter(Boolean)
                        .join(' ');
                      return (
                        <li key={usuari.id}>
                          <button
                            type="button"
                            onClick={() => setUsuari(usuari)}
                            className="flex min-h-11 w-full items-center justify-between gap-3 rounded-xl border border-brand-100 bg-surface px-3 py-2 text-left text-sm transition-colors hover:bg-brand-50"
                          >
                            <span className="min-w-0">
                              <span className="block font-semibold text-text">
                                {usuari.numeroSoci ?? usuari.emailPrincipal}
                              </span>
                              <span className="block truncate text-text-secondary">
                                {nomComplet || 'Sense nom'}
                                {usuari.categoriaTipus ? ` · ${usuari.categoriaTipus}` : ''}
                                {usuari.sexe ? ` · ${usuari.sexe === 'F' ? 'Femení' : 'Masculí'}` : ''}
                              </span>
                            </span>
                          </button>
                        </li>
                      );
                    })
                  )}
                </ul>
              ) : null}
            </div>
          ) : (
            <div>
              <span className={labelClasses}>Atleta</span>
              <p className="mt-1.5 text-sm text-text">
                {atleta?.numeroSoci ?? '—'} ·{' '}
                {[atleta?.nom, atleta?.cognom1, atleta?.cognom2].filter(Boolean).join(' ') || 'Sense nom'}
              </p>
            </div>
          )}

          <div>
            <label className={labelClasses} htmlFor="atleta-localitat">Localitat</label>
            <input
              id="atleta-localitat"
              type="text"
              className={inputClasses}
              value={localitatMarca}
              maxLength={120}
              autoComplete="off"
              onChange={(event) => {
                setLocalitatMarca(event.target.value);
                setError(null);
              }}
            />
          </div>

          <div>
            <label className={labelClasses} htmlFor="atleta-data">Data de la marca</label>
            <input
              id="atleta-data"
              type="date"
              className={inputClasses}
              value={dataMarca}
              max={todayInAppTimeZone()}
              onChange={(event) => {
                setDataMarca(event.target.value);
                setError(null);
              }}
            />
          </div>

          <div>
            <label className={labelClasses} htmlFor="atleta-marca">
              Marca{unitat ? ` (${unitat})` : ''}
            </label>
            <input
              id="atleta-marca"
              type="text"
              className={inputClasses}
              value={marca}
              autoComplete="off"
              placeholder={formatEsperatMarca(tipus)}
              onChange={(event) => {
                setMarca(event.target.value);
                setError(null);
              }}
            />
            <p className="mt-1.5 text-xs text-text-secondary">
              Format del tipus de prova: {formatEsperatMarca(tipus)}
              {unitat ? ` (${unitat})` : ''}.
            </p>
          </div>

          {error ? (
            <p role="alert" className="rounded-xl border border-red-300 bg-red-50 p-3 text-sm font-medium text-red-900">
              {error}
            </p>
          ) : null}
        </div>

        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="min-h-11 rounded-xl border border-brand-200 px-4 text-sm font-semibold text-brand-700 transition-colors hover:bg-brand-50 disabled:opacity-60"
          >
            Cancel·la
          </button>
          <button
            type="submit"
            disabled={isSaving}
            className="min-h-11 rounded-xl bg-brand-500 px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-600 disabled:cursor-wait disabled:opacity-60"
          >
            {isSaving ? 'Desant…' : mode === 'edit' ? 'Desa' : 'Afegeix'}
          </button>
        </div>
      </form>
    </dialog>
  );
}
