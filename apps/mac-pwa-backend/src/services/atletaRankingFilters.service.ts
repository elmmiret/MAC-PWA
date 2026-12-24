import { Prisma } from '@prisma/client';
import type { AtletaRankingsPaginatsFiltersDTO } from 'shared';
import { InvalidFilterError } from '../utils/errors.js';
import { MAX_SEARCH_LENGTH, assertDateOnly, assertUuid, escapeLike } from '../utils/filters.js';
import { getDayRange, todayInAppTimeZone } from '../utils/zoned-date.js';

// Nombre màxim de paraules que es tenen en compte a la cerca.
const MAX_SEARCH_TOKENS = 10;

type SimpleFilterParam = 'rankingId' | 'cerca' | 'localitat';

type DateRangeParam = 'dataMarcaInici' | 'dataMarcaFi';

// Filtres simples: un paràmetre de consulta -> una condició de Prisma.
// Per afegir un filtre nou basta amb afegir una entrada aquí.
const SIMPLE_FILTERS: {
    param: SimpleFilterParam;
    build: (raw: string) => Prisma.AtletaRankingWhereInput | null;
}[] = [
    { param: 'rankingId', build: buildRankingIdFilter },
    { param: 'cerca', build: buildCercaFilter },
    { param: 'localitat', build: buildLocalitatFilter },
];

// Cerca textual al nom i als cognoms de l'atleta.
// Totes les paraules han d'aparèixer (AND entre paraules) i cada paraula pot
// aparèixer en qualsevol dels camps (OR entre camps).
function buildCercaFilter(raw: string): Prisma.AtletaRankingWhereInput | null {
    const tokens = raw
        .split(/\s+/)
        .map((token) => token.trim())
        .filter(Boolean)
        .slice(0, MAX_SEARCH_TOKENS);

    if (tokens.length === 0) return null;

    return {
        AND: tokens.map((token) => ({
            OR: [
                { usuari: { nom: { contains: escapeLike(token), mode: 'insensitive' } } },
                { usuari: { cognom1: { contains: escapeLike(token), mode: 'insensitive' } } },
                { usuari: { cognom2: { contains: escapeLike(token), mode: 'insensitive' } } },
            ],
        })),
    };
}

function buildRankingIdFilter(raw: string): Prisma.AtletaRankingWhereInput {
    return { rankingId: raw };
}

// Text buscat dins de la localitat de la marca (coincidència parcial).
function buildLocalitatFilter(raw: string): Prisma.AtletaRankingWhereInput {
    return { localitatMarca: { contains: escapeLike(raw), mode: 'insensitive' } };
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
export function parseAtletaRankingFilters(query: Record<string, unknown>): AtletaRankingsPaginatsFiltersDTO {
    const filters: AtletaRankingsPaginatsFiltersDTO = {};

    const rankingId = getRawValue(query, 'rankingId');
    if (rankingId) {
        filters.rankingId = assertUuid(rankingId, 'ranking');
    }

    const cerca = getRawValue(query, 'cerca');
    if (cerca) {
        if (cerca.length > MAX_SEARCH_LENGTH) {
            throw new InvalidFilterError(`La cerca és massa llarga (màxim ${MAX_SEARCH_LENGTH} caràcters).`);
        }
        filters.cerca = cerca;
    }

    const localitat = getRawValue(query, 'localitat');
    if (localitat) {
        if (localitat.length > MAX_SEARCH_LENGTH) {
            throw new InvalidFilterError(`La localitat és massa llarga (màxim ${MAX_SEARCH_LENGTH} caràcters).`);
        }
        filters.localitat = localitat;
    }

    const inici = getRawValue(query, 'dataMarcaInici');
    const fi = getRawValue(query, 'dataMarcaFi');

    if (inici || fi) {
        if (inici) assertDateOnly(inici, "L'inici de la data de la marca");
        if (fi) assertDateOnly(fi, 'El fi de la data de la marca');
        if (inici && fi && inici > fi) {
            throw new InvalidFilterError("L'inici de la data de la marca no pot ser posterior al fi.");
        }
        if (fi && fi > todayInAppTimeZone()) {
            throw new InvalidFilterError('El fi de la data de la marca no pot ser posterior a la data actual.');
        }

        if (inici) filters.dataMarcaInici = inici;
        if (fi) filters.dataMarcaFi = fi;
    }

    return filters;
}

/**
 * Converteix els filtres validats en un filtre de Prisma.
 * Retorna {} quan no hi ha cap filtre actiu.
 */
export function buildAtletaRankingWhere(
    filters: AtletaRankingsPaginatsFiltersDTO,
): Prisma.AtletaRankingWhereInput {
    const conditions: Prisma.AtletaRankingWhereInput[] = [];

    for (const filter of SIMPLE_FILTERS) {
        const value = filters[filter.param];
        if (value === undefined || value === '') continue;

        const condition = filter.build(String(value));
        if (condition) conditions.push(condition);
    }

    // Rang de dates de la marca. Els extrems són a la zona horària de
    // l'aplicació: l'inici és a les 00:00 i el final a les 23:59:59.999.
    const inici = filters.dataMarcaInici;
    const fi = filters.dataMarcaFi;
    if (inici || fi) {
        const dataMarca: Prisma.DateTimeFilter = {};

        if (inici) dataMarca.gte = getDayRange(inici).start;
        if (fi) dataMarca.lte = getDayRange(fi).end;

        conditions.push({ dataMarca });
    }

    if (conditions.length === 0) return {};

    return { AND: conditions };
}
