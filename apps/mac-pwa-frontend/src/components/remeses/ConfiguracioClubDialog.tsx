import { useEffect, useRef, useState, type ChangeEvent, type FormEvent, type MouseEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { ConfiguracioClubResponseDTO, UpdateConfiguracioClubDTO } from 'shared';
import { ApiError, apiGet, apiPut } from '../../lib/api';
import { esborraImatge, preparaImatge, pujaImatge } from '../../lib/imatges';
import { LoadingSkeleton, QueryError } from '../ui/QueryFeedback';

interface ConfiguracioClubDialogProps {
  onClose: () => void;
  // Avisa la pàgina que la configuració s'ha desat.
  onSaved: (configuracio: ConfiguracioClubResponseDTO) => void;
}

const inputClasses = 'mt-1.5 min-h-11 w-full rounded-xl border border-brand-200 bg-surface px-3 py-2 text-sm text-text transition-colors hover:border-brand-400 focus-visible:ring-2 focus-visible:ring-accent-500';
const labelClasses = 'block text-sm font-medium text-text';

// Dades del creditor SEPA del club: surten al fitxer XML de cada remesa.
type FormState = {
  nomPresentador: string;
  idPresentador: string;
  nomCreditor: string;
  paisCreditor: string;
  adrecaCreditor: string;
  ibanCreditor: string;
  bicCreditor: string;
  idCreditorSepa: string;
  nomCreditorFinal: string;
  idCreditorFinal: string;
  apuntamentAgrupat: boolean;
  // URL del logotip del club (pot ser buida).
  logotip: string | null;
};

const EMPTY_FORM: FormState = {
  nomPresentador: '',
  idPresentador: '',
  nomCreditor: '',
  paisCreditor: 'ES',
  adrecaCreditor: '',
  ibanCreditor: '',
  bicCreditor: '',
  idCreditorSepa: '',
  nomCreditorFinal: '',
  idCreditorFinal: '',
  apuntamentAgrupat: false,
  logotip: null,
};

// Converteix la configuració del backend en l'estat del formulari.
function toFormState(configuracio: ConfiguracioClubResponseDTO | null): FormState {
  if (!configuracio) return EMPTY_FORM;

  return {
    nomPresentador: configuracio.nomPresentador,
    idPresentador: configuracio.idPresentador,
    nomCreditor: configuracio.nomCreditor,
    paisCreditor: configuracio.paisCreditor,
    adrecaCreditor: configuracio.adrecaCreditor,
    ibanCreditor: configuracio.ibanCreditor,
    bicCreditor: configuracio.bicCreditor,
    idCreditorSepa: configuracio.idCreditorSepa,
    nomCreditorFinal: configuracio.nomCreditorFinal,
    idCreditorFinal: configuracio.idCreditorFinal,
    apuntamentAgrupat: configuracio.apuntamentAgrupat,
    logotip: configuracio.logotip,
  };
}

export function ConfiguracioClubDialog({ onClose, onSaved }: ConfiguracioClubDialogProps) {
  const configuracioQuery = useQuery({
    queryKey: ['configuracioClub'],
    queryFn: () => apiGet<ConfiguracioClubResponseDTO | null>('/configuracioClub'),
  });

  return (
    <>
      {configuracioQuery.isLoading ? (
        <div className="rounded-2xl border border-brand-100 bg-surface p-4">
          <LoadingSkeleton rows={3} label="Carregant la configuració…" />
        </div>
      ) : null}

      {configuracioQuery.isError ? (
        <QueryError
          message={configuracioQuery.error instanceof ApiError
            ? configuracioQuery.error.message
            : 'No s’ha pogut carregar la configuració.'}
          onRetry={() => void configuracioQuery.refetch()}
          isRetrying={configuracioQuery.isRefetching}
        />
      ) : null}

      {configuracioQuery.isSuccess ? (
        <ConfiguracioClubForm
          configuracio={configuracioQuery.data ?? null}
          onClose={onClose}
          onSaved={onSaved}
        />
      ) : null}
    </>
  );
}

interface ConfiguracioClubFormProps {
  configuracio: ConfiguracioClubResponseDTO | null;
  onClose: () => void;
  onSaved: (configuracio: ConfiguracioClubResponseDTO) => void;
}

// Formulari de la configuració SEPA del club. Es monta quan la configuració
// ja s'ha carregat, de manera que l'estat inicial ve del servidor.
function ConfiguracioClubForm({ configuracio, onClose, onSaved }: ConfiguracioClubFormProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [form, setForm] = useState<FormState>(() => toFormState(configuracio));
  // Camí del logotip pujat en aquesta sessió (per poder-lo esborrar del Storage
  // si el diàleg es cancel·la i el fitxer queda orfe).
  const [logotipPujat, setLogotipPujat] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isUploading, setIsUploading] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  // En cancel·lar, el logotip pujat en aquesta sessió s'esborra del Storage:
  // el backend només esborra el logotip antic quan la configuració es desa.
  function tanca() {
    if (logotipPujat) {
      void esborraImatge(logotipPujat);
    }
    onClose();
  }

  function handleBackdropClick(event: MouseEvent<HTMLDialogElement>) {
    if (event.target === event.currentTarget && !isSaving) tanca();
  }

  // Pujada del logotip: es comprimeix i es desa a la carpeta «club» del bucket.
  async function handleLogotip(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setError(null);
    setIsUploading(true);

    try {
      const imatge = await pujaImatge(await preparaImatge(file), 'club');
      setForm((current) => ({ ...current, logotip: imatge.url }));
      setLogotipPujat(imatge.path);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'No s’ha pogut pujar el logotip.');
    } finally {
      setIsUploading(false);
    }
  }

  function updateField(field: keyof FormState, value: string | boolean | null) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setIsSaving(true);
    setError(null);

    try {
      const dto: UpdateConfiguracioClubDTO = form;
      const resposta = await apiPut<ConfiguracioClubResponseDTO>('/configuracioClub', dto);
      onSaved(resposta);
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : 'No s’ha pogut desar la configuració.');
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="configuracio-club-dialog-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!isSaving) tanca();
      }}
      onClick={handleBackdropClick}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-2xl overflow-hidden rounded-2xl bg-surface p-0 text-text shadow-2xl backdrop:bg-brand-900/60 backdrop:backdrop-blur-sm open:flex open:flex-col"
    >
      <header className="flex shrink-0 items-start justify-between gap-4 border-b border-muted bg-brand-50 px-5 py-4 sm:px-6">
        <div className="min-w-0">
          <h2 id="configuracio-club-dialog-title" className="text-lg font-semibold text-text">Configuració SEPA del club</h2>
          <p className="mt-0.5 text-xs text-text-secondary">
            El club és el creditor de les remeses: aquestes dades surten al fitxer XML.
          </p>
        </div>
        <button
          type="button"
          aria-label="Tanca la finestra"
          onClick={tanca}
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

          {configuracio === null ? (
            <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
              Encara no s’ha configurat el creditor SEPA del club. Sense aquestes dades no es poden
              generar remeses.
            </p>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className={labelClasses} htmlFor="club-nom-presentador">Nom del presentador</label>
              <input
                id="club-nom-presentador"
                type="text"
                required
                maxLength={70}
                className={inputClasses}
                value={form.nomPresentador}
                onChange={(event) => updateField('nomPresentador', event.target.value)}
              />
            </div>

            <div>
              <label className={labelClasses} htmlFor="club-id-presentador">Identificador del presentador</label>
              <input
                id="club-id-presentador"
                type="text"
                required
                maxLength={35}
                className={inputClasses}
                value={form.idPresentador}
                onChange={(event) => updateField('idPresentador', event.target.value)}
              />
            </div>

            <div>
              <label className={labelClasses} htmlFor="club-nom-creditor">Nom del creditor</label>
              <input
                id="club-nom-creditor"
                type="text"
                required
                maxLength={70}
                className={inputClasses}
                value={form.nomCreditor}
                onChange={(event) => updateField('nomCreditor', event.target.value)}
              />
            </div>

            <div>
              <label className={labelClasses} htmlFor="club-pais-creditor">País del creditor</label>
              <input
                id="club-pais-creditor"
                type="text"
                required
                maxLength={2}
                placeholder="ES"
                className={`${inputClasses} uppercase`}
                value={form.paisCreditor}
                onChange={(event) => updateField('paisCreditor', event.target.value.toUpperCase())}
              />
            </div>

            <div className="sm:col-span-2">
              <label className={labelClasses} htmlFor="club-adreca-creditor">Adreça del creditor</label>
              <input
                id="club-adreca-creditor"
                type="text"
                required
                maxLength={70}
                className={inputClasses}
                value={form.adrecaCreditor}
                onChange={(event) => updateField('adrecaCreditor', event.target.value)}
              />
            </div>

            <div>
              <label className={labelClasses} htmlFor="club-iban-creditor">IBAN del creditor</label>
              <input
                id="club-iban-creditor"
                type="text"
                required
                maxLength={34}
                placeholder="ES9121000418450200051332"
                className={`${inputClasses} uppercase`}
                value={form.ibanCreditor}
                onChange={(event) => updateField('ibanCreditor', event.target.value.toUpperCase())}
              />
            </div>

            <div>
              <label className={labelClasses} htmlFor="club-bic-creditor">BIC del creditor</label>
              <input
                id="club-bic-creditor"
                type="text"
                required
                maxLength={11}
                placeholder="CAIXESBBXXX"
                className={inputClasses}
                value={form.bicCreditor}
                onChange={(event) => updateField('bicCreditor', event.target.value.toUpperCase())}
              />
            </div>

            <div>
              <label className={labelClasses} htmlFor="club-id-creditor-sepa">Identificador de creditor SEPA</label>
              <input
                id="club-id-creditor-sepa"
                type="text"
                required
                maxLength={35}
                className={inputClasses}
                value={form.idCreditorSepa}
                onChange={(event) => updateField('idCreditorSepa', event.target.value)}
              />
            </div>

            <div>
              <label className={labelClasses} htmlFor="club-id-creditor-final">Identificador del creditor final</label>
              <input
                id="club-id-creditor-final"
                type="text"
                required
                maxLength={35}
                className={inputClasses}
                value={form.idCreditorFinal}
                onChange={(event) => updateField('idCreditorFinal', event.target.value)}
              />
            </div>

            <div className="sm:col-span-2">
              <label className={labelClasses} htmlFor="club-nom-creditor-final">Nom del creditor final</label>
              <input
                id="club-nom-creditor-final"
                type="text"
                required
                maxLength={70}
                className={inputClasses}
                value={form.nomCreditorFinal}
                onChange={(event) => updateField('nomCreditorFinal', event.target.value)}
              />
            </div>
          </div>

          {isUploading ? (
            <p role="status" className="text-sm text-text-secondary">
              S’està pujant el logotip al Storage…
            </p>
          ) : null}

          <div>
            <span className={labelClasses}>Logotip del club</span>
            {form.logotip ? (
              <div className="mt-2 flex items-center gap-3">
                <img
                  src={form.logotip}
                  alt=""
                  className="h-16 w-16 rounded-xl border border-brand-100 bg-surface object-contain"
                />
                <button
                  type="button"
                  onClick={() => updateField('logotip', null)}
                  className="min-h-11 rounded-xl border border-brand-200 bg-surface px-3 text-sm font-semibold text-brand-700 transition-colors hover:bg-brand-50"
                >
                  Treure el logotip
                </button>
              </div>
            ) : (
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(event) => void handleLogotip(event)}
                className="mt-2 block w-full min-h-11 text-sm text-text file:mr-3 file:min-h-11 file:rounded-l-xl file:border-0 file:bg-brand-50 file:px-4 file:text-sm file:font-semibold file:text-brand-700 hover:file:bg-brand-100"
              />
            )}
            <p className="mt-1.5 text-xs text-text-secondary">
              Es mostra a la barra lateral de l’aplicació. Si no hi ha logotip, es mostra la lletra «M».
            </p>
          </div>

          <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-brand-100 px-3">
            <input
              type="checkbox"
              className="h-5 w-5 shrink-0 rounded border-brand-300 text-brand-600 focus-visible:ring-2 focus-visible:ring-accent-500"
              checked={form.apuntamentAgrupat}
              onChange={(event) => updateField('apuntamentAgrupat', event.target.checked)}
            />
            <span className="text-sm text-text">
              Apuntament agrupat al compte (BtchBookg)
              <span className="mt-0.5 block text-xs text-text-secondary">
                Si es desmarca, els rebuts queden desglossats al compte del club.
              </span>
            </span>
          </label>
        </div>

        <div className="flex flex-wrap justify-end gap-3 border-t border-muted p-5 sm:p-6">
          <button
            type="button"
            onClick={tanca}
            disabled={isSaving}
            className="min-h-11 rounded-xl border border-brand-200 bg-surface px-4 text-sm font-semibold text-brand-700 transition-colors hover:bg-brand-50 disabled:cursor-wait disabled:opacity-60"
          >
            Cancel·la
          </button>
          <button
            type="submit"
            disabled={isSaving || isUploading}
            className="min-h-11 rounded-xl bg-brand-500 px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-600 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSaving ? 'Desant…' : 'Desa la configuració'}
          </button>
        </div>
      </form>
    </dialog>
  );
}
