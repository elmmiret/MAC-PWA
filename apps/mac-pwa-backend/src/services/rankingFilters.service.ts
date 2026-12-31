import { Prisma, TProva, TSexe } from '@prisma/client';
import type { RankingsPaginatsFiltersDTO } from 'shared';
import { InvalidFilterError } from '../utils/errors.js';
import { MAX_SEARCH_LENGTH, assertUuid, escapeLike } from '../utils/filters.js';

type SimpleFilterParam = 'nom' | 'categoriaId' | 'sexe' | 'tipus';

// Filtres simples: un paràmetre de consulta -> una condició de Prisma.
// Per afegir un filtre nou basta amb afegir una entrada aquí.
const SIMPLE_FILTERS: {
    param: SimpleFilterParam;
    build: (raw: string) => Prisma.RankingWhereInput | null;
}[] = [
    { param: 'nom', build: buildNomFilter },
    { param: 'categoriaId', build: buildCategoriaFilter },
    { param: 'sexe', build: buildSexeFilter },
    { param: 'tipus', build: buildTipusFilter },
];

// Cerca textual al nom del ranking: coincideix si el nom conté el text buscat
// (no fa falta que coincideixi el nom sencer) i no distingeix de majúscules.
function buildNomFilter(raw: string): Prisma.RankingWhereInput {
    return { nom: { contains: escapeLike(raw), mode: 'insensitive' } };
}

function buildCategoriaFilter(raw: string): Prisma.RankingWhereInput {
    return { categoriaId: raw };
}

function buildSexeFilter(raw: string): Prisma.RankingWhereInput {
    return { sexe: raw as TSexe };
}

function buildTipusFilter(raw: string): Prisma.RankingWhereInput {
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
export function parseRankingFilters(query: Record<string, unknown>): RankingsPaginatsFiltersDTO {
    const filters: RankingsPaginatsFiltersDTO = {};

    const nom = getRawValue(query, 'nom');
    if (nom) {
        if (nom.length > MAX_SEARCH_LENGTH) {
            throw new InvalidFilterError(`El nom és massa llarg (màxim ${MAX_SEARCH_LENGTH} caràcters).`);
        }
        filters.nom = nom;
    }

    const categoriaId = getRawValue(query, 'categoriaId');
    if (categoriaId) {
        filters.categoriaId = assertUuid(categoriaId, 'categoria');
    }

    const sexe = getRawValue(query, 'sexe');
    if (sexe) {
        if (sexe !== 'M' && sexe !== 'F') {
            throw new InvalidFilterError(`Sexe invàlid: ${sexe}. Els valors vàlids són M i F.`);
        }
        filters.sexe = sexe;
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
export function buildRankingWhere(filters: RankingsPaginatsFiltersDTO): Prisma.RankingWhereInput {
    const conditions: Prisma.RankingWhereInput[] = [];

    for (const filter of SIMPLE_FILTERS) {
        const value = filters[filter.param];
        if (value === undefined || value === '') continue;

        const condition = filter.build(String(value));
        if (condition) conditions.push(condition);
    }

    if (conditions.length === 0) return {};

    return { AND: conditions };
}
