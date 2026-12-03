import { Prisma, TQuota } from '@prisma/client';
import type { QuotaConfigsPaginatsFiltersDTO, QuotaTipus } from 'shared';
import { InvalidFilterError } from '../utils/errors.js';
import { MAX_SEARCH_LENGTH, assertNonNegativeNumber, assertSeason, assertUuid, escapeLike } from '../utils/filters.js';

type SimpleFilterParam = 'activa' | 'categoriaId' | 'nom' | 'tipus' | 'temporada' | 'preuMinim';

type ActivaFilterValue = 'actives' | 'inactives' | 'all';

const ACTIVA_VALUES: ActivaFilterValue[] = ['actives', 'inactives', 'all'];

// Filtros simples: un paràmetre de consulta -> una condició de Prisma.
// Per afegir un filtre nou basta amb afegir una entrada aquí.
const SIMPLE_FILTERS: {
    param: SimpleFilterParam;
    build: (raw: string) => Prisma.QuotaConfigWhereInput | null;
}[] = [
    { param: 'activa', build: buildActivaFilter },
    { param: 'categoriaId', build: buildCategoriaFilter },
    { param: 'nom', build: buildNomFilter },
    { param: 'tipus', build: buildTipusFilter },
    { param: 'temporada', build: buildTemporadaFilter },
    { param: 'preuMinim', build: buildPreuMinimFilter },
];

// Estat actiu: 'actives', 'inactives' o 'all' (sense filtre).
function buildActivaFilter(raw: string): Prisma.QuotaConfigWhereInput | null {
    if (raw === 'actives') return { activa: true };
    if (raw === 'inactives') return { activa: false };
    return null;
}

function buildCategoriaFilter(raw: string): Prisma.QuotaConfigWhereInput {
    return { categoriaId: raw };
}

// Cerca textual al nom: coincideix si el nom conté el text buscat
// (no fa falta que coincideixii el nom sencer, ni que estigui al principi).
function buildNomFilter(raw: string): Prisma.QuotaConfigWhereInput {
    return { nom: { contains: escapeLike(raw), mode: 'insensitive' } };
}

function buildTipusFilter(raw: string): Prisma.QuotaConfigWhereInput {
    return { tipus: raw as TQuota };
}

// La QuotaConfig ha d'aplicar la temporada buscada.
function buildTemporadaFilter(raw: string): Prisma.QuotaConfigWhereInput {
    return { temporadesAplicada: { has: raw } };
}

// Preu base igual o superior al mínim indicat.
function buildPreuMinimFilter(raw: string): Prisma.QuotaConfigWhereInput {
    return { preuBase: { gte: Number(raw) } };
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
export function parseQuotaConfigFilters(query: Record<string, unknown>): QuotaConfigsPaginatsFiltersDTO {
    const filters: QuotaConfigsPaginatsFiltersDTO = {};

    const activa = getRawValue(query, 'activa');
    if (activa) {
        if (!ACTIVA_VALUES.includes(activa as ActivaFilterValue)) {
            throw new InvalidFilterError("El filtre d'estat només admet els valors 'actives', 'inactives' o 'all'.");
        }
        filters.activa = activa as ActivaFilterValue;
    }

    const categoriaId = getRawValue(query, 'categoriaId');
    if (categoriaId) {
        filters.categoriaId = assertUuid(categoriaId, 'categoria');
    }

    const nom = getRawValue(query, 'nom');
    if (nom) {
        if (nom.length > MAX_SEARCH_LENGTH) {
            throw new InvalidFilterError(`El nom és massa llarg (màxim ${MAX_SEARCH_LENGTH} caràcters).`);
        }
        filters.nom = nom;
    }

    const tipus = getRawValue(query, 'tipus');
    if (tipus) {
        if (!Object.values(TQuota).includes(tipus as TQuota)) {
            throw new InvalidFilterError(`Tipus de quota invàlid: ${tipus}.`);
        }
        filters.tipus = tipus as QuotaTipus;
    }

    const temporada = getRawValue(query, 'temporada');
    if (temporada) {
        filters.temporada = assertSeason(temporada);
    }

    const preuMinim = getRawValue(query, 'preuMinim');
    if (preuMinim) {
        filters.preuMinim = assertNonNegativeNumber(preuMinim, 'preu mínim');
    }

    return filters;
}

/**
 * Converteix els filtres validats en un filtre de Prisma.
 * Retorna {} quan no hi ha cap filtre actiu.
 */
export function buildQuotaConfigWhere(filters: QuotaConfigsPaginatsFiltersDTO): Prisma.QuotaConfigWhereInput {
    const conditions: Prisma.QuotaConfigWhereInput[] = [];

    for (const filter of SIMPLE_FILTERS) {
        const value = filters[filter.param];
        if (value === undefined || value === '') continue;

        const condition = filter.build(String(value));
        if (condition) conditions.push(condition);
    }

    if (conditions.length === 0) return {};

    return { AND: conditions };
}
