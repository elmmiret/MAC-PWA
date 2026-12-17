import { useState, type FormEvent, type ReactNode } from 'react';
import { useMutation } from '@tanstack/react-query';
import type { UpdateUsuariDTO, UsuariResponseDTO } from 'shared';
import { apiPatch } from '../../lib/api';
import { RunnerIcon } from '../icons';

type EditableField = keyof UpdateUsuariDTO;
type FormValues = Record<EditableField, string>;

type FieldType = 'text' | 'email' | 'tel' | 'date' | 'datetime-local' | 'number' | 'textarea' | 'sex' | 'document' | 'checkbox';

interface FieldDefinition {
  name: EditableField;
  label: string;
  type: FieldType;
  required?: boolean;
  wide?: boolean;
  // Icona que se muestra junto a la etiqueta (solo en los campos de tipo casilla).
  icon?: ReactNode;
}

interface UpdateUsuariResponse {
  message: string;
  usuari: UsuariResponseDTO;
}

const EDIT_FIELDS = [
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
  { name: 'iban', label: 'IBAN', type: 'text', wide: true },
] as const satisfies readonly FieldDefinition[];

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
  // El formulari només envía els camps que gestiona: la resta (per exemple, les
  // dades bancàries de la domiciliació SEPA) es queda com estan a la base de dades.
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
    tipusDocument: values.tipusDocument === '' ? null : values.tipusDocument as 'DNI' | 'NIF',
    numeroDocument: nullableText(values.numeroDocument),
    nomTutor: nullableText(values.nomTutor),
    emailTutor: nullableText(values.emailTutor),
    tipusDocumentTutor: values.tipusDocumentTutor === '' ? null : values.tipusDocumentTutor as 'DNI' | 'NIF',
    numeroDocumentTutor: nullableText(values.numeroDocumentTutor),
    numAbPatronat: values.numAbPatronat === '' ? null : Number(values.numAbPatronat),
    dataInscripcio: nullableDateTime(values.dataInscripcio),
    dataBaixa: nullableDateTime(values.dataBaixa),
    dataAltaProva: nullableDateTime(values.dataAltaProva),
    iban: nullableText(values.iban),
  } satisfies UpdateUsuariDTO;
}

function validateForm(values: FormValues): string | null {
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
  return null;
}

interface UsuariEditFieldProps {
  field: FieldDefinition;
  usuari: UsuariResponseDTO;
}

function UsuariEditField({ field, usuari }: UsuariEditFieldProps) {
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
          <option value="NIF">NIF</option>
        </select>
      ) : null}
      {!['textarea', 'sex', 'document'].includes(field.type) ? (
        <input
          {...sharedProps}
          type={field.type}
          defaultValue={defaultValue}
          step={field.type === 'number' ? 1 : undefined}
          inputMode={field.name === 'codiPostal' ? 'numeric' : undefined}
          spellCheck={['emailSecundari', 'numeroDocument', 'numeroDocumentTutor', 'iban'].includes(field.name) ? false : undefined}
        />
      ) : null}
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
  const mutation = useMutation({
    mutationFn: (dto: UpdateUsuariDTO) => apiPatch<UpdateUsuariResponse>(`/usuaris/update/${usuari.id}`, dto),
    onSuccess: ({ usuari: updatedUsuari }) => onSaved(updatedUsuari),
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = readFormValues(event.currentTarget);
    const error = validateForm(values);
    setValidationError(error);
    if (!error) mutation.mutate(buildUpdateDto(values));
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5 p-5 sm:p-6" autoComplete="off">
      <p className="text-sm leading-6 text-text-secondary">Deixa un camp buit per eliminar el seu valor, excepte la data de naixement.</p>
      <div className="grid gap-4 sm:grid-cols-2">
        {EDIT_FIELDS.map((field) => <UsuariEditField key={field.name} field={field} usuari={usuari} />)}
      </div>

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
