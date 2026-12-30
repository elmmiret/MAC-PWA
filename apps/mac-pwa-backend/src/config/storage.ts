import 'dotenv/config';
import { Storage, type Bucket } from '@google-cloud/storage';
import { firebaseProjectId, googleAuthClient } from './firebase.js';

/**
 * Bucket on es desen les imatges del club (Firebase Storage).
 *
 * Cal indicar-lo explícitament: el JSON del compte de servei no porta el camp
 * `storage_bucket`, i sense això `getStorage()` no sabria quin bucket és.
 */
const BUCKET_NAME = process.env.FIREBASE_STORAGE_BUCKET;

/**
 * Prefixos del bucket on el servei pot llegir i esborrar.
 *
 * La resta es rebutja: el servei només gestiona els objectes del club i no
 * ha de poder tocar res més del bucket.
 */
export const PREFIXOS_IMATGES = ['noticies/', 'club/'] as const;

// Indica si el bucket està configurat en aquest entorn.
export function hiHaBucket(): boolean {
    return Boolean(BUCKET_NAME);
}

/**
 * Resol el bucket de manera diferida.
 *
 * Si el bucket no està configurat, el servidor arrenca igual (només falla
 * quan es demana una imatge), de manera que la resta de l'aplicació no
 * depèn de Firebase Storage.
 */
/**
 * El client de Storage.
 *
 * No s'utilitza el de firebase-admin (`getStorage()`) perquè construeix el seu
 * propi `GoogleAuth` amb l'opció obsoleta `credentials`, i la biblioteca
 * escriu un avís de depreciació a la consola del servidor. Amb el nostre
 * client (`googleAuthClient`, que ja signa amb el compte de servei) l'avís no
 * apareix i el comportament és el mateix.
 */
let client: Storage | null = null;

function getClient(): Storage {
    if (!client) {
        client = new Storage({ projectId: firebaseProjectId, authClient: googleAuthClient });
    }

    return client;
}

export function getBucket(): Bucket {
    if (!BUCKET_NAME) {
        throw new Error(
            'No s’ha configurat el bucket de Firebase Storage (FIREBASE_STORAGE_BUCKET).',
        );
    }

    return getClient().bucket(BUCKET_NAME);
}

/**
 * Comprova que un camí del bucket pertanyi a un dels prefixis permesos.
 */
export function prefixPermes(cami: string): boolean {
    return PREFIXOS_IMATGES.some((prefix) => cami.startsWith(prefix));
}

/**
 * URL pública d'un objecte del bucket.
 *
 * El bucket es configura amb lectura pública (`allow read: if true`) i
 * l'escriptura només la pot fer el compte de servei (el backend), de manera que
 * aquestes URLs es poden usar directament en un `<img src>`.
 */
export function urlPublica(cami: string): string {
    const camiCodificat = encodeURIComponent(cami);

    return `https://firebasestorage.googleapis.com/v0/b/${BUCKET_NAME}/o/${camiCodificat}?alt=media`;
}

/**
 * Camí d'un objecte del bucket a partir de la seva URL pública.
 *
 * Retorna `null` si la URL no és del nostre bucket: així el servei mai no
 * pot esborrar un objecte d'un altre lloc.
 */
export function camiDeUrl(url: string): string | null {
    if (!BUCKET_NAME) return null;

    const prefix = `https://firebasestorage.googleapis.com/v0/b/${BUCKET_NAME}/o/`;
    if (!url.startsWith(prefix)) return null;

    const senseQuery = url.slice(prefix.length).split('?')[0] ?? '';

    try {
        return decodeURIComponent(senseQuery);
    } catch {
        return null;
    }
}
