import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { RemesaDetallDTO } from 'shared';
import { ApiError, apiGet, apiPost } from '../../lib/api';
import { formatCurrency } from '../../lib/format';
import { LoadingSkeleton, QueryError } from '../ui/QueryFeedback';

interface RemesaConciliarDialogProps {
  remesaId: string;
  onClose: () => void;
  // Avisa la pàgina del resultat de la conciliació.
  onConciliada: (resposta: { pagats: number; retornats: number }) => void;
}

const inputClasses = 'mt-1.5 min-h-11 w-full rounded-xl border border-brand-200 bg-surface px-3 py-2 text-sm text-text transition-colors hover:border-brand-400 focus-visible:ring-2 focus-visible:ring-accent-500';

export function RemesaConciliarDialog({ remesaId, onClose, onConciliada }: RemesaConciliarDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  // Ids dels rebuts que el banc ha retornat i el motiu de cadascun.
  const [retornats, setRetornats] = useState<Record<string, string>>({});
  // Número de soci exacte: tota la cadena ha de coincidir amb el número.
  const [numeroSoci, setNumeroSoci] = useState('');
  // Text buscat al nom i al correu de l'usuari del rebut.
  const [cerca, setCerca] = useState('');
  // Referència SEPA del rebut (EndToEndId): el banc la retorna quan és retornat.
  const [referencia, setReferencia] = useState('');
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

  const remesaQuery = useQuery({
    queryKey: ['remeses', 'detall', remesaId],
    queryFn: () => apiGet<RemesaDetallDTO>(`/remeses/${remesaId}`),
  });

  const remesa = remesaQuery.data;

  // Filtre de la llista de rebuts. Els tres camps són independents i es
  // combinen amb AND:
  //  - Número de soci: coincideix sencer (el «2» no és el «12»).
  //  - Nom complet: coincideix parcialment al nom o al correu.
  //  - Referència SEPA: coincideix parcialment a l'EndToEndId. El banc
  //    retorna la referència del rebut, i és el que permet trobar ràpidament
  //    els rebuts retornats quan la remesa en té molts.
  const rebutsFiltrats = useMemo(() => {
    const tots = remesa?.pagaments ?? [];
    const numeroSociNormalitzat = numeroSoci.trim().toLowerCase();
    const cercaNormalitzada = cerca.trim().toLowerCase();
    const referenciaNormalitzada = referencia.trim().toLowerCase();

    return tots.filter((pagament) => {
      if (numeroSociNormalitzat) {
        const valor = pagament.usuariNumeroSoci?.toLowerCase();
        if (valor !== numeroSociNormalitzat) return false;
      }

      if (cercaNormalitzada) {
        const coincideix = [pagament.usuariNom, pagament.usuariEmail]
          .filter((valor): valor is string => Boolean(valor))
          .some((valor) => valor.toLowerCase().includes(cercaNormalitzada));
        if (!coincideix) return false;
      }

      if (referenciaNormalitzada) {
        const valor = pagament.idExtremAExtrem?.toLowerCase();
        if (!valor || !valor.includes(referenciaNormalitzada)) return false;
      }

      return true;
    });
  }, [remesa, numeroSoci, cerca, referencia]);

  function toggleRetornat(pagamentId: string) {
    setRetornats((current) => {
      const next = { ...current };
      if (next[pagamentId] !== undefined) {
        delete next[pagamentId];
      } else {
        next[pagamentId] = '';
      }
      return next;
    });
  }

  async function handleSubmit() {
    setIsSaving(true);
    setError(null);

    try {
      const resposta = await apiPost<{ pagats: number; retornats: number }>(`/remeses/${remesaId}/conciliar`, {
        pagamentsRetornats: Object.entries(retornats).map(([pagamentId, motiu]) => ({
          pagamentId,
          ...(motiu.trim() ? { motiu: motiu.trim() } : {}),
        })),
      });

      onConciliada(resposta);
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : 'No s’ha pogut conciliar la remesa.');
    } finally {
      setIsSaving(false);
    }
  }

  const retornatsCount = Object.keys(retornats).length;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="remesa-conciliar-dialog-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!isSaving) onClose();
      }}
      onClick={handleBackdropClick}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-2xl overflow-hidden rounded-2xl bg-surface p-0 text-text shadow-2xl backdrop:bg-brand-900/60 backdrop:backdrop-blur-sm open:flex open:flex-col"
    >
      <header className="flex shrink-0 items-start justify-between gap-4 border-b border-muted bg-brand-50 px-5 py-4 sm:px-6">
        <div className="min-w-0">
          <h2 id="remesa-conciliar-dialog-title" className="text-lg font-semibold text-text">Concilia la remesa</h2>
          <p className="mt-0.5 text-xs text-text-secondary">
            Marca els rebuts que el banc ha retornat. La resta passen a pagats.
          </p>
        </div>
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

      <div className="min-h-0 overflow-y-auto overscroll-contain p-5 sm:p-6">
        {error ? (
          <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
            {error}
          </p>
        ) : null}

        {remesaQuery.isLoading ? <LoadingSkeleton rows={3} label="Carregant els rebuts…" /> : null}

        {remesaQuery.isError ? (
          <QueryError
            message={remesaQuery.error instanceof ApiError
              ? remesaQuery.error.message
              : 'No s’ha pogut carregar la remesa.'}
            onRetry={() => void remesaQuery.refetch()}
            isRetrying={remesaQuery.isRefetching}
          />
        ) : null}

        {remesa ? (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="block text-sm font-medium text-text" htmlFor="remesa-conciliar-numero-soci">
                  Número de soci
                </label>
                <input
                  id="remesa-conciliar-numero-soci"
                  type="text"
                  autoComplete="off"
                  className={inputClasses}
                  value={numeroSoci}
                  onChange={(event) => setNumeroSoci(event.target.value)}
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-text" htmlFor="remesa-conciliar-cerca">
                  Nom complet
                </label>
                <input
                  id="remesa-conciliar-cerca"
                  type="search"
                  autoComplete="off"
                  placeholder="Busca el rebut"
                  className={inputClasses}
                  value={cerca}
                  onChange={(event) => setCerca(event.target.value)}
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-text" htmlFor="remesa-conciliar-referencia">
                  Referència SEPA
                </label>
                <input
                  id="remesa-conciliar-referencia"
                  type="search"
                  autoComplete="off"
                  placeholder="EndToEndId"
                  className={inputClasses}
                  value={referencia}
                  onChange={(event) => setReferencia(event.target.value)}
                />
              </div>
            </div>

            <p className="text-xs text-text-secondary">
              {rebutsFiltrats.length === remesa.pagaments.length
                ? `${remesa.pagaments.length} rebuts a la remesa.`
                : `Mostrant ${rebutsFiltrats.length} de ${remesa.pagaments.length} rebuts.`}
            </p>

            <ul className="space-y-3">
            {rebutsFiltrats.map((pagament) => {
              const isRetornat = retornats[pagament.id] !== undefined;

              return (
                <li key={pagament.id} className="rounded-xl border border-brand-100 p-3">
                  <label className="flex min-h-11 cursor-pointer items-center gap-3">
                    <input
                      type="checkbox"
                      className="h-5 w-5 shrink-0 rounded border-brand-300 text-brand-600 focus-visible:ring-2 focus-visible:ring-accent-500"
                      checked={isRetornat}
                      onChange={() => toggleRetornat(pagament.id)}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium text-text">
                        {pagament.usuariNumeroSoci ?? pagament.usuariEmail}
                        {pagament.usuariNom ? ` · ${pagament.usuariNom}` : ''}
                      </span>
                      <span className="block text-xs text-text-secondary">
                        {pagament.concepte} · {formatCurrency(pagament.preu)}
                      </span>
                    </span>
                  </label>

                  {isRetornat ? (
                    <div className="mt-2">
                      <label className="block text-xs font-medium text-text-secondary" htmlFor={`motiu-${pagament.id}`}>
                        Motiu del retorn
                      </label>
                      <input
                        id={`motiu-${pagament.id}`}
                        type="text"
                        maxLength={255}
                        placeholder="p. ex. AM04 - Saldo insuficient"
                        className={inputClasses}
                        value={retornats[pagament.id] ?? ''}
                        onChange={(event) =>
                          setRetornats((current) => ({ ...current, [pagament.id]: event.target.value }))
                        }
                      />
                    </div>
                  ) : null}
                </li>
              );
            })}
            </ul>
          </div>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-muted p-5 sm:p-6">
        <p role="status" className="text-sm text-text-secondary">
          {retornatsCount === 0
            ? 'Tots els rebuts passaran a pagats.'
            : `${retornatsCount} ${retornatsCount === 1 ? 'rebut serà' : 'rebuts seran'} retornats.`}
        </p>

        <div className="flex flex-wrap justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="min-h-11 rounded-xl border border-brand-200 bg-surface px-4 text-sm font-semibold text-brand-700 transition-colors hover:bg-brand-50 disabled:cursor-wait disabled:opacity-60"
          >
            Cancel·la
          </button>
          <button
            type="button"
            onClick={() => void handleSubmit()}
            disabled={isSaving || remesaQuery.isLoading}
            className="min-h-11 rounded-xl bg-brand-500 px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-600 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSaving ? 'Conciliant…' : 'Concilia'}
          </button>
        </div>
      </div>
    </dialog>
  );
}
