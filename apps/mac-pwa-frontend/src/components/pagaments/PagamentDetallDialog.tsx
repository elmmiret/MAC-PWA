import { useEffect, useRef, type MouseEvent, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { PagamentDetallDTO } from 'shared';
import { ApiError, apiGet } from '../../lib/api';
import { formatCurrency, formatDate, formatDateTime } from '../../lib/format';
import { formatPagamentConcepte } from '../../lib/pagaments';
import { LoadingSkeleton, QueryError } from '../ui/QueryFeedback';
import { PagamentStatusIcon } from './PagamentStatusIcon';

interface PagamentDetallDialogProps {
  pagamentId: string;
  onClose: () => void;
}

// Etiqueta d'un camp del detall.
const labelClasses = 'text-xs font-medium uppercase tracking-wide text-text-secondary';
const valueClasses = 'mt-0.5 break-words text-sm text-text';

// Fila d'un camp del detall (etiqueta a l'esquerra, valor a la dreta).
function DetallField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className={labelClasses}>{label}</dt>
      <dd className={valueClasses}>{children}</dd>
    </div>
  );
}

// Diàleg amb tota la informació d'un rebut: l'import i l'estat, les dates, el
// concepte, la referència SEPA, la remesa on ha entrat, les dades de l'usuari (amb
// les dades bancàries) i els reintents del cobrament.
export function PagamentDetallDialog({ pagamentId, onClose }: PagamentDetallDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  function handleBackdropClick(event: MouseEvent<HTMLDialogElement>) {
    if (event.target === event.currentTarget) onClose();
  }

  // El detall es torna a llegir quan es canvia el pagament (marcar-lo pagat,
  // cancel·lar-lo o reintentar-lo), perquè la clau cau sota el prefix ['pagaments'].
  const detallQuery = useQuery({
    queryKey: ['pagaments', 'detall', pagamentId],
    queryFn: () => apiGet<PagamentDetallDTO>(`/pagaments/detall/${pagamentId}`),
  });

  const pagament = detallQuery.data;
  const errorMessage = detallQuery.error instanceof ApiError
    ? detallQuery.error.message
    : 'No s’ha pogut carregar el detall del pagament.';

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="pagament-detall-dialog-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={handleBackdropClick}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-2xl overflow-hidden rounded-2xl bg-surface p-0 text-text shadow-2xl backdrop:bg-brand-900/60 backdrop:backdrop-blur-sm open:flex open:flex-col"
    >
      <header className="flex shrink-0 items-start justify-between gap-4 border-b border-muted bg-brand-50 px-5 py-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          {pagament ? <PagamentStatusIcon estat={pagament.estat} /> : null}
          <div className="min-w-0">
            <h2 id="pagament-detall-dialog-title" className="text-lg font-semibold text-text">
              Detall del pagament
            </h2>
            {pagament ? (
              <p className="mt-0.5 truncate text-xs text-text-secondary">
                {pagament.usuariNumeroSoci ?? pagament.usuariEmail} · {pagament.quotaConfigNom}
              </p>
            ) : null}
          </div>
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

      <div className="min-h-0 overflow-y-auto overscroll-contain p-5 sm:p-6">
        {detallQuery.isLoading ? <LoadingSkeleton rows={3} label="Carregant el detall del pagament…" /> : null}

        {detallQuery.isError ? <QueryError message={errorMessage} onRetry={() => void detallQuery.refetch()} /> : null}

        {pagament ? (
          <div className="space-y-6">
            <section aria-labelledby="pagament-detall-rebut">
              <h3 id="pagament-detall-rebut" className="mb-3 text-sm font-semibold text-text">Rebut</h3>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
                <DetallField label="Import">{formatCurrency(pagament.preu)}</DetallField>
                <DetallField label="Estat">
                  <span className="inline-flex items-center gap-2">
                    <PagamentStatusIcon estat={pagament.estat} />
                    {pagament.estat}
                  </span>
                </DetallField>
                <DetallField label="Mètode">{pagament.metodePagament}</DetallField>
                <DetallField label="Període facturat">{pagament.periodeFacturacio}</DetallField>
                <DetallField label="Intent">{pagament.numeroIntent}</DetallField>
                <DetallField label="Seqüència SEPA">{pagament.tipusSequencia}</DetallField>
                <DetallField label="Venciment">{formatDate(pagament.dataLimit)}</DetallField>
                <DetallField label="Creat">{formatDateTime(pagament.createdAt)}</DetallField>
                <DetallField label="Pagat el">
                  {pagament.dataPagament ? formatDateTime(pagament.dataPagament) : '—'}
                </DetallField>
                <DetallField label="Referència SEPA">
                  {pagament.idExtremAExtrem ?? '—'}
                </DetallField>
                <DetallField label="Retornat el">
                  {pagament.retornatEl ? formatDateTime(pagament.retornatEl) : '—'}
                </DetallField>
                <DetallField label="Motiu del retorn">{pagament.motiuRetorn ?? '—'}</DetallField>
                <DetallField label="Concepte">
                  {formatPagamentConcepte(pagament.concepte, pagament.createdAt)}
                </DetallField>
              </dl>
            </section>

            <section aria-labelledby="pagament-detall-usuari">
              <h3 id="pagament-detall-usuari" className="mb-3 text-sm font-semibold text-text">Usuari</h3>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
                <DetallField label="Número de soci">{pagament.usuariNumeroSoci ?? '—'}</DetallField>
                <DetallField label="Nom">{pagament.usuariNom ?? '—'}</DetallField>
                <DetallField label="Correu">{pagament.usuariEmail}</DetallField>
                <DetallField label="Mètode per defecte">{pagament.usuariMetodePagamentDefecte}</DetallField>
                <DetallField label="IBAN">{pagament.usuariIban ?? '—'}</DetallField>
                <DetallField label="Titular del compte">{pagament.usuariNomTitularCompte ?? '—'}</DetallField>
                <DetallField label="DNI/NIE del titular">{pagament.usuariDniTitularCompte ?? '—'}</DetallField>
              </dl>
            </section>

            <section aria-labelledby="pagament-detall-quota">
              <h3 id="pagament-detall-quota" className="mb-3 text-sm font-semibold text-text">Quota</h3>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
                <DetallField label="Quota">{pagament.quotaConfigNom}</DetallField>
                <DetallField label="Tipus">{pagament.quotaConfigTipus}</DetallField>
                <DetallField label="Preu base">{formatCurrency(pagament.quotaConfigPreuBase)}</DetallField>
                <DetallField label="Categoria">{pagament.categoriaTipus}</DetallField>
              </dl>
            </section>

            <section aria-labelledby="pagament-detall-remesa">
              <h3 id="pagament-detall-remesa" className="mb-3 text-sm font-semibold text-text">Remesa SEPA</h3>
              {pagament.remesaId ? (
                <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
                  <DetallField label="Nom">{pagament.remesaNom ?? '—'}</DetallField>
                  <DetallField label="MsgId">{pagament.remesaIdMissatge ?? '—'}</DetallField>
                  <DetallField label="Estat">{pagament.remesaEstat ?? '—'}</DetallField>
                </dl>
              ) : (
                <p className="text-sm text-text-secondary">El rebut encara no ha entrat en cap remesa.</p>
              )}
            </section>

            <section aria-labelledby="pagament-detall-reintents">
              <h3 id="pagament-detall-reintents" className="mb-3 text-sm font-semibold text-text">Reintents</h3>
              {pagament.reintents.length === 0 ? (
                <p className="text-sm text-text-secondary">Aquest rebut no té cap reintent.</p>
              ) : (
                <ul className="space-y-2">
                  {pagament.reintents.map((reintent) => (
                    <li
                      key={reintent.id}
                      className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-brand-100 bg-brand-50/60 px-3 py-2 text-sm"
                    >
                      <span className="inline-flex items-center gap-2">
                        <PagamentStatusIcon estat={reintent.estat} />
                        {reintent.estat}
                      </span>
                      <span className="tabular-nums">{formatCurrency(reintent.preu)}</span>
                      <span className="text-text-secondary">Venciment {formatDate(reintent.dataLimit)}</span>
                      {reintent.idExtremAExtrem ? (
                        <span className="text-xs text-text-secondary">{reintent.idExtremAExtrem}</span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
              {pagament.pagamentReintentatId ? (
                <p className="mt-2 text-xs text-text-secondary">
                  Aquest rebut és un reintent del rebut{' '}
                  <span className="break-all">{pagament.pagamentReintentatId}</span>.
                </p>
              ) : null}
            </section>
          </div>
        ) : null}
      </div>
    </dialog>
  );
}
