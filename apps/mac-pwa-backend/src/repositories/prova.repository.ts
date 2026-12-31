import { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import { InvalidCursorError } from '../utils/errors.js';

export type ProvaWithRankings = Prisma.ProvaGetPayload<{
    include: { rankings: { select: { id: true } } };
}>;

// El llistat paginat necessita el recompte de rankings, però no la llista.
const provaListInclude = {
    _count: { select: { rankings: true } },
} satisfies Prisma.ProvaInclude;

export type ProvaWithListRelations = Prisma.ProvaGetPayload<{
    include: typeof provaListInclude;
}>;

export class ProvaRepository {
    async create(data: Prisma.ProvaCreateInput): Promise<ProvaWithRankings> {
        return prisma.prova.create({
            data,
            include: { rankings: { select: { id: true } } },
        });
    }

    async findAll(): Promise<ProvaWithRankings[]> {
        return prisma.prova.findMany({
            orderBy: { nom: 'asc' },
            include: { rankings: { select: { id: true } } },
        });
    }

    async findById(id: string): Promise<ProvaWithRankings | null> {
        return prisma.prova.findUnique({
            where: { id },
            include: { rankings: { select: { id: true } } },
        });
    }

    // Retorna una pàgina de proves amb paginació per cursor. L'ordre és pel nom
    // (que és únic), de manera que el cursor és el mateix nom.
    async findPaginated(args: {
        limit: number;
        cursor?: string | undefined;
        where: Prisma.ProvaWhereInput;
    }): Promise<{ items: ProvaWithListRelations[]; nextCursor: string | null }> {
        let rows: ProvaWithListRelations[];

        try {
            rows = await prisma.prova.findMany({
                where: args.where,
                orderBy: { nom: 'asc' },
                // Es demana una fila extra per saber si hi ha més pàgines sense fer un count extra.
                take: args.limit + 1,
                ...(args.cursor ? { cursor: { nom: args.cursor }, skip: 1 } : {}),
                include: provaListInclude,
            });
        } catch (error: unknown) {
            // P2025: el cursor no correspon a cap Prova existent.
            if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2025') {
                throw new InvalidCursorError();
            }
            throw error;
        }

        const hasMore = rows.length > args.limit;
        const items = hasMore ? rows.slice(0, args.limit) : rows;

        return {
            items,
            nextCursor: hasMore ? items[items.length - 1]?.nom ?? null : null,
        };
    }

    // Compta les proves que compleixen el filtre (per obtenir el total
    // independentment de la pàgina).
    async count(where: Prisma.ProvaWhereInput): Promise<number> {
        return prisma.prova.count({ where });
    }

    // Indica si el cursor correspon a una prova que encara forma part del
    // conjunt filtrat.
    async cursorExists(where: Prisma.ProvaWhereInput, nom: string): Promise<boolean> {
        const row = await prisma.prova.findFirst({
            where: { AND: [where, { nom }] },
            select: { id: true },
        });
        return row !== null;
    }

    async deleteMany(ids: string[]): Promise<void> {
        await prisma.prova.deleteMany({ where: { id: { in: ids } } });
    }
}
