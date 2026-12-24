import { useEffect, useRef, useState, type FormEvent, type MouseEvent } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import type { DadesTutorDTO, PaginatedUsuarisResponseDTO, RegistrarUsuariDTO, UsuariResponseDTO } from 'shared';
import { ApiError, apiGet, apiPost } from '../../lib/api';
import { isMinor } from '../../lib/date';
import { UsuariTutorDialog } from './UsuariTutorDialog';

interface UsuariRegisterDialogProps {
  onClose: () => void;
  onRegistered: (usuari: UsuariResponseDTO) => void;
}

interface RegisterResponse {
  message: string;
  usuari: UsuariResponseDTO;
}

const inputClasses = 'w-full rounded-xl border border-brand-200 bg-surface px-3 py-2 text-sm text-text transition-colors hover:border-brand-400';

const EMPTY_VALUES = {
  numeroSoci: '',
  emailPrincipal: '',
  nom: '',
  cognom1: '',
  cognom2: '',
  dataNaixement: '',
  iban: '',
  dniTitularCompte: '',
};

/**
 * Diàleg de registre d'un usuari nou. Si l'usuari és menor d'edat, en
 * prémer «Registra» s'obre el diàleg del tutor legal i el registre es completa
 * amb les seves dades i el seu IBAN.
 */
export function UsuariRegisterDialog({ onClose, onRegistered }: UsuariRegisterDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [values, setValues] = useState(EMPTY_VALUES);
  const [validationError, setValidationError] = useState<string | null>(null);
  // Número de soci ja comprovat (per buscar-ne un de duplicat).
  const [numeroSociComprovat, setNumeroSociComprovat] = useState<string | null>(null);
  // Segon pas: dades del tutor legal (menors d'edat o titular del compte).
  const [tutorVisible, setTutorVisible] = useState(false);
  // El titular del compte és el tutor legal (només es pot marcar si l'usuari
  // és major d'edat: en els menors el titular és el tutor de sempre).
  const [titularEsTutor, setTitularEsTutor] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  const esMenor = isMinor(values.dataNaixement);
  // Cal el tutor quan l'usuari és menor d'edat o quan el compte és del tutor.
  const calTutor = esMenor || titularEsTutor;

  // Comprova si el número de soci ja existeix (només quan el camp es deixa).
  const duplicatQuery = useQuery({
    // Clave propia: no debe compartir prefijo con la lista de usuarios, porque
    // su forma de datos es distinta (no tiene 'pages').
    queryKey: ['numeroSociCheck', numeroSociComprovat],
    queryFn: () =>
      apiGet<PaginatedUsuarisResponseDTO>(
        `/usuaris/allUsuaris/paginated?numeroSoci=${encodeURIComponent(numeroSociComprovat ?? '')}`,
      ),
    enabled: numeroSociComprovat !== null && numeroSociComprovat !== '',
    staleTime: 30_000,
  });

  // El filtre per número de soci del backend és exacte: ja només torna els
  // usuaris el número dels quals coincideix sencer. La comparació es repeteix
  // aquí com a xarxa de seguretat.
  const numeroSociDuplicat =
    numeroSociComprovat !== null
    && numeroSociComprovat === values.numeroSoci.trim()
    && (duplicatQuery.data?.data ?? []).some((usuari) => usuari.numeroSoci === values.numeroSoci.trim());

  const mutation = useMutation({
    mutationFn: (dto: RegistrarUsuariDTO) => apiPost<RegisterResponse>('/usuaris/register', dto),
    onSuccess: ({ usuari }) => onRegistered(usuari),
  });

  function handleBackdropClick(event: MouseEvent<HTMLDialogElement>) {
    if (event.target === event.currentTarget) onClose();
  }

  function updateValue(field: keyof typeof EMPTY_VALUES, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    setValidationError(null);
  }

  function validate(): string | null {
    if (!values.numeroSoci.trim()) return 'El número de soci és obligatori.';
    if (!values.emailPrincipal.trim()) return 'El correu electrònic és obligatori.';
    if (!values.nom.trim() || !values.cognom1.trim() || !values.cognom2.trim()) {
      return 'El nom, el primer cognom i el segon cognom són obligatoris.';
    }
    if (!values.dataNaixement) return 'La data de naixement és obligatòria.';
    // Quan el compte és del tutor legal, l'IBAN i el DNI/NIE els demana el diàleg
    // del tutor: aquí no calen.
    if (!calTutor && !values.iban.trim()) return "L'IBAN és obligatori.";
    // En els majors d'edat, el DNI/NIE del titular del compte és obligatori: sense
    // ell, les dades bancàries quedarien a mitges.
    if (!calTutor && !values.dniTitularCompte.trim()) {
      return 'El DNI/NIE del titular del compte és obligatori.';
    }
    return null;
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const error = validate();
    if (error) {
      setValidationError(error);
      return;
    }
    if (numeroSociDuplicat) {
      setValidationError('Aquest número de soci ja existeix.');
      return;
    }

    // Calen les dades del tutor legal (menor d'edat o compte del tutor):
    // s'obre el segon diàleg.
    if (calTutor) {
      setTutorVisible(true);
      return;
    }

    mutation.mutate({
      numeroSoci: values.numeroSoci.trim(),
      emailPrincipal: values.emailPrincipal.trim(),
      nom: values.nom.trim(),
      cognom1: values.cognom1.trim(),
      cognom2: values.cognom2.trim(),
      dataNaixement: values.dataNaixement,
      iban: values.iban.trim(),
      dniTitularCompte: values.dniTitularCompte.trim(),
    });
  }

  // Confirma les dades del tutor legal i envia el registre complet.
  function handleTutorConfirm(tutor: DadesTutorDTO, iban: string) {
    mutation.mutate({
      numeroSoci: values.numeroSoci.trim(),
      emailPrincipal: values.emailPrincipal.trim(),
      nom: values.nom.trim(),
      cognom1: values.cognom1.trim(),
      cognom2: values.cognom2.trim(),
      dataNaixement: values.dataNaixement,
      iban,
      tutor,
    });
  }

  const errorMessage = mutation.error instanceof ApiError
    ? mutation.error.message
    : mutation.isError
      ? 'No s’ha pogut registrar l’usuari. Revisa les dades i torna-ho a provar.'
      : null;

  return (
    <>
      <dialog
        ref={dialogRef}
        aria-labelledby="usuari-register-dialog-title"
        onCancel={(event) => {
          event.preventDefault();
          onClose();
        }}
        onClick={handleBackdropClick}
        className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-2xl overflow-hidden rounded-2xl bg-surface p-0 text-text shadow-2xl backdrop:bg-brand-900/60 backdrop:backdrop-blur-sm open:flex open:flex-col"
      >
        <header className="flex shrink-0 items-start justify-between gap-4 border-b border-muted bg-brand-50 px-5 py-4">
          <div className="min-w-0">
            <h2 id="usuari-register-dialog-title" className="text-lg font-semibold text-text">
              Registra un usuari
            </h2>
            <p className="text-sm text-text-secondary">
              Crea el pre-registre: l’usuari podrà després entrar amb Google.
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

        <form onSubmit={handleSubmit} className="min-h-0 space-y-5 overflow-y-auto p-5" autoComplete="off">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="usuari-register-numero-soci" className="mb-1.5 block text-sm font-medium text-text">
                Número de soci *
              </label>
              <input
                id="usuari-register-numero-soci"
                type="text"
                required
                value={values.numeroSoci}
                onChange={(event) => updateValue('numeroSoci', event.target.value)}
                onBlur={() => setNumeroSociComprovat(values.numeroSoci.trim())}
                className={inputClasses}
              />
              {numeroSociDuplicat ? (
                <p role="alert" className="mt-1.5 text-xs font-medium text-red-700">
                  Aquest número de soci ja existeix.
                </p>
              ) : null}
            </div>

            <div>
              <label htmlFor="usuari-register-email" className="mb-1.5 block text-sm font-medium text-text">
                Correu electrònic *
              </label>
              <input
                id="usuari-register-email"
                type="email"
                required
                value={values.emailPrincipal}
                onChange={(event) => updateValue('emailPrincipal', event.target.value)}
                className={inputClasses}
              />
            </div>

            <div>
              <label htmlFor="usuari-register-nom" className="mb-1.5 block text-sm font-medium text-text">
                Nom *
              </label>
              <input
                id="usuari-register-nom"
                type="text"
                required
                value={values.nom}
                onChange={(event) => updateValue('nom', event.target.value)}
                className={inputClasses}
              />
            </div>

            <div>
              <label htmlFor="usuari-register-cognom1" className="mb-1.5 block text-sm font-medium text-text">
                Primer cognom *
              </label>
              <input
                id="usuari-register-cognom1"
                type="text"
                required
                value={values.cognom1}
                onChange={(event) => updateValue('cognom1', event.target.value)}
                className={inputClasses}
              />
            </div>

            <div>
              <label htmlFor="usuari-register-cognom2" className="mb-1.5 block text-sm font-medium text-text">
                Segon cognom *
              </label>
              <input
                id="usuari-register-cognom2"
                type="text"
                required
                value={values.cognom2}
                onChange={(event) => updateValue('cognom2', event.target.value)}
                className={inputClasses}
              />
            </div>

            <div>
              <label htmlFor="usuari-register-data-naixement" className="mb-1.5 block text-sm font-medium text-text">
                Data de naixement *
              </label>
              <input
                id="usuari-register-data-naixement"
                type="date"
                required
                value={values.dataNaixement}
                onChange={(event) => updateValue('dataNaixement', event.target.value)}
                className={inputClasses}
              />
            </div>

            {/* El titular del compte pot ser el tutor legal. En els menors
                d'edat ho és sempre, així que la casella es mostra marcada i
                deshabilitada. */}
            <div className="sm:col-span-2">
              <label
                htmlFor="usuari-register-titular-tutor"
                className={`flex min-h-11 items-center gap-3 rounded-xl border border-brand-200 bg-surface px-3 transition-colors ${
                  esMenor ? 'opacity-60' : 'cursor-pointer hover:border-brand-400'
                }`}
              >
                <input
                  id="usuari-register-titular-tutor"
                  type="checkbox"
                  className="h-5 w-5 shrink-0 rounded border-brand-300 text-brand-600 focus-visible:ring-2 focus-visible:ring-accent-500"
                  checked={calTutor}
                  disabled={esMenor}
                  onChange={(event) => setTitularEsTutor(event.target.checked)}
                />
                <span className="text-sm font-medium text-text">
                  El titular del compte és el tutor legal
                </span>
              </label>
              <p className="mt-1.5 text-xs text-text-secondary">
                {esMenor
                  ? 'L’usuari és menor d’edat: el titular del compte és sempre el tutor legal.'
                  : 'Si es marca, l’IBAN i el DNI/NIE seran els del tutor legal en lloc dels de l’usuari.'}
              </p>
            </div>

            {calTutor ? (
              <p className="text-sm text-text-secondary sm:col-span-2">
                L’IBAN i el DNI/NIE seran els del tutor legal.
              </p>
            ) : (
              <>
                <div className="sm:col-span-2">
                  <label htmlFor="usuari-register-iban" className="mb-1.5 block text-sm font-medium text-text">
                    IBAN *
                  </label>
                  <input
                    id="usuari-register-iban"
                    type="text"
                    required
                    value={values.iban}
                    onChange={(event) => updateValue('iban', event.target.value)}
                    className={inputClasses}
                    spellCheck={false}
                  />
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="usuari-register-dni-titular" className="mb-1.5 block text-sm font-medium text-text">
                    DNI/NIE del titular del compte *
                  </label>
                  <input
                    id="usuari-register-dni-titular"
                    type="text"
                    required
                    maxLength={20}
                    value={values.dniTitularCompte}
                    onChange={(event) => updateValue('dniTitularCompte', event.target.value)}
                    className={inputClasses}
                    spellCheck={false}
                  />
                  <p className="mt-1.5 text-xs text-text-secondary">
                    DNI o NIE de la persona titular del compte (normalment, el de l’usuari).
                  </p>
                </div>
              </>
            )}
          </div>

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
              type="submit"
              disabled={mutation.isPending}
              aria-busy={mutation.isPending}
              className="min-h-11 rounded-xl bg-brand-500 px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-600 disabled:cursor-wait disabled:opacity-60"
            >
              {mutation.isPending ? 'Registrant…' : 'Registra'}
            </button>
          </div>
        </form>
      </dialog>

      {tutorVisible ? (
        <UsuariTutorDialog
          motiu={esMenor ? 'menor' : 'titular'}
          onClose={() => setTutorVisible(false)}
          onConfirm={handleTutorConfirm}
          submitting={mutation.isPending}
        />
      ) : null}
    </>
  );
}
