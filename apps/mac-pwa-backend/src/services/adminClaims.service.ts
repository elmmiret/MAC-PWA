import { firebaseAdmin } from '../config/firebase.js';

// Temps que es conserva la llista de UIDs administradors abans de tornar a preguntar a Firebase.
const ADMIN_UIDS_TTL_MS = 5 * 60 * 1000;

// Mida de pàgina amb què Firebase Admin enumera els usuaris.
const FIREBASE_PAGE_SIZE = 1000;

/**
 * Obté el conjunt de UIDs que tenen el claim `admin` a Firebase.
 *
 * L'enumeració de tots els usuaris de Firebase és costosa i està subjecta a
 * rate limits, així que el resultat es desa en memòria durant un temps acotat.
 */
export class AdminClaimsService {
    private cache: { uids: Set<string>; fetchedAt: number } | null = null;
    private pending: Promise<Set<string>> | null = null;

    async getAdminUids(): Promise<Set<string>> {
        const now = Date.now();
        if (this.cache && now - this.cache.fetchedAt < ADMIN_UIDS_TTL_MS) {
            return this.cache.uids;
        }

        // Evita diverses consultes simultànies a Firebase quan arriben pàgines en paral·lel.
        if (!this.pending) {
            this.pending = this.fetchAdminUids()
                .then((uids) => {
                    this.cache = { uids, fetchedAt: Date.now() };
                    return uids;
                })
                .finally(() => {
                    this.pending = null;
                });
        }

        return this.pending;
    }

    // Forces a tornar a llegir els claims de Firebase (per exemple després de promojer un admin).
    invalidate(): void {
        this.cache = null;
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
