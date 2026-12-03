import { InvalidFilterError } from './errors.js';
import { isValidDateOnly } from './zoned-date.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Longitud màxima del text de cerca.
export const MAX_SEARCH_LENGTH = 100;

// Escapa els comodins de LIKE/ILIKE perquè el text buscat es tracti de forma literal
// (el '_' i el '%' són comodins en SQL i no han de ser-ho en la cerca).
export function escapeLike(value: string): string {
    return value.replace(/[\\%_]/g, '\\$&');
}

// Valida que el valor sigui un UUID (per exemple, el id d'una Categoria).
export function assertUuid(raw: string, label: string): string {
    if (!UUID_REGEX.test(raw)) {
        throw new InvalidFilterError(`L'identificador de ${label} no és vàlid.`);
    }
    return raw;
}

// Valida un filtre booleà.
export function assertBoolean(raw: string, label: string): boolean {
    if (raw !== 'true' && raw !== 'false') {
        throw new InvalidFilterError(`El filtre ${label} només admet els valors 'true' o 'false'.`);
    }
    return raw === 'true';
}

// Valida una data en format AAAA-MM-DD.
export function assertDateOnly(raw: string, label: string): string {
    if (!isValidDateOnly(raw)) {
        throw new InvalidFilterError(`${label} no és una data vàlida (format AAAA-MM-DD).`);
    }
    return raw;
}

// Valida un nombre igual o superior a zero.
export function assertNonNegativeNumber(raw: string, label: string): number {
    const value = Number(raw);
    if (!Number.isFinite(value) || value < 0) {
        throw new InvalidFilterError(`El valor de ${label} ha de ser un nombre igual o superior a zero.`);
    }
    return value;
}

// Valida una temporada en format AAAA-AAAA amb exactament un any de diferència.
export function assertSeason(raw: string): string {
    const match = /^(\d{4})-(\d{4})$/.exec(raw);
    if (!match) {
        throw new InvalidFilterError(`Temporada invàlida: ${raw}. Format esperat: AAAA-AAAA.`);
    }

    const start = Number(match[1]);
    const end = Number(match[2]);
    if (end !== start + 1) {
        throw new InvalidFilterError(`La temporada ${raw} ha de tenir exactament un any de diferència.`);
    }
    return raw;
}
