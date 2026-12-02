import { InvalidFilterError } from './errors.js';

// Mida de pàgina estàndard de l'aplicació.
export const DEFAULT_PAGE_SIZE = 10;
export const MAX_PAGE_SIZE = 100;

/**
 * Valida el paràmetre `limit` de la query.
 * Si no s'indica, es retorna la mida de pàgina estàndard.
 */
export function parseLimitQuery(raw: string | undefined): number {
    if (raw === undefined || raw.trim() === '') return DEFAULT_PAGE_SIZE;

    const limit = Number(raw);
    if (!Number.isInteger(limit) || limit < 1 || limit > MAX_PAGE_SIZE) {
        throw new InvalidFilterError(`El paràmetre limit ha de ser un enter entre 1 i ${MAX_PAGE_SIZE}.`);
    }
    return limit;
}

/**
 * Normalitza el cursor de la query. Si s'indica un patró, el cursor ha de complir-lo.
 */
export function parseCursorQuery(raw: string | undefined, pattern?: RegExp): string | undefined {
    const cursor = raw?.trim();
    if (!cursor) return undefined;

    if (pattern && !pattern.test(cursor)) {
        throw new InvalidFilterError('El paràmetre cursor no és vàlid.');
    }
    return cursor;
}

export interface PaginatedResult<T> {
    data: T[];
    nextCursor: string | null;
    total: number;
}

/**
 * Construeix la resposta paginada a partir de `limit + 1` files:
 * la fila extra indica si hi ha una pàgina següent sense fer un count addicional.
 */
export function buildPaginatedResult<T>(
    rows: T[],
    limit: number,
    getCursor: (row: T) => string,
    total: number,
): PaginatedResult<T> {
    const hasMore = rows.length > limit;
    const items = hasMore ? rows.slice(0, limit) : rows;
    const last = items[items.length - 1];

    return {
        data: items,
        nextCursor: hasMore && last !== undefined ? getCursor(last) : null,
        total,
    };
}
