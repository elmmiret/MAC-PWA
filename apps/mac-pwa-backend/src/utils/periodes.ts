// Període facturat d'un rebut. El format és AAAA-MM (p. ex. «2026-12»): és el
// que fa del període una clau estable per a la idempotència de la generació.
//
// Per què un format tancat i no text lliure: la comprovació «l'usuari ja té un
// rebut d'aquest període» es fa amb igualtat exacta de la cadena. Si el període
// fos lliure, «2026-12» i «desembre 2026» serien dos períodes diferents i el
// mateix soci es facturaria dues vegades. Amb AAAA-MM la clau és inequívoca i
// el mateix usuari pot tenir com a molt un rebut per quota config i mes.

export const PERIODE_FACTURACIO_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;

// Exemple del format, per als missatges d'error i els textos de la interfície.
export const PERIODE_FACTURACIO_EXAMPLE = '2026-12';

// Normalitza el període rebut: retalla els espais sobrants.
export function normalizePeriodeFacturacio(raw: string | undefined): string {
    return raw?.trim() ?? '';
}

// Indica si el període té el format AAAA-MM.
export function isValidPeriodeFacturacio(raw: string | undefined): boolean {
    return PERIODE_FACTURACIO_REGEX.test(normalizePeriodeFacturacio(raw));
}

// Valida el període i el retorna normalitzat. Lança un error amb el missatge
// en català si no és correcte.
export function validatePeriodeFacturacio(raw: string | undefined): string {
    const periode = normalizePeriodeFacturacio(raw);

    if (!periode) {
        throw new Error('Cal indicar el període de facturació.');
    }

    if (!PERIODE_FACTURACIO_REGEX.test(periode)) {
        throw new Error(
            `El període de facturació ha de tenir el format AAAA-MM (per exemple, «${PERIODE_FACTURACIO_EXAMPLE}»).`,
        );
    }

    return periode;
}
