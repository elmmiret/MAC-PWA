import { todayInAppTimeZone } from './zoned-date.js';

// Edat mínima per ser considerat major d'edat.
export const MAJORITAT_EDAT = 18;

/**
 * Edat en anys complets a partir de la data de naixement i la data de referència
 * (dues dates en format AAAA-MM-DD).
 */
export function calculateAge(dataNaixement: string, dataReferencia: string): number {
    const [anyNaixement = 0, mesNaixement = 1, diaNaixement = 1] = dataNaixement.split('-').map(Number);
    const [anyReferencia = 0, mesReferencia = 1, diaReferencia = 1] = dataReferencia.split('-').map(Number);

    let edat = anyReferencia - anyNaixement;
    const encaraNoHaCumpitAny = mesReferencia < mesNaixement
        || (mesReferencia === mesNaixement && diaReferencia < diaNaixement);
    if (encaraNoHaCumpitAny) edat -= 1;

    return edat;
}

/**
 * Indica si la data de naixement correspon a un menor d'edat segons la data
 * d'avui a la zona horaria de l'aplicació (Europe/Madrid).
 */
export function isMinor(dataNaixement: string): boolean {
    return calculateAge(dataNaixement, todayInAppTimeZone()) < MAJORITAT_EDAT;
}
