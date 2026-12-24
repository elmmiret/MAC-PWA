import { useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react';
import { useMutation } from '@tanstack/react-query';
import type { MetodePagament, UpdateUsuariDTO, UsuariResponseDTO } from 'shared';
import { apiPatch } from '../../lib/api';
import { METODE_PAGAMENT, METODE_PAGAMENT_LABELS, normalizeIban, validarIban, validarNif } from '../../lib/sepa';
import { RunnerIcon } from '../icons';

type EditableField = keyof UpdateUsuariDTO;
type FormValues = Record<EditableField, string>;

type FieldType = 'text' | 'email' | 'tel' | 'date' | 'datetime-local' | 'number' | 'textarea' | 'sex' | 'document' | 'checkbox' | 'metode';

// Secció del formulari on va el camp: les dades generals de l'usuari o les
// dades bancàries de la domiciliació SEPA.
type FieldSection = 'general' | 'bancaria';

interface FieldDefinition {
  name: EditableField;
  label: string;
  type: FieldType;
  required?: boolean;
  wide?: boolean;
  // Icona que se muestra junto a la etiqueta (solo en los campos de tipo casilla).
  icon?: ReactNode;
  // Secció del formulario a la que pertenece el campo.
  section?: FieldSection;
  // Texto de ayuda que se muestra debajo del campo.
  hint?: string;
}

interface UpdateUsuariResponse {
  message: string;
  usuari: UsuariResponseDTO;
}

const EDIT_FIELDS: readonly FieldDefinition[] = [
  { name: 'entrenador', label: 'Entrenador', type: 'checkbox', wide: true, icon: <RunnerIcon className="h-4 w-4" /> },
  { name: 'emailSecundari', label: 'Correu secundari', type: 'email' },
  { name: 'telefonPrincipal', label: 'Telèfon principal', type: 'tel' },
  { name: 'telefonSecundari', label: 'Telèfon secundari', type: 'tel' },
  { name: 'sexe', label: 'Sexe', type: 'sex' },
  { name: 'dataNaixement', label: 'Data de naixement', type: 'date', required: true },
  { name: 'LocalitatNaixement', label: 'Localitat de naixement', type: 'text' },
  { name: 'numeroLlicencia', label: 'Número de llicència', type: 'text' },
  { name: 'adreca', label: 'Adreça', type: 'textarea', wide: true },
  { name: 'codiPostal', label: 'Codi postal', type: 'text' },
  { name: 'poblacio', label: 'Població', type: 'text' },
  { name: 'tipusDocument', label: 'Tipus de document', type: 'document' },
  { name: 'numeroDocument', label: 'Número de document', type: 'text' },
  { name: 'nomTutor', label: 'Nom del tutor', type: 'text' },
  { name: 'emailTutor', label: 'Correu electrònic del tutor', type: 'email' },
  { name: 'tipusDocumentTutor', label: 'Tipus de document del tutor', type: 'document' },
  { name: 'numeroDocumentTutor', label: 'Número de document del tutor', type: 'text' },
  { name: 'numAbPatronat', label: 'Número d’abonat al patronat', type: 'number' },
  { name: 'dataInscripcio', label: 'Data d’inscripció', type: 'datetime-local' },
  { name: 'dataBaixa', label: 'Data de baixa', type: 'datetime-local' },
  { name: 'dataAltaProva', label: 'Data d’alta a la prova', type: 'datetime-local' },

  // Dades bancàries per a la domiciliació SEPA.
  { name: 'metodePagamentDefecte', label: 'Mètode de pagament', type: 'metode', section: 'bancaria', hint: 'Com es paguen els rebuts d’aquest usuari per defecte.' },
  { name: 'iban', label: 'IBAN', type: 'text', wide: true, section: 'bancaria', hint: 'IBAN del compte del titular, sense espais.' },
  { name: 'nomTitularCompte', label: 'Titular del compte', type: 'text', section: 'bancaria', hint: 'Nom complet del titular. En els menors, el del tutor legal.' },
  { name: 'dniTitularCompte', label: 'DNI/NIE del titular', type: 'text', section: 'bancaria', hint: 'DNI o NIE del titular del compte.' },
  { name: 'idMandat', label: 'Número de mandat', type: 'text', section: 'bancaria', hint: 'Referència de l’orden de domiciliació. Es genera automàticament i es pot editar.' },
  { name: 'dataSignaturaMandat', label: 'Data de signatura del mandat', type: 'date', section: 'bancaria', hint: 'Data en què es va signar el full d’inscripció.' },
];

function toDateInput(value: string | null): string {
  return value ? value.slice(0, 10) : '';
}

function toDateTimeInput(value: string | null): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return localDate.toISOString().slice(0, 16);
}

function getDefaultValue(usuari: UsuariResponseDTO, field: FieldDefinition): string {
  const value = usuari[field.name];
  if (value === null) return '';
  if (field.type === 'checkbox') return value ? 'on' : '';
  if (field.type === 'date') return toDateInput(value as string | null);
  if (field.type === 'datetime-local') return toDateTimeInput(value as string | null);
  return String(value ?? '');
}

function readFormValues(form: HTMLFormElement): FormValues {
  const formData = new FormData(form);
  return Object.fromEntries(
    EDIT_FIELDS.map((field) => [field.name, String(formData.get(field.name) ?? '')]),
  ) as FormValues;
}

function nullableText(value: string): string | null {
  const trimmed = value.trim();
  return trimmed || null;
}

function nullableDateTime(value: string): string | null {
  return value ? new Date(value).toISOString() : null;
}

function buildUpdateDto(values: FormValues): UpdateUsuariDTO {
  // El formulari només envia els camps que gestiona: la resta (per exemple, la
  // categoria) es queda com estan a la base de dades.
  return {
    entrenador: values.entrenador === 'on',
    emailSecundari: nullableText(values.emailSecundari),
    telefonPrincipal: nullableText(values.telefonPrincipal),
    telefonSecundari: nullableText(values.telefonSecundari),
    sexe: values.sexe === '' ? null : values.sexe as 'M' | 'F',
    dataNaixement: values.dataNaixement,
    LocalitatNaixement: nullableText(values.LocalitatNaixement),
    numeroLlicencia: nullableText(values.numeroLlicencia),
    adreca: nullableText(values.adreca),
    codiPostal: nullableText(values.codiPostal),
    poblacio: nullableText(values.poblacio),
    tipusDocument: values.tipusDocument === '' ? null : values.tipusDocument as 'DNI' | 'NIE',
    numeroDocument: nullableText(values.numeroDocument),
    nomTutor: nullableText(values.nomTutor),
    emailTutor: nullableText(values.emailTutor),
    tipusDocumentTutor: values.tipusDocumentTutor === '' ? null : values.tipusDocumentTutor as 'DNI' | 'NIE',
    numeroDocumentTutor: nullableText(values.numeroDocumentTutor),
    numAbPatronat: values.numAbPatronat === '' ? null : Number(values.numAbPatronat),
    dataInscripcio: nullableDateTime(values.dataInscripcio),
    dataBaixa: nullableDateTime(values.dataBaixa),
    dataAltaProva: nullableDateTime(values.dataAltaProva),
    iban: nullableText(values.iban),
    // Dades bancàries de la domiciliació SEPA.
    metodePagamentDefecte: values.metodePagamentDefecte as MetodePagament,
    nomTitularCompte: nullableText(values.nomTitularCompte),
    dniTitularCompte: nullableText(values.dniTitularCompte),
    idMandat: nullableText(values.idMandat),
    dataSignaturaMandat: values.dataSignaturaMandat || null,
  } satisfies UpdateUsuariDTO;
}

// Valida el formulari amb les mateixes regles que apliquen el backend.
function validateForm(values: FormValues, usuari: UsuariResponseDTO): string | null {
  if (!values.dataNaixement) return 'La data de naixement és obligatòria.';
  if (values.numAbPatronat && !Number.isSafeInteger(Number(values.numAbPatronat))) {
    return 'El número d’abonat ha de ser un nombre enter.';
  }
  if (Boolean(values.tipusDocument) !== Boolean(values.numeroDocument.trim())) {
    return 'El tipus i el número de document s’han d’emplenar junts.';
  }
  if (!values.iban.trim()) {
    return 'L’IBAN no es pot deixar buit.';
  }
  const tutorValues = [values.nomTutor, values.emailTutor, values.tipusDocumentTutor, values.numeroDocumentTutor];
  if (tutorValues.some((value) => value.trim()) && !tutorValues.every((value) => value.trim())) {
    return 'El nom, el correu, el tipus i el número de document del tutor s’han d’emplenar junts.';
  }

  // Dades bancàries: un usuari que passa a-SEPA necessita les dades del compte
  // completes. Les dades incompletes d'un usuari que ja és SEPA no el bloquegen:
  // es poden completar més endavant (la remesa SEPA els exclou amb el motiu).
  const canviaASepa = values.metodePagamentDefecte === 'SEPA'
    && usuari.metodePagamentDefecte !== 'SEPA';

  // El paquet de dades bancàries s'ha d'emplenar sencer: o hi ha tot, o no hi ha
  // res. La data de signatura del mandat no en forma part.
  const campsDelPaquet = [
    values.iban.trim(),
    values.nomTitularCompte.trim(),
    values.dniTitularCompte.trim(),
    values.idMandat.trim(),
  ];
  const campsEmplenats = campsDelPaquet.filter((valor) => valor !== '').length;
  if (campsEmplenats !== 0 && campsEmplenats !== campsDelPaquet.length) {
    return 'Les dades bancàries (IBAN, titular del compte, DNI/NIE del titular i número de mandat) s’han d’emplenar totes o cap.';
  }

  if (canviaASepa) {
    if (!values.nomTitularCompte.trim()) {
      return 'Un usuari amb domiciliació SEPA necessita el nom del titular del compte.';
    }
    if (!values.dniTitularCompte.trim()) {
      return 'Un usuari amb domiciliació SEPA necessita el DNI/NIE del titular del compte.';
    }
    if (!values.idMandat.trim()) {
      return 'Un usuari amb domiciliació SEPA necessita el número de mandat.';
    }
    if (!values.dataSignaturaMandat.trim()) {
      return 'Un usuari amb domiciliació SEPA necessita la data de signatura del mandat.';
    }
  }

  // L'IBAN i el DNI/NIE només es validen si el valor ha canviat o si l'usuari passa
  // a-SEPA: les dades antigues no han de bloquejar altres edicions.
  const ibanCanviat = normalizeIban(values.iban) !== normalizeIban(usuari.iban ?? '');
  if (values.iban.trim() && (ibanCanviat || canviaASepa) && !validarIban(values.iban)) {
    return 'L’IBAN no és vàlid.';
  }

  const dniCanviat = values.dniTitularCompte.trim() !== (usuari.dniTitularCompte ?? '').trim();
  if (values.dniTitularCompte.trim() && (dniCanviat || canviaASepa) && !validarNif(values.dniTitularCompte)) {
    return 'El DNI/NIE del titular del compte no és vàlid.';
  }

  return null;
}

interface UsuariEditFieldProps {
  field: FieldDefinition;
  usuari: UsuariResponseDTO;
  // Valor controlat: el camp el governa el formulari (per tenir validació en
  // temps real). Si no es passa, el camp és uncontrolled.
  value?: string;
  onChange?: (value: string) => void;
  // Missatge de confirmació o d'error que es mostra sota el camp.
  feedback?: { tone: 'ok' | 'error' | 'warning'; text: string } | null;
}

function UsuariEditField({ field, usuari, value, onChange, feedback }: UsuariEditFieldProps) {
  const id = `edit-usuari-${field.name}`;
  const defaultValue = getDefaultValue(usuari, field);
  const inputClasses = 'w-full rounded-xl border border-brand-200 bg-surface px-3 py-2 text-sm text-text transition-colors hover:border-brand-400';
  const sharedProps = {
    id,
    name: field.name,
    required: field.required,
    autoComplete: 'off',
    className: inputClasses,
  };

  // Els camps controlats tenen «value» i «onChange»; els altres, «defaultValue».
  const isControlled = value !== undefined;
  const textProps = isControlled
    ? { ...sharedProps, value, onChange: (event: ChangeEvent<HTMLInputElement>) => onChange?.(event.target.value) }
    : { ...sharedProps, defaultValue };

  const feedbackNode = feedback ? (
    <p
      className={`mt-1.5 text-xs font-medium ${
        feedback.tone === 'ok' ? 'text-green-700'
          : feedback.tone === 'warning' ? 'text-amber-700'
            : 'text-red-700'
      }`}
    >
      {feedback.text}
    </p>
  ) : field.hint ? (
    <p className="mt-1.5 text-xs text-text-secondary">{field.hint}</p>
  ) : null;

  if (field.type === 'checkbox') {
    return (
      <div className={field.wide ? 'sm:col-span-2' : undefined}>
        <label
          htmlFor={id}
          className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-brand-200 bg-surface px-3 transition-colors hover:border-brand-400"
        >
          <input
            id={id}
            name={field.name}
            type="checkbox"
            defaultChecked={defaultValue === 'on'}
            className="h-5 w-5 shrink-0 rounded border-brand-300 text-brand-600 focus-visible:ring-2 focus-visible:ring-accent-500"
          />
          <span className="flex items-center gap-1.5 text-sm font-medium text-text">
            {field.icon}
            {field.label}
          </span>
        </label>
      </div>
    );
  }

  return (
    <div className={field.wide ? 'sm:col-span-2' : undefined}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-text">{field.label}</label>
      {field.type === 'textarea' ? (
        <textarea {...sharedProps} rows={3} defaultValue={defaultValue} />
      ) : null}
      {field.type === 'sex' ? (
        <select {...sharedProps} defaultValue={defaultValue}>
          <option value="">Sense especificar</option>
          <option value="M">M</option>
          <option value="F">F</option>
        </select>
      ) : null}
      {field.type === 'document' ? (
        <select {...sharedProps} defaultValue={defaultValue}>
          <option value="">Sense especificar</option>
          <option value="DNI">DNI</option>
          <option value="NIE">NIE</option>
        </select>
      ) : null}
      {field.type === 'metode' ? (
        <select
          {...sharedProps}
          value={isControlled ? value : defaultValue}
          onChange={isControlled ? (event) => onChange?.(event.target.value) : undefined}
        >
          {METODE_PAGAMENT.map((metode) => (
            <option key={metode} value={metode}>{METODE_PAGAMENT_LABELS[metode]}</option>
          ))}
        </select>
      ) : null}
      {!['textarea', 'sex', 'document', 'metode'].includes(field.type) ? (
        <input
          {...textProps}
          type={field.type}
          step={field.type === 'number' ? 1 : undefined}
          inputMode={field.name === 'codiPostal' ? 'numeric' : undefined}
          maxLength={
            field.name === 'iban' ? 34
              : field.name === 'dniTitularCompte' ? 20
                : field.name === 'idMandat' ? 35
                  : field.name === 'nomTitularCompte' ? 70
                    : undefined
          }
          spellCheck={['emailSecundari', 'numeroDocument', 'numeroDocumentTutor', 'iban', 'dniTitularCompte', 'idMandat'].includes(field.name) ? false : undefined}
        />
      ) : null}
      {feedbackNode}
    </div>
  );
}

interface UsuariEditFormProps {
  usuari: UsuariResponseDTO;
  onSaved: (usuari: UsuariResponseDTO) => void;
  onCancel: () => void;
}

export function UsuariEditForm({ usuari, onSaved, onCancel }: UsuariEditFormProps) {
  const [validationError, setValidationError] = useState<string | null>(null);
  // Camps controlats: el mètode de pagament i les dades del compte es validen
  // en temps real mentre l'administrador escriu.
  const [metode, setMetode] = useState<MetodePagament>(
    (usuari.metodePagamentDefecte as MetodePagament | undefined) ?? 'SEPA',
  );
  const [iban, setIban] = useState(usuari.iban ?? '');
  const [dni, setDni] = useState(usuari.dniTitularCompte ?? '');

  const mutation = useMutation({
    mutationFn: (dto: UpdateUsuariDTO) => apiPatch<UpdateUsuariResponse>(`/usuaris/update/${usuari.id}`, dto),
    onSuccess: ({ usuari: updatedUsuari }) => onSaved(updatedUsuari),
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = readFormValues(event.currentTarget);
    const error = validateForm(values, usuari);
    setValidationError(error);
    if (!error) mutation.mutate(buildUpdateDto(values));
  }

  // Validació en temps real de l'IBAN i del DNI/NIE. Si el valor és invàlid però no
  // s'ha tocat, s'avisa però no s'bloqueja el formulari (igual que al backend).
  const canviaASepa = metode === 'SEPA' && usuari.metodePagamentDefecte !== 'SEPA';
  const ibanCanviat = normalizeIban(iban) !== normalizeIban(usuari.iban ?? '');
  const dniCanviat = dni.trim() !== (usuari.dniTitularCompte ?? '').trim();

  function bankFeedback(value: string, isValid: boolean, changed: boolean, label: string) {
    if (!value.trim()) return null;
    if (isValid) return { tone: 'ok' as const, text: `${label} és vàlid.` };
    if (changed || canviaASepa) return { tone: 'error' as const, text: `${label} no és vàlid.` };
    return {
      tone: 'warning' as const,
      text: `${label} no és vàlid. Cal corregir-lo per poder-lo domiciliari per SEPA.`,
    };
  }

  const ibanFeedback = bankFeedback(iban, validarIban(iban), ibanCanviat, 'L’IBAN');
  const dniFeedback = bankFeedback(dni, validarNif(dni), dniCanviat, 'El DNI/NIE');

  const controlledValues: Partial<Record<EditableField, string>> = {
    metodePagamentDefecte: metode,
    iban,
    dniTitularCompte: dni,
  };

  const feedbacks: Partial<Record<EditableField, { tone: 'ok' | 'error' | 'warning'; text: string } | null>> = {
    iban: ibanFeedback,
    dniTitularCompte: dniFeedback,
  };

  const generalFields = EDIT_FIELDS.filter((field) => (field.section ?? 'general') === 'general');
  const bankFields = EDIT_FIELDS.filter((field) => field.section === 'bancaria');

  return (
    <form onSubmit={handleSubmit} className="space-y-5 p-5 sm:p-6" autoComplete="off">
      <p className="text-sm leading-6 text-text-secondary">Deixa un camp buit per eliminar el seu valor, excepte la data de naixement.</p>

      <div className="grid gap-4 sm:grid-cols-2">
        {generalFields.map((field) => (
          <UsuariEditField
            key={field.name}
            field={field}
            usuari={usuari}
            value={controlledValues[field.name]}
            onChange={(value) => {
              if (field.name === 'metodePagamentDefecte') setMetode(value as MetodePagament);
              if (field.name === 'iban') setIban(value);
              if (field.name === 'dniTitularCompte') setDni(value);
            }}
            feedback={feedbacks[field.name]}
          />
        ))}
      </div>

      {bankFields.length > 0 ? (
        <section className="space-y-4 border-t border-muted pt-5">
          <div>
            <h3 className="text-sm font-semibold text-text">Dades bancàries</h3>
            <p className="mt-0.5 text-xs text-text-secondary">
              Són necessàries per domiciliar els rebuts mitjançant SEPA.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {bankFields.map((field) => (
              <UsuariEditField
                key={field.name}
                field={field}
                usuari={usuari}
                value={controlledValues[field.name]}
                onChange={(value) => {
                  if (field.name === 'metodePagamentDefecte') setMetode(value as MetodePagament);
                  if (field.name === 'iban') setIban(value);
                  if (field.name === 'dniTitularCompte') setDni(value);
                }}
                feedback={feedbacks[field.name]}
              />
            ))}
          </div>
        </section>
      ) : null}

      {validationError || mutation.isError ? (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm leading-6 text-red-800">
          {validationError ?? mutation.error?.message ?? 'No s’han pogut desar els canvis. Revisa les dades i torna-ho a provar.'}
        </p>
      ) : null}

      <div className="flex flex-col-reverse gap-3 border-t border-muted pt-4 sm:flex-row sm:justify-end">
        <button
          type="button"
          onClick={onCancel}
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
          {mutation.isPending ? 'Desant…' : 'Desa els canvis'}
        </button>
      </div>
    </form>
  );
}
