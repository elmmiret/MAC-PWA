import { Prisma, TEstat, TMetodePagament, TQuota } from '@prisma/client';
import type { MetodePagament, PagamentEstat, PagamentsPaginatsFiltersDTO, QuotaTipus } from 'shared';
import { InvalidFilterError } from '../utils/errors.js';
import { MAX_SEARCH_LENGTH, assertBoolean, assertDateOnly, assertNonNegativeNumber, assertUuid, escapeLike } from '../utils/filters.js';
import { PERIODE_FACTURACIO_EXAMPLE, isValidPeriodeFacturacio, normalizePeriodeFacturacio } from '../utils/periodes.js';
import { getDayRange, todayInAppTimeZone } from '../utils/zoned-date.js';

// Nombre màxim de paraules que es tenen en compte a la cerca.
const MAX_SEARCH_TOKENS = 10;

type SimpleFilterParam =
    | 'cerca'
    | 'numeroSoci'
    | 'referencia'
    | 'categoriaId'
    | 'tipus'
    | 'estat'
    | 'metodePagament'
    | 'periodeFacturacio'
    | 'remesaId'
    | 'preuMinim'
    | 'preuMaxim'
    | 'usuariId';

type DateRangeStartParam = 'dataCreacioInici' | 'dataPagamentInici' | 'dataLimitInici';

type DateRangeEndParam = 'dataCreacioFi' | 'dataPagamentFi' | 'dataLimitFi';

// Filtres simples: un paràmetre de consulta -> una condició de Prisma.
// Per afegir un filtre nou basta amb afegir una entrada aquí.
const SIMPLE_FILTERS: { param: SimpleFilterParam; build: (raw: string) => Prisma.PagamentWhereInput | null }[] = [
    { param: 'cerca', build: buildCercaFilter },
    { param: 'numeroSoci', build: buildNumeroSociFilter },
    { param: 'referencia', build: buildReferenciaFilter },
    { param: 'categoriaId', build: buildCategoriaFilter },
    { param: 'tipus', build: buildTipusFilter },
    { param: 'estat', build: buildEstatFilter },
    { param: 'metodePagament', build: buildMetodePagamentFilter },
    { param: 'periodeFacturacio', build: buildPeriodeFacturacioFilter },
    { param: 'remesaId', build: buildRemesaFilter },
    { param: 'preuMinim', build: buildPreuMinimFilter },
    { param: 'preuMaxim', build: buildPreuMaximFilter },
    { param: 'usuariId', build: buildUsuariIdFilter },
];

// Filtres de rang de dates: dos paràmetres (inici i fi) -> una condició de Prisma.
const DATE_RANGE_FILTERS: {
    field: 'createdAt' | 'dataPagament' | 'dataLimit';
    startParam: DateRangeStartParam;
    endParam: DateRangeEndParam;
    label: string;
}[] = [
    {
        field: 'createdAt',
        startParam: 'dataCreacioInici',
        endParam: 'dataCreacioFi',
        label: 'la data de creació',
    },
    {
        field: 'dataPagament',
        startParam: 'dataPagamentInici',
        endParam: 'dataPagamentFi',
        label: 'la data de pagament',
    },
    {
        field: 'dataLimit',
        startParam: 'dataLimitInici',
        endParam: 'dataLimitFi',
        label: 'la data de venciment',
    },
];

// Cerca textual al nom i als cognoms de l'usuari del rebut.
// Totes les paraules han d'aparèixer (AND entre paraules) i cada paraula pot
// aparèixer en qualsevol dels camps (OR entre camps).
// El número de soci i la referència SEPA NO formen part d'aquesta cerca: tenen
// un filtre propi cada un (vegeu buildNumeroSociFilter i buildReferenciaFilter).
function buildCercaFilter(raw: string): Prisma.PagamentWhereInput | null {
    const tokens = raw
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, MAX_SEARCH_TOKENS)
        .map(escapeLike);

    if (tokens.length === 0) return null;

    return {
        AND: tokens.map((token) => ({
            OR: [
                { usuari: { nom: { contains: token, mode: 'insensitive' } } },
                { usuari: { cognom1: { contains: token, mode: 'insensitive' } } },
                { usuari: { cognom2: { contains: token, mode: 'insensitive' } } },
            ],
        })),
    };
}

// Número de soci exacte de l'usuari del rebut: tota la cadena ha de coincidir
// amb el número, de manera que «2» només correspon al «2» i no al «12» ni al «22».
// Els comodins de SQL s'escapen perquè un «_» es tracti com un caràcter literal.
function buildNumeroSociFilter(raw: string): Prisma.PagamentWhereInput {
    return { usuari: { numeroSoci: { equals: escapeLike(raw), mode: 'insensitive' } } };
}

// Referència SEPA del rebut (EndToEndId). El banc la retorna quan un rebut és
// retornat, i és la forma més ràpida de trobar el rebut dins d'una remesa.
function buildReferenciaFilter(raw: string): Prisma.PagamentWhereInput {
    return { idExtremAExtrem: { contains: escapeLike(raw), mode: 'insensitive' } };
}

// Categoria de la quota config del pagament (no la de l'usuari): el pagament
// queda lligat a la categoria que es va facturar.
function buildCategoriaFilter(raw: string): Prisma.PagamentWhereInput {
    return { quotaConfig: { categoriaId: raw } };
}

function buildTipusFilter(raw: string): Prisma.PagamentWhereInput {
    return { quotaConfig: { tipus: raw as TQuota } };
}

function buildEstatFilter(raw: string): Prisma.PagamentWhereInput {
    return { estat: raw as TEstat };
}

// Mètode de pagament del rebut (SEPA, efectiu, Bizum o transferència).
function buildMetodePagamentFilter(raw: string): Prisma.PagamentWhereInput {
    return { metodePagament: raw as TMetodePagament };
}

// Període facturat del rebut (p. ex. «2026-12»).
function buildPeriodeFacturacioFilter(raw: string): Prisma.PagamentWhereInput {
    return { periodeFacturacio: raw };
}

// Remesa SEPA on ha entrat el rebut (identificador exacte).
function buildRemesaFilter(raw: string): Prisma.PagamentWhereInput {
    return { remesaId: raw };
}

function buildPreuMinimFilter(raw: string): Prisma.PagamentWhereInput {
    return { preu: { gte: Number(raw) } };
}

function buildPreuMaximFilter(raw: string): Prisma.PagamentWhereInput {
    return { preu: { lte: Number(raw) } };
}

// Usuari exacte del pagament. Serveix per veure els pagaments d'un usuari concret
// sense passar per la cerca textual.
function buildUsuariIdFilter(raw: string): Prisma.PagamentWhereInput {
    return { usuariId: raw };
}

// Condició de rang per a un camp de data: inici i fi són opcionals i independents.
function buildDateRangeCondition(
    field: 'createdAt' | 'dataPagament' | 'dataLimit',
    start?: string | undefined,
    end?: string | undefined,
): Prisma.PagamentWhereInput {
    const startDate = start ? getDayRange(start).start : undefined;
    const endDate = end ? getDayRange(end).end : undefined;

    const range = {
        ...(startDate ? { gte: startDate } : {}),
        ...(endDate ? { lte: endDate } : {}),
    };

    return { [field]: range };
}

function getRawValue(query: Record<string, unknown>, key: string): string | undefined {
    const value = query[key];
    if (typeof value === 'string') return value.trim();
    // Els filtres também poden arribar al cos de la petició (accions massives),
    // on els preus s'envien com a nombres.
    if (typeof value === 'number' && Number.isFinite(value)) return String(value);
    // Els filtres booleanos (vencuts) també poden arribar al cos de la petició.
    if (typeof value === 'boolean') return String(value);
    if (Array.isArray(value) && typeof value[0] === 'string') return value[0].trim();
    return undefined;
}

/**
 * Valida els filtres rebuts per query i els converteix en el DTO compartit.
 * Lança InvalidFilterError si algun valor no és vàlid (es tradueix a HTTP 400).
 */
export function parsePagamentFilters(query: Record<string, unknown>): PagamentsPaginatsFiltersDTO {
    const filters: PagamentsPaginatsFiltersDTO = {};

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

    const referencia = getRawValue(query, 'referencia');
    if (referencia) {
        if (referencia.length > MAX_SEARCH_LENGTH) {
            throw new InvalidFilterError(`La referència és massa llarga (màxim ${MAX_SEARCH_LENGTH} caràcters).`);
        }
        filters.referencia = referencia;
    }

    const categoriaId = getRawValue(query, 'categoriaId');
    if (categoriaId) {
        filters.categoriaId = assertUuid(categoriaId, 'categoria');
    }

    const tipus = getRawValue(query, 'tipus');
    if (tipus) {
        if (!Object.values(TQuota).includes(tipus as TQuota)) {
            throw new InvalidFilterError(`Tipus de quota invàlid: ${tipus}.`);
        }
        filters.tipus = tipus as QuotaTipus;
    }

    const estat = getRawValue(query, 'estat');
    if (estat) {
        if (!Object.values(TEstat).includes(estat as TEstat)) {
            throw new InvalidFilterError(`Estat de pagament invàlid: ${estat}.`);
        }
        filters.estat = estat as PagamentEstat;
    }

    const metodePagament = getRawValue(query, 'metodePagament');
    if (metodePagament) {
        if (!Object.values(TMetodePagament).includes(metodePagament as TMetodePagament)) {
            throw new InvalidFilterError(`Mètode de pagament invàlid: ${metodePagament}.`);
        }
        filters.metodePagament = metodePagament as MetodePagament;
    }

    const periodeFacturacio = getRawValue(query, 'periodeFacturacio');
    if (periodeFacturacio) {
        // El filtre ha de tenir el mateix format que el període emmagatzemat
        // (AAAA-MM): altrament no correspondria a cap rebut.
        if (!isValidPeriodeFacturacio(periodeFacturacio)) {
            throw new InvalidFilterError(
                `El període de facturació ha de tenir el format AAAA-MM (per exemple, «${PERIODE_FACTURACIO_EXAMPLE}»).`,
            );
        }
        filters.periodeFacturacio = normalizePeriodeFacturacio(periodeFacturacio);
    }

    const remesaId = getRawValue(query, 'remesaId');
    if (remesaId) {
        filters.remesaId = assertUuid(remesaId, 'remesa');
    }

    const remesaNom = getRawValue(query, 'remesaNom');
    if (remesaNom) {
        if (remesaNom.length > MAX_SEARCH_LENGTH) {
            throw new InvalidFilterError(`El nom de la remesa és massa llarg (màxim ${MAX_SEARCH_LENGTH} caràcters).`);
        }
        filters.remesaNom = remesaNom;
    }

    const preuMinim = getRawValue(query, 'preuMinim');
    if (preuMinim) {
        filters.preuMinim = assertNonNegativeNumber(preuMinim, 'preu mínim');
    }

    const preuMaxim = getRawValue(query, 'preuMaxim');
    if (preuMaxim) {
        filters.preuMaxim = assertNonNegativeNumber(preuMaxim, 'preu màxim');
    }

    const vencuts = getRawValue(query, 'vencuts');
    if (vencuts !== undefined) {
        filters.vencuts = assertBoolean(vencuts, 'vencuts');
    }

    const usuariId = getRawValue(query, 'usuariId');
    if (usuariId) {
        filters.usuariId = assertUuid(usuariId, 'usuari');
    }

    if (
        filters.preuMinim !== undefined
        && filters.preuMaxim !== undefined
        && filters.preuMinim > filters.preuMaxim
    ) {
        throw new InvalidFilterError('El preu mínim no pot ser superior al preu màxim.');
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
 * Indica si hi ha algun filtre actiu. Serveix per evitar les accions massives
 * sense cap filtre (que afectarien tota la taula).
 */
export function hasActivePagamentFilters(filters: PagamentsPaginatsFiltersDTO): boolean {
    return Object.values(filters).some(
        (value) => value !== undefined && value !== '' && value !== false,
    );
}

/**
 * Converteix els filtres validats en un filtre de Prisma.
 * Retorna {} quan no hi ha cap filtre actiu.
 *
 * El filtre «remesaNom» NO es resol aquí: ha de ser insensible als accents i la
 * base de dades no ho pot fer. El resol PagamentService.buildWhere(), que
 * calcula els ids de les remeses que coincideixen i filtra per ells.
 */
export function buildPagamentWhere(filters: PagamentsPaginatsFiltersDTO): Prisma.PagamentWhereInput {
    const conditions: Prisma.PagamentWhereInput[] = [];

    for (const filter of SIMPLE_FILTERS) {
        const value = filters[filter.param];
        if (value === undefined || value === '') continue;

        const condition = filter.build(String(value));
        if (condition) conditions.push(condition);
    }

    for (const range of DATE_RANGE_FILTERS) {
        const start = filters[range.startParam];
        const end = filters[range.endParam];
        if (!start && !end) continue;

        conditions.push(buildDateRangeCondition(range.field, start, end));
    }

    // Pagaments vencuts: el venciment (dataLimit) és anterior a l'inici del dia
    // d'avui, de manera que un pagament que avui venç encara no es considera
    // vençut. El límit de dia es calcula en la zona horaria de l'aplicació.
    if (filters.vencuts === true) {
        conditions.push({ dataLimit: { lt: getDayRange(todayInAppTimeZone()).start } });
    }

    if (conditions.length === 0) return {};

    return { AND: conditions };
}
