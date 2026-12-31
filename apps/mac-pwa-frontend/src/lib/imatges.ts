import type { ImatgeResponseDTO } from 'shared';
import { apiDelete, apiPostForm } from './api';

// Tipus de fitxer que es poden pujar com a imatge.
export const TIPUS_IMATGE = ['image/jpeg', 'image/png', 'image/webp'] as const;

// Carpeta del bucket on es pujen les imatges.
export type CarpetaImatges = 'noticies' | 'club';

// Mida màxima del fitxer que s'envia al servidor: 5 MB.
export const MIDA_MAXIMA_IMATGE = 5 * 1024 * 1024;

// Mida màxima (en píxels) de la imatge després de redimensionar-la.
export const COSTAT_MAXIM = 1600;

// Qualitat del JPEG de sortida.
export const QUALITAT_JPEG = 0.85;

// Imatge carregada al navegador, amb la mida i la capacitat de dibuixar-la.
interface ImatgeCarregada {
  width: number;
  height: number;
  dibuixa: (context: CanvasRenderingContext2D, width: number, height: number) => void;
  alliberat: () => void;
}

/**
 * Comprova que un fitxer es pugui pujar.
 *
 * Retorna el motiu si no és vàlid i `null` si ho és.
 */
export function errorImatge(file: File): string | null {
  if (!TIPUS_IMATGE.includes(file.type as (typeof TIPUS_IMATGE)[number])) {
    return 'La imatge ha de ser un fitxer JPEG, PNG o WebP.';
  }

  if (file.size > MIDA_MAXIMA_IMATGE) {
    return `La imatge no pot tenir més de ${Math.floor(MIDA_MAXIMA_IMATGE / (1024 * 1024))} MB.`;
  }

  return null;
}

/**
 * Redimensiona i comprimeix una imatge abans de pujar-la.
 *
 * Una foto feta amb el mòbil pot pesar 4 MB o més: en reduir-la a 1600 px i
 * convertir-la en JPEG (~0,85) el fitxer baixa a unes poques centenes de
 * kilobytes i la notícia es carrega de seguida al mòbil.
 *
 * Si la imatge ja és prou petita, es retorna tal qual (no es torna a
 * comprimir, per no perdre qualitat a còpia).
 */
export async function preparaImatge(file: File): Promise<File> {
  const error = errorImatge(file);
  if (error) throw new Error(error);

  const imatge = await carregaImatge(file);
  if (!imatge) return file;

  try {
    const midaMaxima = Math.max(imatge.width, imatge.height);

    // Ja és prou petita: es deixa tal qual.
    if (midaMaxima <= COSTAT_MAXIM && file.size <= MIDA_MAXIMA_IMATGE / 2) {
      return file;
    }

    const escala = Math.min(1, COSTAT_MAXIM / midaMaxima);
    const amplada = Math.max(1, Math.round(imatge.width * escala));
    const alçada = Math.max(1, Math.round(imatge.height * escala));

    const canvas = document.createElement('canvas');
    canvas.width = amplada;
    canvas.height = alçada;

    const context = canvas.getContext('2d');
    if (!context) return file;

    imatge.dibuixa(context, amplada, alçada);

    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve, 'image/jpeg', QUALITAT_JPEG);
    });

    if (!blob) return file;

    return new File([blob], `${file.name.replace(/\.[^.]+$/, '')}.jpg`, {
      type: 'image/jpeg',
      lastModified: file.lastModified,
    });
  } finally {
    imatge.alliberat();
  }
}

// Carrega el fitxer al navegador per mesurar-lo i dibuixar-lo.
async function carregaImatge(file: File): Promise<ImatgeCarregada | null> {
  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(file);

    return {
      width: bitmap.width,
      height: bitmap.height,
      dibuixa: (context, width, height) => context.drawImage(bitmap, 0, 0, width, height),
      alliberat: () => bitmap.close(),
    };
  }

  // Safari antic no té createImageBitmap: es fa amb una imatge normal.
  const url = URL.createObjectURL(file);

  try {
    const element = await new Promise<HTMLImageElement>((resolve, reject) => {
      const imatge = new Image();
      imatge.onload = () => resolve(imatge);
      imatge.onerror = () => reject(new Error('No s’ha pogut llegir la imatge.'));
      imatge.src = url;
    });

    return {
      width: element.naturalWidth,
      height: element.naturalHeight,
      dibuixa: (context, width, height) => context.drawImage(element, 0, 0, width, height),
      alliberat: () => undefined,
    };
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Puja una imatge al Storage de Firebase (a través del backend).
 *
 * El fitxer es comprimeix abans de pujar-lo i el backend el desa al bucket
 * amb un nom UUID: la resposta és l'URL pública i el camí de l'objecte (que
 * permet esborrar-lo després).
 */
export async function pujaImatge(
  file: File,
  carpeta: CarpetaImatges = 'noticies',
): Promise<ImatgeResponseDTO> {
  const form = new FormData();
  form.append('file', file);
  form.append('carpeta', carpeta);

  return apiPostForm<ImatgeResponseDTO>('/imatges', form);
}

/**
 * Esborra una imatge del Storage de Firebase.
 *
 * S'ignoren els errors: si el fitxer ja no hi és, l'operació que l'ha
 * provocat (esborrar la notícia, canviar la imatge) no ha de fallar.
 */
export async function esborraImatge(path: string): Promise<void> {
  try {
    await apiDelete('/imatges', { path });
  } catch {
    // Es deixa estar: un fitxer orfe no afecta el contingut.
  }
}
