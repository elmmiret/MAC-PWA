import { Prisma } from '@prisma/client';
import type { NoticiesPaginatsFiltersDTO } from 'shared';
import { InvalidFilterError } from '../utils/errors.js';
import { assertDateOnly } from '../utils/filters.js';
import { getDayRange, todayInAppTimeZone } from '../utils/zoned-date.js';

// Filtres de rang de dates: dos paràmetres (inici i fi) -> una condició de
// Prisma. La notícia no té cap camp de data propi: el rang filtra per la data
// de creació, que és la de publicació.
const DATE_RANGE_FILTERS: {
    field: 'createdAt';
    startParam: 'dataInici';
    endParam: 'dataFi';
    label: string;
}[] = [
    {
        field: 'createdAt',
        startParam: 'dataInici',
        endParam: 'dataFi',
        label: 'la data de la notícia',
    },
];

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
export function parseNoticiesFilters(query: Record<string, unknown>): NoticiesPaginatsFiltersDTO {
    const filters: NoticiesPaginatsFiltersDTO = {};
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
 */
export function buildNoticiaWhere(filters: NoticiesPaginatsFiltersDTO): Prisma.NoticiaWhereInput {
    const conditions: Prisma.NoticiaWhereInput[] = [];

    for (const range of DATE_RANGE_FILTERS) {
        const start = filters[range.startParam];
        const end = filters[range.endParam];
        if (!start && !end) continue;

        const startDate = start ? getDayRange(start).start : undefined;
        const endDate = end ? getDayRange(end).end : undefined;

        conditions.push({
            [range.field]: {
                ...(startDate ? { gte: startDate } : {}),
                ...(endDate ? { lte: endDate } : {}),
            },
        });
    }

    if (conditions.length === 0) return {};

    return { AND: conditions };
}
