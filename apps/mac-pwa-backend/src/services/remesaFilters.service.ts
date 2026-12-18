import { Prisma, TEstatRemesa } from '@prisma/client';
import type { RemesaEstat, RemesesPaginatsFiltersDTO } from 'shared';
import { InvalidFilterError } from '../utils/errors.js';
import { MAX_SEARCH_LENGTH, assertDateOnly, escapeLike } from '../utils/filters.js';
import { getDayRange, todayInAppTimeZone } from '../utils/zoned-date.js';

// Nombre màxim de paraules que es tenen en compte a la cerca.
const MAX_SEARCH_TOKENS = 10;

// Filtres simples: un paràmetre de consulta -> una condició de Prisma.
const SIMPLE_FILTERS: { param: 'cerca' | 'estat'; build: (raw: string) => Prisma.RemesaWhereInput | null }[] = [
    { param: 'cerca', build: buildCercaFilter },
    { param: 'estat', build: buildEstatFilter },
];

// Cerca textual al nom de la remesa i al seu identificador de missatge (MsgId).
// Totes les paraules han d'aparèixer (AND entre paraules) i cada paraula pot
// aparèixer en qualsevol dels camps (OR entre camps).
function buildCercaFilter(raw: string): Prisma.RemesaWhereInput | null {
    const tokens = raw
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, MAX_SEARCH_TOKENS)
        .map(escapeLike);

    if (tokens.length === 0) return null;

    return {
        AND: tokens.map((token) => ({
            OR: [
                { nom: { contains: token, mode: 'insensitive' } },
                // Identificador del fitxer XML: el banc l'ensenya quan hi ha incidències.
                { idMissatge: { contains: token, mode: 'insensitive' } },
            ],
        })),
    };
}

function buildEstatFilter(raw: string): Prisma.RemesaWhereInput {
    return { estat: raw as TEstatRemesa };
}

function getRawValue(query: Record<string, unknown>, key: string): string | undefined {
    const value = query[key];
    if (typeof value === 'string') return value.trim();
    if (Array.isArray(value) && typeof value[0] === 'string') return value[0].trim();
    return undefined;
}

/**
 * Valida els filtres rebuts per query i els converteix en el DTO compartit.
 * Lança InvalidFilterError si algun valor no és vàlid (es tradueix a HTTP 400).
 */
export function parseRemesaFilters(query: Record<string, unknown>): RemesesPaginatsFiltersDTO {
    const filters: RemesesPaginatsFiltersDTO = {};

    const cerca = getRawValue(query, 'cerca');
    if (cerca) {
        if (cerca.length > MAX_SEARCH_LENGTH) {
            throw new InvalidFilterError(`La cerca és massa llarga (màxim ${MAX_SEARCH_LENGTH} caràcters).`);
        }
        filters.cerca = cerca;
    }

    const estat = getRawValue(query, 'estat');
    if (estat) {
        if (!Object.values(TEstatRemesa).includes(estat as TEstatRemesa)) {
            throw new InvalidFilterError(`Estat de remesa invàlid: ${estat}.`);
        }
        filters.estat = estat as RemesaEstat;
    }

    const inici = getRawValue(query, 'dataCobramentInici');
    const fi = getRawValue(query, 'dataCobramentFi');

    if (inici || fi) {
        if (inici) assertDateOnly(inici, 'L’inici de la data de cobrament');
        if (fi) assertDateOnly(fi, 'El fi de la data de cobrament');
        if (inici && fi && inici > fi) {
            throw new InvalidFilterError('L’inici de la data de cobrament no pot ser posterior al fi.');
        }
        if (fi && fi > todayInAppTimeZone()) {
            throw new InvalidFilterError('El fi de la data de cobrament no pot ser posterior a la data actual.');
        }

        if (inici) filters.dataCobramentInici = inici;
        if (fi) filters.dataCobramentFi = fi;
    }

    return filters;
}

/**
 * Converteix els filtres validats en un filtre de Prisma.
 * Retorna {} quan no hi ha cap filtre actiu.
 */
export function buildRemesaWhere(filters: RemesesPaginatsFiltersDTO): Prisma.RemesaWhereInput {
    const conditions: Prisma.RemesaWhereInput[] = [];

    for (const filter of SIMPLE_FILTERS) {
        const value = filters[filter.param];
        if (value === undefined || value === '') continue;

        const condition = filter.build(String(value));
        if (condition) conditions.push(condition);
    }

    const start = filters.dataCobramentInici ? getDayRange(filters.dataCobramentInici).start : undefined;
    const end = filters.dataCobramentFi ? getDayRange(filters.dataCobramentFi).end : undefined;

    if (start || end) {
        conditions.push({
            dataCobrament: {
                ...(start ? { gte: start } : {}),
                ...(end ? { lte: end } : {}),
            },
        });
    }

    if (conditions.length === 0) return {};

    return { AND: conditions };
}
