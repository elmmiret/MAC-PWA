import { Prisma, TProva } from '@prisma/client';
import type { ProvasPaginatsFiltersDTO } from 'shared';
import { InvalidFilterError } from '../utils/errors.js';
import { MAX_SEARCH_LENGTH, escapeLike } from '../utils/filters.js';

type SimpleFilterParam = 'nom' | 'tipus';

// Filtres simples: un paràmetre de consulta -> una condició de Prisma.
// Per afegir un filtre nou basta amb afegir una entrada aquí.
const SIMPLE_FILTERS: {
    param: SimpleFilterParam;
    build: (raw: string) => Prisma.ProvaWhereInput | null;
}[] = [
    { param: 'nom', build: buildNomFilter },
    { param: 'tipus', build: buildTipusFilter },
];

// Cerca textual al nom de la prova: coincideix si el nom conté el text buscat
// (no fa falta que coincideixi el nom sencer) i no distingeix de majúscules.
function buildNomFilter(raw: string): Prisma.ProvaWhereInput {
    return { nom: { contains: escapeLike(raw), mode: 'insensitive' } };
}

function buildTipusFilter(raw: string): Prisma.ProvaWhereInput {
    return { tipus: raw as TProva };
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
export function parseProvaFilters(query: Record<string, unknown>): ProvasPaginatsFiltersDTO {
    const filters: ProvasPaginatsFiltersDTO = {};

    const nom = getRawValue(query, 'nom');
    if (nom) {
        if (nom.length > MAX_SEARCH_LENGTH) {
            throw new InvalidFilterError(`El nom és massa llarg (màxim ${MAX_SEARCH_LENGTH} caràcters).`);
        }
        filters.nom = nom;
    }

    const tipus = getRawValue(query, 'tipus');
    if (tipus) {
        if (!Object.values(TProva).includes(tipus as TProva)) {
            throw new InvalidFilterError(
                `Tipus de prova invàlid: ${tipus}. Els valors vàlids són: ${Object.values(TProva).join(', ')}.`,
            );
        }
        filters.tipus = tipus;
    }

    return filters;
}

/**
 * Converteix els filtres validats en un filtre de Prisma.
 * Retorna {} quan no hi ha cap filtre actiu.
 */
export function buildProvaWhere(filters: ProvasPaginatsFiltersDTO): Prisma.ProvaWhereInput {
    const conditions: Prisma.ProvaWhereInput[] = [];

    for (const filter of SIMPLE_FILTERS) {
        const value = filters[filter.param];
        if (value === undefined || value === '') continue;

        const condition = filter.build(String(value));
        if (condition) conditions.push(condition);
    }

    if (conditions.length === 0) return {};

    return { AND: conditions };
}
