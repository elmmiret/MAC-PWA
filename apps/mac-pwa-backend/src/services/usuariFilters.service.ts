import { Prisma } from '@prisma/client';
import type { UsuarisPaginatsFiltersDTO } from 'shared';
import { InvalidFilterError } from '../utils/errors.js';
import { getDayRange, isValidDateOnly, todayInAppTimeZone } from '../utils/zoned-date.js';

// Longitud màxima del text de cerca.
export const MAX_SEARCH_LENGTH = 100;

// Nombre màxim de paraules que es tenen en compte a la cerca.
const MAX_SEARCH_TOKENS = 10;

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Camps de data que es poden filtrar per rang.
type DateField = 'dataInscripcio' | 'dataBaixa' | 'dataAltaProva';

type SimpleFilterParam = 'categoriaId' | 'cerca' | 'entrenador';

type DateRangeStartParam = 'dataInscripcioInici' | 'dataBaixaInici' | 'dataAltaProvaInici';

type DateRangeEndParam = 'dataInscripcioFi' | 'dataBaixaFi' | 'dataAltaProvaFi';

// Filtros simples: un paràmetre de consulta -> una condició de Prisma.
// Per afegir un filtre nou basta amb afegir una entrada aquí.
const SIMPLE_FILTERS: { param: SimpleFilterParam; build: (raw: string) => Prisma.UsuariWhereInput | null }[] = [
    { param: 'categoriaId', build: buildCategoriaFilter },
    { param: 'cerca', build: buildCercaFilter },
    { param: 'entrenador', build: buildEntrenadorFilter },
];

// Filtres de rang de dates: dos paràmetres (inici i fi) -> una condició de Prisma.
// Per afegir un rang nou (per exemple, data de naixement) basta amb afegir una entrada aquí.
const DATE_RANGE_FILTERS: {
    field: DateField;
    startParam: DateRangeStartParam;
    endParam: DateRangeEndParam;
    label: string;
}[] = [
    {
        field: 'dataInscripcio',
        startParam: 'dataInscripcioInici',
        endParam: 'dataInscripcioFi',
        label: "la data d'inscripció",
    },
    {
        field: 'dataBaixa',
        startParam: 'dataBaixaInici',
        endParam: 'dataBaixaFi',
        label: 'la data de baixa',
    },
    {
        field: 'dataAltaProva',
        startParam: 'dataAltaProvaInici',
        endParam: 'dataAltaProvaFi',
        label: "la data d'alta a la prova",
    },
];

// Escapa els comodins de LIKE/ILIKE perquè el text buscat es tracti de forma literal.
function escapeLike(value: string): string {
    return value.replace(/[\\%_]/g, '\\$&');
}

function buildCategoriaFilter(raw: string): Prisma.UsuariWhereInput {
    return { categoriaId: raw };
}

function buildEntrenadorFilter(raw: string): Prisma.UsuariWhereInput | null {
    // La casella desmarcada significa "mostra tots els usuaris", és a dir, cap filtre.
    return raw === 'true' ? { entrenador: true } : null;
}

// Cerca textual al nom, cognoms i correu principal.
// Totes les paraules han d'aparèixer (AND entre paraules) i cada paraula pot
// aparèixer en qualsevol dels camps (OR entre camps).
function buildCercaFilter(raw: string): Prisma.UsuariWhereInput | null {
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
                { cognom1: { contains: token, mode: 'insensitive' } },
                { cognom2: { contains: token, mode: 'insensitive' } },
                { emailPrincipal: { contains: token, mode: 'insensitive' } },
            ],
        })),
    };
}

// Condició de rang per a un camp de data: inici i fi són opcionals i independents.
function buildDateRangeCondition(
    field: DateField,
    start?: string | undefined,
    end?: string | undefined,
): Prisma.UsuariWhereInput {
    const startDate = start ? getDayRange(start).start : undefined;
    const endDate = end ? getDayRange(end).end : undefined;

    const range = {
        ...(startDate ? { gte: startDate } : {}),
        ...(endDate ? { lte: endDate } : {}),
    };

    switch (field) {
        case 'dataInscripcio':
            return { dataInscripcio: range };
        case 'dataBaixa':
            return { dataBaixa: range };
        case 'dataAltaProva':
            return { dataAltaProva: range };
    }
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
export function parseUsuariFilters(query: Record<string, unknown>): UsuarisPaginatsFiltersDTO {
    const filters: UsuarisPaginatsFiltersDTO = {};

    const categoriaId = getRawValue(query, 'categoriaId');
    if (categoriaId) {
        if (!UUID_REGEX.test(categoriaId)) {
            throw new InvalidFilterError("L'identificador de categoria no és vàlid.");
        }
        filters.categoriaId = categoriaId;
    }

    const cerca = getRawValue(query, 'cerca');
    if (cerca) {
        if (cerca.length > MAX_SEARCH_LENGTH) {
            throw new InvalidFilterError(`La cerca és massa llarga (màxim ${MAX_SEARCH_LENGTH} caràcters).`);
        }
        filters.cerca = cerca;
    }

    const entrenador = getRawValue(query, 'entrenador');
    if (entrenador) {
        if (entrenador !== 'true' && entrenador !== 'false') {
            throw new InvalidFilterError("El filtre d'entrenador només admet els valors 'true' o 'false'.");
        }
        filters.entrenador = entrenador === 'true';
    }

    const today = todayInAppTimeZone();

    for (const range of DATE_RANGE_FILTERS) {
        const start = getRawValue(query, range.startParam);
        const end = getRawValue(query, range.endParam);

        if (!start && !end) continue;

        if (start && !isValidDateOnly(start)) {
            throw new InvalidFilterError(`L'inici de ${range.label} no és una data vàlida (format AAAA-MM-DD).`);
        }
        if (end && !isValidDateOnly(end)) {
            throw new InvalidFilterError(`El fi de ${range.label} no és una data vàlida (format AAAA-MM-DD).`);
        }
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
export function buildUsuariWhere(filters: UsuarisPaginatsFiltersDTO): Prisma.UsuariWhereInput {
    const conditions: Prisma.UsuariWhereInput[] = [];

    for (const filter of SIMPLE_FILTERS) {
        const value = filters[filter.param];
        if (value === undefined || value === '' || value === false) continue;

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
