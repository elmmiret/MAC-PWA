import 'dotenv/config';
import { getStorage, type Storage } from 'firebase-admin/storage';
import { firebaseApp } from './firebase.js';

// El tipus del bucket el treu de la pròpia API de firebase-admin, per no
// dependre del paquet '@google-cloud/storage' (que només és una dependència
// transitiva).
type Bucket = ReturnType<Storage['bucket']>;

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
export function getBucket(): Bucket {
    if (!BUCKET_NAME) {
        throw new Error(
            'No s’ha configurat el bucket de Firebase Storage (FIREBASE_STORAGE_BUCKET).',
        );
    }

    return getStorage(firebaseApp).bucket(BUCKET_NAME);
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
