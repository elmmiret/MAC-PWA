import { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import { InvalidCursorError } from '../utils/errors.js';

const atletaRankingInclude = {
    usuari: { select: { id: true } },
    // El tipus de la prova del ranking és el que determina el format de la marca.
    ranking: { select: { id: true, tipus: true } },
} satisfies Prisma.AtletaRankingInclude;

export type AtletaRankingWithRelations = Prisma.AtletaRankingGetPayload<{
    include: typeof atletaRankingInclude;
}>;

// El llistat paginat necessita les dades de l'atleta (nom, cognoms i número
// de soci) perquè el client les mostri a la llista.
const atletaRankingListInclude = {
    usuari: { select: { id: true, numeroSoci: true, nom: true, cognom1: true, cognom2: true } },
    ranking: { select: { id: true, tipus: true } },
} satisfies Prisma.AtletaRankingInclude;

export type AtletaRankingWithListRelations = Prisma.AtletaRankingGetPayload<{
    include: typeof atletaRankingListInclude;
}>;

/**
 * Cursor de paginació compost: la marca i l'id de l'última fila de la pàgina
 * anterior. La marca no és única (dos atletes poden tenir la mateixa marca),
 * de manera que l'id actua com a desempata.
 */
export interface AtletaRankingCursor {
    marca: number;
    id: string;
}

// Codifica el cursor en base64url perquè sigui opaqu i segur d'enviar per la URL.
export function encodeAtletaCursor(atleta: { marca: number; id: string }): string {
    return Buffer.from(`${atleta.marca}|${atleta.id}`, 'utf8').toString('base64url');
}

// Descodifica el cursor. Retorna null si el valor no té el format esperat.
export function decodeAtletaCursor(cursor: string): AtletaRankingCursor | null {
    try {
        const decoded = Buffer.from(cursor, 'base64url').toString('utf8');
        const separator = decoded.indexOf('|');
        if (separator <= 0) return null;

        const marca = Number(decoded.slice(0, separator));
        const id = decoded.slice(separator + 1);
        if (!Number.isInteger(marca) || !id) return null;

        return { marca, id };
    } catch {
        return null;
    }
}

export class AtletaRankingRepository {
    async create(data: Prisma.AtletaRankingCreateInput): Promise<AtletaRankingWithRelations> {
        return prisma.atletaRanking.create({ data, include: atletaRankingInclude });
    }

    async findById(id: string): Promise<AtletaRankingWithRelations | null> {
        return prisma.atletaRanking.findUnique({ where: { id }, include: atletaRankingInclude });
    }

    async findByRankingId(
        rankingId: string,
        direccio: 'asc' | 'desc' = 'asc',
    ): Promise<AtletaRankingWithRelations[]> {
        return prisma.atletaRanking.findMany({
            where: { rankingId },
            orderBy: { marca: direccio },
            include: atletaRankingInclude,
        });
    }

    async existsByUsuariAndRanking(usuariId: string, rankingId: string): Promise<boolean> {
        const count = await prisma.atletaRanking.count({
            where: { usuariId, rankingId },
        });
        return count > 0;
    }

    // Retorna una pàgina d'atletes amb paginació per cursor. L'ordre depèn del
    // tipus de la prova del ranking: a les curses el millor temps és el més
    // petit i a la resta el millor resultat és el més gran.
    async findPaginated(args: {
        limit: number;
        cursor?: AtletaRankingCursor | undefined;
        where: Prisma.AtletaRankingWhereInput;
        direccio: 'asc' | 'desc';
    }): Promise<{ items: AtletaRankingWithListRelations[]; nextCursor: string | null }> {
        const comparator = args.direccio === 'asc' ? 'gt' : 'lt';

        const where: Prisma.AtletaRankingWhereInput = args.cursor
            ? {
                AND: [
                    args.where,
                    {
                        OR: [
                            { marca: { [comparator]: args.cursor.marca } },
                            { marca: args.cursor.marca, id: { [comparator]: args.cursor.id } },
                        ],
                    },
                ],
            }
            : args.where;

        const rows = await prisma.atletaRanking.findMany({
            where,
            orderBy: [{ marca: args.direccio }, { id: args.direccio }],
            // Es demana una fila extra per saber si hi ha més pàgines sense fer un count extra.
            take: args.limit + 1,
            include: atletaRankingListInclude,
        });

        const hasMore = rows.length > args.limit;
        const items = hasMore ? rows.slice(0, args.limit) : rows;
        const last = items[items.length - 1];

        return {
            items,
            nextCursor: hasMore && last ? encodeAtletaCursor(last) : null,
        };
    }

    // Compta els atletes que compleixen el filtre (per obtenir el total
    // independentment de la pàgina).
    async count(where: Prisma.AtletaRankingWhereInput): Promise<number> {
        return prisma.atletaRanking.count({ where });
    }

    // Indica si el cursor correspon a un atleta que encara forma part del
    // conjunt filtrat.
    async cursorExists(where: Prisma.AtletaRankingWhereInput, cursor: AtletaRankingCursor): Promise<boolean> {
        const row = await prisma.atletaRanking.findFirst({
            where: { AND: [where, { marca: cursor.marca, id: cursor.id }] },
            select: { id: true },
        });
        return row !== null;
    }

    async update(id: string, data: Prisma.AtletaRankingUpdateInput): Promise<AtletaRankingWithRelations> {
        return prisma.atletaRanking.update({ where: { id }, data, include: atletaRankingInclude });
    }

    async delete(id: string): Promise<void> {
        await prisma.atletaRanking.delete({ where: { id } });
    }
}
