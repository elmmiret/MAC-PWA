import { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import {
    decodeTimestampCursor,
    encodeTimestampCursor,
    type TimestampCursor,
} from '../utils/pagination.js';

// Cursor de paginació: la marca de temps i l'id de l'última fila de la pàgina
// anterior. `createdAt` no és únic, així que l'id actua com a desempata perquè
// la paginació no repeteixi ni salti files. El codificador és el genèric de la
// utilitat de paginació (compartit amb els pagaments i les remeses).
export type NoticiaCursor = TimestampCursor;

export function encodeNoticiaCursor(noticia: { createdAt: Date; id: string }): string {
    return encodeTimestampCursor(noticia);
}

export function decodeNoticiaCursor(cursor: string): NoticiaCursor | null {
    return decodeTimestampCursor(cursor);
}

export class NoticiaRepository {
    async create(data: Prisma.NoticiaCreateInput): Promise<Prisma.NoticiaGetPayload<Record<string, never>>> {
        return prisma.noticia.create({ data });
    }

    async findById(id: string): Promise<Prisma.NoticiaGetPayload<Record<string, never>> | null> {
        return prisma.noticia.findUnique({ where: { id } });
    }

    // Retorna una pàgina de notícies amb paginació per cursor. L'ordre és del
    // més recent al més antic (createdAt desc, id desc).
    async findPaginated(args: {
        limit: number;
        cursor?: NoticiaCursor | undefined;
        where: Prisma.NoticiaWhereInput;
    }): Promise<{ items: Prisma.NoticiaGetPayload<Record<string, never>>[]; nextCursor: string | null }> {
        const where: Prisma.NoticiaWhereInput = args.cursor
            ? {
                AND: [
                    args.where,
                    {
                        OR: [
                            { createdAt: { lt: args.cursor.createdAt } },
                            { createdAt: args.cursor.createdAt, id: { lt: args.cursor.id } },
                        ],
                    },
                ],
            }
            : args.where;

        const rows = await prisma.noticia.findMany({
            where,
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
            // Es demana una fila extra per saber si hi ha més pàgines sense fer un count extra.
            take: args.limit + 1,
        });

        const hasMore = rows.length > args.limit;
        const items = hasMore ? rows.slice(0, args.limit) : rows;
        const last = items[items.length - 1];

        return {
            items,
            nextCursor: hasMore && last ? encodeNoticiaCursor(last) : null,
        };
    }

    // Compta les notícies que compleixen el filtre (per obtenir el total
    // independentment de la pàgina).
    async count(where: Prisma.NoticiaWhereInput): Promise<number> {
        return prisma.noticia.count({ where });
    }

    // Indica si el cursor correspon a una notícia que encara forma part del
    // conjunt filtrat.
    async cursorExists(where: Prisma.NoticiaWhereInput, cursor: NoticiaCursor): Promise<boolean> {
        const row = await prisma.noticia.findFirst({
            where: { AND: [where, { createdAt: cursor.createdAt, id: cursor.id }] },
            select: { id: true },
        });
        return row !== null;
    }

    async update(id: string, data: Prisma.NoticiaUpdateInput): Promise<Prisma.NoticiaGetPayload<Record<string, never>>> {
        return prisma.noticia.update({ where: { id }, data });
    }

    async delete(id: string): Promise<void> {
        await prisma.noticia.delete({ where: { id } });
    }
}
