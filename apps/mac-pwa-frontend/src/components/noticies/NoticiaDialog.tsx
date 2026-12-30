import { useEffect, useRef, useState, type ChangeEvent, type FormEvent, type MouseEvent } from 'react';
import type { NoticiaResponseDTO } from 'shared';
import { ApiError, apiPatch, apiPost } from '../../lib/api';
import { esborraImatge, preparaImatge, pujaImatge } from '../../lib/imatges';

interface NoticiaDialogProps {
  mode: 'create' | 'edit';
  // La notícia que s'ha d'editar (només en mode «edit»).
  noticia?: NoticiaResponseDTO;
  onClose: () => void;
  // S'avisa quan la notícia ja s'ha creat o desat (la pàgina refresca la llista).
  onSaved: (message: string) => void;
}

// Imatge pujada al Storage: l'URL pública i el camí de l'objecte (per poder
// esborrar-la si l'administrador la treu abans de desar).
interface ImatgeState {
  url: string;
  path: string;
}

// Mida màxima del títol (la mateixa que el backend).
const MAX_TITOL = 160;
// Mida màxima del text (la mateixa que el backend).
const MAX_TEXT = 20_000;
// Mida màxima d'imatges per notícia (la mateixa que el backend).
const MAX_IMATGES = 5;

const inputClasses = 'mt-1.5 min-h-11 w-full rounded-xl border border-brand-200 bg-surface px-3 py-2 text-sm text-text transition-colors hover:border-brand-400 focus-visible:ring-2 focus-visible:ring-accent-500';
const labelClasses = 'block text-sm font-medium text-text';

/**
 * Diàleg de creació i edició d'una notícia.
 *
 * Les imatges es pujen al Storage de Firebase a mesura que l'administrador
 * les tria (el backend les rep en memòria i les desa amb un nom UUID): el
 * diàleg només en desa les URL.
 */
export function NoticiaDialog({ mode, noticia, onClose, onSaved }: NoticiaDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [titol, setTitol] = useState(noticia?.titol ?? '');
  const [text, setText] = useState(noticia?.text ?? '');
  const [portada, setPortada] = useState<ImatgeState | null>(
    noticia?.portada ? { url: noticia.portada, path: '' } : null,
  );
  const [imatges, setImatges] = useState<ImatgeState[]>(
    (noticia?.imatges ?? []).map((url) => ({ url, path: '' })),
  );
  const [isUploading, setIsUploading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  // En cancel·lar, les imatges pujades en aquesta sessió que no s'han desat
  // s'esborren del Storage: si no, quedarien orfes al bucket.
  function tanca() {
    const pujades = [portada, ...imatges].filter(
      (imatge): imatge is ImatgeState => imatge !== null && !originals.has(imatge.url),
    );

    for (const imatge of pujades) {
      void esborraImatge(imatge.path);
    }

    onClose();
  }

  function handleBackdropClick(event: MouseEvent<HTMLDialogElement>) {
    if (event.target === event.currentTarget && !isSaving && !isUploading) tanca();
  }

  // Les imatges que ja té la notícia no s'esborren del Storage en treure-les del
  // diàleg: si es cancel·la, la notícia les ha de continuar mostrant. Les que
  // s'han pujat en aquesta sessió, en canvi, sí que s'esborren (serien orfes).
  const originals = new Set<string>([
    ...(noticia?.portada ? [noticia.portada] : []),
    ...(noticia?.imatges ?? []),
  ]);

  async function pujar(file: File): Promise<ImatgeState> {
    const preparada = await preparaImatge(file);
    const imatge = await pujaImatge(preparada);
    return { url: imatge.url, path: imatge.path };
  }

  async function handlePortada(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // Es buida el camp perquè es pugui triar el mateix fitxer una altra vegada.
    event.target.value = '';
    if (!file) return;

    setError(null);
    setIsUploading(true);

    try {
      setPortada(await pujar(file));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'No s’ha pogut pujar la portada.');
    } finally {
      setIsUploading(false);
    }
  }

  async function handleImatges(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (files.length === 0) return;

    const espai = MAX_IMATGES - imatges.length;
    if (files.length > espai) {
      setError(`Una notícia pot tenir com a molt ${MAX_IMATGES} imatges.`);
      return;
    }

    setError(null);
    setIsUploading(true);

    try {
      const pujades: ImatgeState[] = [];
      for (const file of files) {
        pujades.push(await pujar(file));
      }
      setImatges((current) => [...current, ...pujades]);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'No s’han pogut pujar les imatges.');
    } finally {
      setIsUploading(false);
    }
  }

  function treurePortada() {
    if (portada && !originals.has(portada.url)) {
      void esborraImatge(portada.path);
    }
    setPortada(null);
  }

  function treureImatge(imatge: ImatgeState) {
    if (!originals.has(imatge.url)) {
      void esborraImatge(imatge.path);
    }
    setImatges((current) => current.filter((item) => item.url !== imatge.url));
  }

  const teTitol = titol.trim() !== '';
  const teText = text.trim() !== '';
  const bloquejat = !teTitol || !teText || isSaving || isUploading;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (bloquejat) return;

    setIsSaving(true);
    setError(null);

    const dades = {
      titol: titol.trim(),
      text: text.trim(),
      portada: portada?.url ?? null,
      imatges: imatges.map((imatge) => imatge.url),
    };

    try {
      if (mode === 'create') {
        await apiPost('/noticies', dades);
        onSaved('S’ha creat la notícia.');
      } else if (noticia) {
        await apiPatch(`/noticies/${noticia.id}`, dades);
        onSaved('S’ha desat la notícia.');
      }
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : 'No s’ha pogut desar la notícia.');
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="noticia-dialog-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!isSaving && !isUploading) tanca();
      }}
      onClick={handleBackdropClick}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-2xl overflow-hidden rounded-2xl bg-surface p-0 text-text shadow-2xl backdrop:bg-brand-900/60 backdrop:backdrop-blur-sm open:flex open:flex-col"
    >
      <header className="flex shrink-0 items-start justify-between gap-4 border-b border-muted bg-brand-50 px-5 py-4 sm:px-6">
        <h2 id="noticia-dialog-title" className="text-lg font-semibold text-text">
          {mode === 'create' ? 'Nova notícia' : 'Edita la notícia'}
        </h2>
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
        <div className="space-y-5 p-5 sm:p-6">
          {error ? (
            <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
              {error}
            </p>
          ) : null}

          <div>
            <label className={labelClasses} htmlFor="noticia-titol">Títol</label>
            <input
              id="noticia-titol"
              type="text"
              required
              maxLength={MAX_TITOL}
              placeholder="Nou horari d’entrenament"
              className={inputClasses}
              value={titol}
              onChange={(event) => setTitol(event.target.value)}
            />
          </div>

          <div>
            <label className={labelClasses} htmlFor="noticia-text">Text</label>
            <textarea
              id="noticia-text"
              required
              maxLength={MAX_TEXT}
              rows={8}
              placeholder="Els entrenaments es fan a partir de les 18 h."
              className={`${inputClasses} min-h-40 resize-y`}
              value={text}
              onChange={(event) => setText(event.target.value)}
            />
            <p className="mt-1.5 text-xs text-text-secondary">
              Els salts de línia del text es respecten quan es llegeix la notícia.
            </p>
          </div>

          <div>
            <span className={labelClasses}>Portada</span>
            {portada ? (
              <div className="mt-2 flex items-center gap-3">
                <img
                  src={portada.url}
                  alt=""
                  className="h-20 w-28 rounded-lg border border-brand-100 object-cover"
                />
                <button
                  type="button"
                  onClick={treurePortada}
                  className="min-h-11 rounded-xl border border-brand-200 bg-surface px-3 text-sm font-semibold text-brand-700 transition-colors hover:bg-brand-50"
                >
                  Treure la portada
                </button>
              </div>
            ) : (
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(event) => void handlePortada(event)}
                className="mt-2 block w-full min-h-11 text-sm text-text file:mr-3 file:min-h-11 file:rounded-l-xl file:border-0 file:bg-brand-50 file:px-4 file:text-sm file:font-semibold file:text-brand-700 hover:file:bg-brand-100"
              />
            )}
            <p className="mt-1.5 text-xs text-text-secondary">
              Opcional: la imatge gran de la notícia (JPEG, PNG o WebP).
            </p>
          </div>

          <div>
            <span className={labelClasses}>Imatges</span>
            {imatges.length > 0 ? (
              <ul className="mt-2 space-y-2">
                {imatges.map((imatge) => (
                  <li key={imatge.url} className="flex items-center gap-3 rounded-xl border border-brand-100 bg-surface/60 p-2">
                    <img
                      src={imatge.url}
                      alt=""
                      className="h-12 w-16 rounded-lg border border-brand-100 object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => treureImatge(imatge)}
                      className="min-h-11 rounded-xl border border-brand-200 bg-surface px-3 text-sm font-semibold text-brand-700 transition-colors hover:bg-brand-50"
                    >
                      Treure
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}

            {imatges.length < MAX_IMATGES ? (
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                onChange={(event) => void handleImatges(event)}
                className="mt-2 block w-full min-h-11 text-sm text-text file:mr-3 file:min-h-11 file:rounded-l-xl file:border-0 file:bg-brand-50 file:px-4 file:text-sm file:font-semibold file:text-brand-700 hover:file:bg-brand-100"
              />
            ) : (
              <p className="mt-2 text-xs text-text-secondary">
                La notícia ja té les {MAX_IMATGES} imatges permeses.
              </p>
            )}
            <p className="mt-1.5 text-xs text-text-secondary">
              Com a molt {MAX_IMATGES} imatges que acompanyen el text.
            </p>
          </div>

          {isUploading ? (
            <p role="status" className="text-sm text-text-secondary">
              S’està pujant la imatge al Storage…
            </p>
          ) : null}
        </div>

        <div className="flex flex-wrap justify-end gap-3 border-t border-muted p-5 sm:px-6">
          <button
            type="button"
            onClick={tanca}
            disabled={isSaving || isUploading}
            className="min-h-11 rounded-xl border border-brand-200 bg-surface px-4 text-sm font-semibold text-brand-700 transition-colors hover:bg-brand-50 disabled:cursor-wait disabled:opacity-60"
          >
            Cancel·la
          </button>
          <button
            type="submit"
            disabled={bloquejat}
            className="min-h-11 rounded-xl bg-brand-500 px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-600 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSaving ? 'Desant…' : mode === 'create' ? 'Crea la notícia' : 'Desa la notícia'}
          </button>
        </div>
      </form>
    </dialog>
  );
}
