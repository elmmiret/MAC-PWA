import { Prisma, TEstatRemesa } from '@prisma/client';
import type { RemesaEstat, RemesesPaginatsFiltersDTO } from 'shared';
import { InvalidFilterError } from '../utils/errors.js';
import { MAX_SEARCH_LENGTH, assertDateOnly } from '../utils/filters.js';
import { getDayRange, todayInAppTimeZone } from '../utils/zoned-date.js';

// Filtres simples: un paràmetre de consulta -> una condició de Prisma.
// Per afegir un filtre nou basta amb afegir una entrada aquí.
//
// La cerca textual («cerca») NO es resol aquí: ha de ser insensible als accents
// i la base de dades no ho pot fer. La resol RemesaService.buildWhere(), que
// calcula els ids de les remeses que coincideixen i filtra per ells.
const SIMPLE_FILTERS: { param: 'estat'; build: (raw: string) => Prisma.RemesaWhereInput | null }[] = [
    { param: 'estat', build: buildEstatFilter },
];

type DateRangeStartParam = 'dataCobramentInici' | 'createdAtInici' | 'enviatElInici';

type DateRangeEndParam = 'dataCobramentFi' | 'createdAtFi' | 'enviatElFi';

// Filtres de rang de dates: dos paràmetres (inici i fi) -> una condició de Prisma.
// Per afegir un rang nou basta amb afegir una entrada aquí.
const DATE_RANGE_FILTERS: {
    field: 'dataCobrament' | 'createdAt' | 'enviatEl';
    startParam: DateRangeStartParam;
    endParam: DateRangeEndParam;
    label: string;
}[] = [
    {
        field: 'dataCobrament',
        startParam: 'dataCobramentInici',
        endParam: 'dataCobramentFi',
        label: 'la data de cobrament',
    },
    {
        field: 'createdAt',
        startParam: 'createdAtInici',
        endParam: 'createdAtFi',
        label: 'la data de creació',
    },
    {
        field: 'enviatEl',
        startParam: 'enviatElInici',
        endParam: 'enviatElFi',
        label: "la data d'enviament",
    },
];

// Condició de rang per a un camp de data: inici i fi són opcionals i independents.
function buildDateRangeCondition(
    field: 'dataCobrament' | 'createdAt' | 'enviatEl',
    start?: string | undefined,
    end?: string | undefined,
): Prisma.RemesaWhereInput {
    const startDate = start ? getDayRange(start).start : undefined;
    const endDate = end ? getDayRange(end).end : undefined;

    const range = {
        ...(startDate ? { gte: startDate } : {}),
        ...(endDate ? { lte: endDate } : {}),
    };

    return { [field]: range };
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

    const today = todayInAppTimeZone();

    for (const range of DATE_RANGE_FILTERS) {
        const start = getRawValue(query, range.startParam);
        const end = getRawValue(query, range.endParam);

        if (!start && !end) continue;

        if (start) assertDateOnly(start, `L'inici de ${range.label}`);
        if (end) assertDateOnly(end, `El fi de ${range.label}`);
        if (start && end && start > end) {
            throw new InvalidFilterError(`L'inici de ${range.label} no pot ser posterior al fi.`);
        }
        if (end && end > today) {
            throw new InvalidFilterError(`El fi de ${range.label} no pot ser posterior a la data actual.`);
        }

        if (start) filters[range.startParam] = start;
        if (end) filters[range.endParam] = end;
    }

    return filters;
}

/**
 * Converteix els filtres validats en un filtre de Prisma.
 * Retorna {} quan no hi ha cap filtre actiu.
 *
 * La cerca textual («cerca») NO s'hi aplica: la resol RemesaService.buildWhere(),
 * perquè ha de ser insensible als accents.
 */
export function buildRemesaWhere(filters: RemesesPaginatsFiltersDTO): Prisma.RemesaWhereInput {
    const conditions: Prisma.RemesaWhereInput[] = [];

    for (const filter of SIMPLE_FILTERS) {
        const value = filters[filter.param];
        if (value === undefined) continue;

        const condition = filter.build(String(value));
        if (condition) conditions.push(condition);
    }

    for (const range of DATE_RANGE_FILTERS) {
        const start = filters[range.startParam];
        const end = filters[range.endParam];
        if (!start && !end) continue;

        conditions.push(buildDateRangeCondition(range.field, start, end));
    }

    if (conditions.length === 0) return {};

    return { AND: conditions };
}
