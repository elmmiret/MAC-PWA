import { useEffect, useRef, useState, type FormEvent, type MouseEvent } from 'react';
import type { CategoriaResponseDTO, CategoriaTipus, ProvaResponseDTO, RankingListResponseDTO } from 'shared';
import { ApiError, apiPatch, apiPost } from '../../lib/api';
import { CATEGORIES_OFICIALS } from '../../lib/categorias';
import { PROVA_TIPUS_LABELS, RANKING_SEXE_LABELS, type ProvaTipus } from '../../lib/rankings-filters';

interface RankingDialogProps {
  // En mode «edit» només es pot canviar el nom: el tipus el decideix la prova i
  // el backend no admet canviar la categoria, la prova ni el sexe.
  mode: 'create' | 'edit';
  ranking?: RankingListResponseDTO;
  categories: CategoriaResponseDTO[];
  probes: ProvaResponseDTO[];
  onClose: () => void;
  onSaved: (message: string) => void;
}

const inputClasses =
  'mt-1.5 min-h-11 w-full rounded-xl border border-brand-200 bg-surface px-3 py-2 text-sm text-text transition-colors hover:border-brand-400 focus-visible:ring-2 focus-visible:ring-accent-500';
const labelClasses = 'block text-sm font-medium text-text';

export function RankingDialog({ mode, ranking, categories, probes, onClose, onSaved }: RankingDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [nom, setNom] = useState(ranking?.nom ?? '');
  const [sexe, setSexe] = useState<'M' | 'F'>(ranking?.sexe === 'F' ? 'F' : 'M');
  const [categoriaId, setCategoriaId] = useState(ranking?.categoriaId ?? '');
  const [provaId, setProvaId] = useState(ranking?.provaId ?? '');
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

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const nomTrim = nom.trim();
    if (!nomTrim) {
      setError('El nom del ranking és obligatori.');
      return;
    }

    if (mode === 'create' && (!categoriaId || !provaId)) {
      setError('Selecciona la categoria i la prova del ranking.');
      return;
    }

    setIsSaving(true);
    setError(null);

    try {
      if (mode === 'edit' && ranking) {
        await apiPatch(`/rankings/${ranking.id}`, { nom: nomTrim });
        onSaved(`S’ha canviat el nom del ranking a «${nomTrim}».`);
        return;
      }

      await apiPost('/rankings', {
        nom: nomTrim,
        sexe,
        categoriaId,
        provaId,
      });
      onSaved(`S’ha creat el ranking «${nomTrim}».`);
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : 'No s’ha pogut desar el ranking.');
    } finally {
      setIsSaving(false);
    }
  }

  // Només les categories competitives poden tenir rankings.
  const categoriesCompetitives = categories.filter((categoria) =>
    CATEGORIES_OFICIALS.includes(categoria.tipus as CategoriaTipus),
  );

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="ranking-dialog-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!isSaving) onClose();
      }}
      onClick={handleBackdropClick}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg overflow-hidden rounded-2xl bg-surface p-0 text-text shadow-2xl backdrop:bg-brand-900/60 backdrop:backdrop-blur-sm open:flex open:flex-col"
    >
      <header className="flex shrink-0 items-start justify-between gap-4 border-b border-muted bg-brand-50 px-5 py-4 sm:px-6">
        <h2 id="ranking-dialog-title" className="text-lg font-semibold text-text">
          {mode === 'edit' ? 'Edita el ranking' : 'Nou ranking'}
        </h2>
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
          <div>
            <label className={labelClasses} htmlFor="ranking-nom">Nom</label>
            <input
              id="ranking-nom"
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

          {mode === 'create' ? (
            <>
              <div>
                <label className={labelClasses} htmlFor="ranking-sexe">Sexe</label>
                <select
                  id="ranking-sexe"
                  className={inputClasses}
                  value={sexe}
                  onChange={(event) => setSexe(event.target.value as 'M' | 'F')}
                >
                  {(Object.keys(RANKING_SEXE_LABELS) as ('M' | 'F')[]).map((valor) => (
                    <option key={valor} value={valor}>
                      {RANKING_SEXE_LABELS[valor]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className={labelClasses} htmlFor="ranking-categoria">Categoria</label>
                <select
                  id="ranking-categoria"
                  className={inputClasses}
                  value={categoriaId}
                  onChange={(event) => setCategoriaId(event.target.value)}
                >
                  <option value="">Selecciona una categoria</option>
                  {categoriesCompetitives.map((categoria) => (
                    <option key={categoria.id} value={categoria.id}>
                      {categoria.tipus}
                    </option>
                  ))}
                </select>
                <p className="mt-1.5 text-xs text-text-secondary">
                  Només les categories competitives poden tenir rankings.
                </p>
              </div>

              <div>
                <label className={labelClasses} htmlFor="ranking-prova">Prova</label>
                <select
                  id="ranking-prova"
                  className={inputClasses}
                  value={provaId}
                  onChange={(event) => setProvaId(event.target.value)}
                >
                  <option value="">Selecciona una prova</option>
                  {probes.map((prova) => (
                    <option key={prova.id} value={prova.id}>
                      {prova.nom} ({PROVA_TIPUS_LABELS[prova.tipus as ProvaTipus] ?? prova.tipus})
                    </option>
                  ))}
                </select>
                <p className="mt-1.5 text-xs text-text-secondary">
                  El tipus de la marca el decideix la prova.
                </p>
              </div>
            </>
          ) : (
            <p className="text-sm text-text-secondary">
              Només es pot canviar el nom. La categoria, la prova i el sexe defineixen el ranking.
            </p>
          )}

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
            {isSaving ? 'Desant…' : mode === 'edit' ? 'Desa' : 'Crea el ranking'}
          </button>
        </div>
      </form>
    </dialog>
  );
}
