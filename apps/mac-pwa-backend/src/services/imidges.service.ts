import { randomUUID } from 'crypto';
import type { ImatgeResponseDTO } from 'shared';
import { getBucket, prefixPermes, urlPublica } from '../config/storage.js';

/**
 * Mida màxima d'una imatge: 5 MB.
 *
 * El frontend redimensiona les fotos abans de pujar-les (1600 px, JPEG 0,85),
 * de manera que aquesta és la xarxa de seguretat per al servidor, no la que es
 * veu normalment.
 */
export const MIDA_MAXIMA_IMATGE = 5 * 1024 * 1024;

// Tipus de fitxer admesos i la seva extensió.
export const TIPUS_IMATGE_ADMESOS: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
};

// Carpetes del bucket on es poden pujar imatges.
export const CARPETES_IMATGES = ['noticies', 'club'] as const;

export type CarpetaImatges = (typeof CARPETES_IMATGES)[number];

// El fitxer que rep el middleware de pujada (no depèn d'Express).
export interface FitxerPujat {
    buffer: Buffer;
    mimetype: string;
    size: number;
}

export class ImatgesService {
    /**
     * Puja una imatge al bucket i en retorna l'URL pública i el camí.
     *
     * El nom del fitxer és un UUID: així dos fitxers amb el mateix nom original
     * no es xoquen i el nom original no queda exposat a la URL.
     */
    async puja(file: FitxerPujat, carpeta: CarpetaImatges): Promise<ImatgeResponseDTO> {
        const extensio = TIPUS_IMATGE_ADMESOS[file.mimetype];

        if (!extensio) {
            throw new Error('El fitxer ha de ser una imatge JPEG, PNG o WebP.');
        }

        if (!file.buffer || file.buffer.length === 0) {
            throw new Error('El fitxer és buit.');
        }

        if (file.size > MIDA_MAXIMA_IMATGE) {
            throw new Error(
                `La imatge no pot tenir més de ${Math.floor(MIDA_MAXIMA_IMATGE / (1024 * 1024))} MB.`,
            );
        }

        const path = `${carpeta}/${randomUUID()}.${extensio}`;
        const bucket = getBucket();

        await bucket.file(path).save(file.buffer, {
            contentType: file.mimetype,
            // L'objecte es pot llegir sense autenticació (lectura pública del
            // bucket); l'escriptura només la pot fer el compte de servei.
            metadata: {
                contentType: file.mimetype,
                cacheControl: 'public, max-age=31536000',
            },
        });

        return { url: urlPublica(path), path };
    }

    /**
     * Esborra una imatge del bucket.
     *
     * Només s'accepten els camins dels prefixis permesos, de manera que el
     * servei no pugui esborrar objectes que no són del club.
     */
    async esborra(path: string): Promise<void> {
        if (!path || !prefixPermes(path)) {
            throw new Error('El camí de la imatge no és vàlid.');
        }

        const bucket = getBucket();
        const file = bucket.file(path);

        // Si el fitxer no existeix, no hi ha res a fer: esborrar una imatge que
        // ja no hi és no ha de ser un error.
        const [existeix] = await file.exists();
        if (!existeix) return;

        await file.delete();
    }
}
