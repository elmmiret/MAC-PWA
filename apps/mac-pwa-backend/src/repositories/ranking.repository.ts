import { Prisma, TSexe } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import { InvalidCursorError } from '../utils/errors.js';

const rankingInclude = {
    prova: { select: { id: true, nom: true, tipus: true } },
    categoria: { select: { id: true, tipus: true } },
    atletaRankings: { select: { id: true } },
} satisfies Prisma.RankingInclude;

export type RankingWithRelations = Prisma.RankingGetPayload<{
    include: typeof rankingInclude;
}>;

// El llistat paginat necessita el recompte d'atletes, però no la llista.
const rankingListInclude = {
    prova: { select: { id: true, nom: true, tipus: true } },
    categoria: { select: { id: true, tipus: true } },
    _count: { select: { atletaRankings: true } },
} satisfies Prisma.RankingInclude;

export type RankingWithListRelations = Prisma.RankingGetPayload<{
    include: typeof rankingListInclude;
}>;

export class RankingRepository {
    async create(data: Prisma.RankingCreateInput): Promise<RankingWithRelations> {
        return prisma.ranking.create({ data, include: rankingInclude });
    }

    async findById(id: string): Promise<RankingWithRelations | null> {
        return prisma.ranking.findUnique({ where: { id }, include: rankingInclude });
    }

    async findAll(): Promise<RankingWithRelations[]> {
        return prisma.ranking.findMany({ orderBy: { nom: 'asc' }, include: rankingInclude });
    }

    async findByCategoriaProvaSexe(
        categoriaId: string,
        provaId: string,
        sexe: TSexe,
    ): Promise<RankingWithRelations[]> {
        return prisma.ranking.findMany({
            where: { categoriaId, provaId, sexe },
            include: rankingInclude,
        });
    }

    async countByCategoria(categoriaId: string): Promise<number> {
        return prisma.ranking.count({ where: { categoriaId } });
    }

    // Retorna una pàgina de rankings amb paginació per cursor. L'ordre és pel
    // nom (que és únic), de manera que el cursor és el mateix nom.
    async findPaginated(args: {
        limit: number;
        cursor?: string | undefined;
        where: Prisma.RankingWhereInput;
    }): Promise<{ items: RankingWithListRelations[]; nextCursor: string | null }> {
        let rows: RankingWithListRelations[];

        try {
            rows = await prisma.ranking.findMany({
                where: args.where,
                orderBy: { nom: 'asc' },
                // Es demana una fila extra per saber si hi ha més pàgines sense fer un count extra.
                take: args.limit + 1,
                ...(args.cursor ? { cursor: { nom: args.cursor }, skip: 1 } : {}),
                include: rankingListInclude,
            });
        } catch (error: unknown) {
            // P2025: el cursor no correspon a cap Ranking existent.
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

    // Compta els rankings que compleixen el filtre (per obtenir el total
    // independentment de la pàgina).
    async count(where: Prisma.RankingWhereInput): Promise<number> {
        return prisma.ranking.count({ where });
    }

    // Indica si el cursor correspon a un ranking que encara forma part del
    // conjunt filtrat.
    async cursorExists(where: Prisma.RankingWhereInput, nom: string): Promise<boolean> {
        const row = await prisma.ranking.findFirst({
            where: { AND: [where, { nom }] },
            select: { id: true },
        });
        return row !== null;
    }

    async update(id: string, data: Prisma.RankingUpdateInput): Promise<RankingWithRelations> {
        return prisma.ranking.update({ where: { id }, data, include: rankingInclude });
    }

    async delete(id: string): Promise<void> {
        await prisma.$transaction(async (transaction) => {
            const ranking = await transaction.ranking.findUnique({ where: { id } });
            if (!ranking) throw new Error('Ranking no trobat.');

            await transaction.atletaRanking.deleteMany({ where: { rankingId: id } });
            await transaction.ranking.delete({ where: { id } });
        });
    }
}
