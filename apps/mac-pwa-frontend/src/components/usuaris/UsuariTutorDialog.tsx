import { useEffect, useRef, useState, type FormEvent, type MouseEvent } from 'react';
import type { DadesTutorDTO } from 'shared';

interface UsuariTutorDialogProps {
  // Motiu pel qual s'obre el diàleg: perquè l'usuari és menor d'edat o perquè
  // el titular del compte és el tutor legal (també en un adult).
  motiu: 'menor' | 'titular';
  // Torna al diàleg de registre (es cancel·la el diàleg del tutor).
  onClose: () => void;
  // Confirma les dades del tutor legal i l'IBAN del tutor.
  onConfirm: (tutor: DadesTutorDTO, iban: string) => void;
  submitting: boolean;
}

const inputClasses = 'w-full rounded-xl border border-brand-200 bg-surface px-3 py-2 text-sm text-text transition-colors hover:border-brand-400';

/**
 * Segon diàleg del registre: es obre quan cal les dades del tutor legal i
 * demana totes les dades (obligatòries) i l'IBAN del tutor.
 */
export function UsuariTutorDialog({ motiu, onClose, onConfirm, submitting }: UsuariTutorDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [nomTutor, setNomTutor] = useState('');
  const [emailTutor, setEmailTutor] = useState('');
  const [tipusDocumentTutor, setTipusDocumentTutor] = useState<'DNI' | 'NIE'>('DNI');
  const [numeroDocumentTutor, setNumeroDocumentTutor] = useState('');
  const [iban, setIban] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  function handleBackdropClick(event: MouseEvent<HTMLDialogElement>) {
    if (event.target === event.currentTarget) onClose();
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!nomTutor.trim()) {
      setValidationError('El nom del tutor legal és obligatori.');
      return;
    }
    if (!numeroDocumentTutor.trim()) {
      setValidationError('El número de document del tutor legal és obligatori.');
      return;
    }
    if (!emailTutor.trim()) {
      setValidationError('El correu electrònic del tutor legal és obligatori.');
      return;
    }
    if (!iban.trim()) {
      setValidationError("L'IBAN del tutor legal és obligatori.");
      return;
    }

    setValidationError(null);
    onConfirm(
      {
        nomTutor: nomTutor.trim(),
        emailTutor: emailTutor.trim(),
        tipusDocumentTutor,
        numeroDocumentTutor: numeroDocumentTutor.trim(),
      },
      iban.trim(),
    );
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="usuari-tutor-dialog-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={handleBackdropClick}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg overflow-hidden rounded-2xl bg-surface p-0 text-text shadow-2xl backdrop:bg-brand-900/60 backdrop:backdrop-blur-sm open:flex open:flex-col"
    >
      <header className="flex shrink-0 items-start justify-between gap-4 border-b border-muted bg-brand-50 px-5 py-4">
        <div className="min-w-0">
          <h2 id="usuari-tutor-dialog-title" className="text-lg font-semibold text-text">
            Dades del tutor legal
          </h2>
          <p className="text-sm text-text-secondary">
            {motiu === 'menor'
              ? 'L’usuari és menor d’edat: cal les dades del tutor legal i el seu IBAN.'
              : 'El compte és del tutor legal: cal les seves dades i el seu IBAN.'}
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
          <div className="sm:col-span-2">
            <label htmlFor="usuari-tutor-nom" className="mb-1.5 block text-sm font-medium text-text">
              Nom del tutor legal *
            </label>
            <input
              id="usuari-tutor-nom"
              type="text"
              required
              value={nomTutor}
              onChange={(event) => setNomTutor(event.target.value)}
              className={inputClasses}
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="usuari-tutor-email" className="mb-1.5 block text-sm font-medium text-text">
              Correu electrònic del tutor legal *
            </label>
            <input
              id="usuari-tutor-email"
              type="email"
              required
              value={emailTutor}
              onChange={(event) => setEmailTutor(event.target.value)}
              className={inputClasses}
              autoComplete="off"
            />
          </div>

          <div>
            <label htmlFor="usuari-tutor-tipus-document" className="mb-1.5 block text-sm font-medium text-text">
              Tipus de document *
            </label>
            <select
              id="usuari-tutor-tipus-document"
              value={tipusDocumentTutor}
              onChange={(event) => setTipusDocumentTutor(event.target.value as 'DNI' | 'NIE')}
              className={inputClasses}
            >
              <option value="DNI">DNI</option>
              <option value="NIE">NIE</option>
            </select>
          </div>

          <div>
            <label htmlFor="usuari-tutor-numero-document" className="mb-1.5 block text-sm font-medium text-text">
              Número de document *
            </label>
            <input
              id="usuari-tutor-numero-document"
              type="text"
              required
              value={numeroDocumentTutor}
              onChange={(event) => setNumeroDocumentTutor(event.target.value)}
              className={inputClasses}
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="usuari-tutor-iban" className="mb-1.5 block text-sm font-medium text-text">
              IBAN del tutor legal *
            </label>
            <input
              id="usuari-tutor-iban"
              type="text"
              required
              value={iban}
              onChange={(event) => setIban(event.target.value)}
              className={inputClasses}
              spellCheck={false}
            />
          </div>
        </div>

        {validationError ? (
          <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm leading-6 text-red-800">
            {validationError}
          </p>
        ) : null}

        <div className="flex flex-col-reverse gap-3 border-t border-muted pt-4 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="min-h-11 rounded-xl border border-brand-200 px-4 text-sm font-semibold text-brand-700 transition-colors hover:bg-brand-50 disabled:opacity-60"
          >
            Torna enrere
          </button>
          <button
            type="submit"
            disabled={submitting}
            aria-busy={submitting}
            className="min-h-11 rounded-xl bg-brand-500 px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-600 disabled:cursor-wait disabled:opacity-60"
          >
            {submitting ? 'Registrant…' : 'Registra l’usuari'}
          </button>
        </div>
      </form>
    </dialog>
  );
}
