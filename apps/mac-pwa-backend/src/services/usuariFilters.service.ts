import { Prisma, TMetodePagament } from '@prisma/client';
import type { MetodePagament, UsuarisPaginatsFiltersDTO } from 'shared';
import { InvalidFilterError } from '../utils/errors.js';
import { MAX_SEARCH_LENGTH, assertBoolean, assertDateOnly, assertUuid, escapeLike } from '../utils/filters.js';
import { getDayRange, todayInAppTimeZone } from '../utils/zoned-date.js';

// Nombre màxim de paraules que es tenen en compte a la cerca.
const MAX_SEARCH_TOKENS = 10;

// Camps de data que es poden filtrar per rang.
type DateField = 'dataNaixement' | 'dataInscripcio' | 'dataBaixa' | 'dataAltaProva';

type SimpleFilterParam =
    | 'categoriaId'
    | 'cerca'
    | 'numeroSoci'
    | 'numeroSociCerca'
    | 'entrenador'
    | 'senseCategoria'
    | 'email'
    | 'metodePagamentDefecte';

type DateRangeStartParam = 'dataNaixementInici' | 'dataInscripcioInici' | 'dataBaixaInici' | 'dataAltaProvaInici';

type DateRangeEndParam = 'dataNaixementFi' | 'dataInscripcioFi' | 'dataBaixaFi' | 'dataAltaProvaFi';

// Filtros simples: un paràmetre de consulta -> una condició de Prisma.
// Per afegir un filtre nou basta amb afegir una entrada aquí.
const SIMPLE_FILTERS: { param: SimpleFilterParam; build: (raw: string) => Prisma.UsuariWhereInput | null }[] = [
    { param: 'categoriaId', build: buildCategoriaFilter },
    { param: 'cerca', build: buildCercaFilter },
    { param: 'numeroSoci', build: buildNumeroSociFilter },
    { param: 'numeroSociCerca', build: buildNumeroSociCercaFilter },
    { param: 'entrenador', build: buildEntrenadorFilter },
    { param: 'senseCategoria', build: buildSenseCategoriaFilter },
    { param: 'email', build: buildEmailFilter },
    { param: 'metodePagamentDefecte', build: buildMetodePagamentDefecteFilter },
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
        field: 'dataNaixement',
        startParam: 'dataNaixementInici',
        endParam: 'dataNaixementFi',
        label: 'la data de naixement',
    },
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

function buildCategoriaFilter(raw: string): Prisma.UsuariWhereInput {
    return { categoriaId: raw };
}

function buildEntrenadorFilter(raw: string): Prisma.UsuariWhereInput | null {
    // La casella desmarcada significa "mostra tots els usuaris", és a dir, cap filtre.
    return raw === 'true' ? { entrenador: true } : null;
}

// Només els usuaris que no tenen categoria assignada.
function buildSenseCategoriaFilter(raw: string): Prisma.UsuariWhereInput | null {
    // La casella desmarcada significa "mostra tots els usuaris", és a dir, cap filtre.
    return raw === 'true' ? { categoriaId: null } : null;
}

// Cerca textual al correu principal (coincidència parcial, insensible a la
// caixa). Els comodins de SQL s'escapen perquè un «_» es tracti com un caràcter
// literal.
function buildEmailFilter(raw: string): Prisma.UsuariWhereInput {
    return { emailPrincipal: { contains: escapeLike(raw), mode: 'insensitive' } };
}

// Mètode de pagament per defecte de l'usuari (SEPA, efectiu, Bizum o transferència).
function buildMetodePagamentDefecteFilter(raw: string): Prisma.UsuariWhereInput {
    return { metodePagamentDefecte: raw as TMetodePagament };
}

// Cerca textual al nom i als cognoms.
// Totes les paraules han d'aparèixer (AND entre paraules) i cada paraula pot
// aparèixer en qualsevol dels camps (OR entre camps).
// El número de soci NO forma part d'aquesta cerca: té un filtre propi, amb
// coincidència exacta (vegeu buildNumeroSociFilter).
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
            ],
        })),
    };
}

// Número de soci exacte: tota la cadena ha de coincidir amb el número, de manera
// que «2» només correspon al «2» i no al «12» ni al «22».
// Els comodins de SQL s'escapen perquè un «_» es tracti com un caràcter literal.
function buildNumeroSociFilter(raw: string): Prisma.UsuariWhereInput {
    return { numeroSoci: { equals: escapeLike(raw), mode: 'insensitive' } };
}

// Cerca parcial al número de soci: la cadena ha d'aparèixer dins del número,
// de manera que «1» troba el «1», el «11» i el «201» (a diferència del filtre
// exacte, que només trobaria el «1»). Els comodins de SQL s'escapen perquè un
// «_» es tracti com un caràcter literal.
function buildNumeroSociCercaFilter(raw: string): Prisma.UsuariWhereInput {
    return { numeroSoci: { contains: escapeLike(raw), mode: 'insensitive' } };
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
        case 'dataNaixement':
            return { dataNaixement: range };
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
        filters.categoriaId = assertUuid(categoriaId, 'categoria');
    }

    const cerca = getRawValue(query, 'cerca');
    if (cerca) {
        if (cerca.length > MAX_SEARCH_LENGTH) {
            throw new InvalidFilterError(`La cerca és massa llarga (màxim ${MAX_SEARCH_LENGTH} caràcters).`);
        }
        filters.cerca = cerca;
    }

    const numeroSoci = getRawValue(query, 'numeroSoci');
    if (numeroSoci) {
        if (numeroSoci.length > MAX_SEARCH_LENGTH) {
            throw new InvalidFilterError(`El número de soci és massa llarg (màxim ${MAX_SEARCH_LENGTH} caràcters).`);
        }
        filters.numeroSoci = numeroSoci;
    }

    const numeroSociCerca = getRawValue(query, 'numeroSociCerca');
    if (numeroSociCerca) {
        if (numeroSociCerca.length > MAX_SEARCH_LENGTH) {
            throw new InvalidFilterError(`La cerca del número de soci és massa llarga (màxim ${MAX_SEARCH_LENGTH} caràcters).`);
        }
        filters.numeroSociCerca = numeroSociCerca;
    }

    // L'estat d'administrador viu al claim de Firebase, no a la base de dades:
    // el filtre el resol el servei (administradors: true, false o 'all').
    const admin = getRawValue(query, 'admin');
    if (admin !== undefined && admin !== '') {
        if (admin === 'all') {
            filters.admin = 'all';
        } else {
            filters.admin = assertBoolean(admin, 'admin');
        }
    }

    const email = getRawValue(query, 'email');
    if (email) {
        if (email.length > MAX_SEARCH_LENGTH) {
            throw new InvalidFilterError(`El correu és massa llarg (màxim ${MAX_SEARCH_LENGTH} caràcters).`);
        }
        filters.email = email;
    }

    const metodePagamentDefecte = getRawValue(query, 'metodePagamentDefecte');
    if (metodePagamentDefecte) {
        if (!Object.values(TMetodePagament).includes(metodePagamentDefecte as TMetodePagament)) {
            throw new InvalidFilterError(`Mètode de pagament per defecte invàlid: ${metodePagamentDefecte}.`);
        }
        filters.metodePagamentDefecte = metodePagamentDefecte as MetodePagament;
    }

    const entrenador = getRawValue(query, 'entrenador');
    if (entrenador) {
        filters.entrenador = assertBoolean(entrenador, 'entrenador');
    }

    const senseCategoria = getRawValue(query, 'senseCategoria');
    if (senseCategoria) {
        filters.senseCategoria = assertBoolean(senseCategoria, 'senseCategoria');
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
