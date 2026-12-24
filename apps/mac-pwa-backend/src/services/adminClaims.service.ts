import { firebaseAdmin } from '../config/firebase.js';

// Temps que es conserva la llista de UIDs administradors abans de tornar a preguntar a Firebase.
const ADMIN_UIDS_TTL_MS = 5 * 60 * 1000;

// Mida de pàgina amb què Firebase Admin enumera els usuaris.
const FIREBASE_PAGE_SIZE = 1000;

// La cache viu a nivell de mòdul i no d'instància: tots els serveis comparteixen
// la mateixa llista d'administradors. Enumerar tots els usuaris de Firebase és
// costós i està subjecte a rate limits, així que la llista es reutilitza entre les
// llistes d'usuaris, les de categories i les de pagaments. Com que és compartida,
// la invalidació (després de promogut un administrador) té efecte a tot arreu.
let cache: { uids: Set<string>; fetchedAt: number } | null = null;
let pending: Promise<Set<string>> | null = null;

/**
 * Obté el conjunt de UIDs que tenen el claim `admin` a Firebase.
 *
 * L'enumeració de tots els usuaris de Firebase és costosa i està subjecta a
 * rate limits, així que el resultat es desa en memòria durant un temps acotat.
 */
export class AdminClaimsService {
    async getAdminUids(): Promise<Set<string>> {
        const now = Date.now();
        if (cache && now - cache.fetchedAt < ADMIN_UIDS_TTL_MS) {
            return cache.uids;
        }

        // Evita diverses consultes simultànies a Firebase quan arriben pàgines en paral·lel.
        if (!pending) {
            pending = this.fetchAdminUids()
                .then((uids) => {
                    cache = { uids, fetchedAt: Date.now() };
                    return uids;
                })
                .finally(() => {
                    pending = null;
                });
        }

        return pending;
    }

    // Forces a tornar a llegir els claims de Firebase (per exemple després de promojer un admin).
    invalidate(): void {
        cache = null;
    }

    private async fetchAdminUids(): Promise<Set<string>> {
        const uids = new Set<string>();
        let pageToken: string | undefined;

        do {
            const page = await firebaseAdmin.auth().listUsers(FIREBASE_PAGE_SIZE, pageToken);
            for (const firebaseUser of page.users) {
                if (firebaseUser.customClaims?.admin === true) {
                    uids.add(firebaseUser.uid);
                }
            }
            pageToken = page.pageToken;
        } while (pageToken);

        return uids;
    }
}

// Instància compartida: tots els serveis utilitzen la mateixa cache.
export const adminClaimsService = new AdminClaimsService();
