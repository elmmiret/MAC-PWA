import { Prisma, TQuota } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import { InvalidCursorError } from '../utils/errors.js';

const quotaConfigInclude = {
    categoria: { select: { id: true, tipus: true } },
    // Nombre de pagaments de la quota: una quota amb pagaments no es pot
    // esborrar, i el client ha de poder-ho avisar abans de confirmar.
    _count: { select: { pagaments: true } },
} satisfies Prisma.QuotaConfigInclude;

// Tipus que inclou la categoria i les seves relacions, per a ser utilitzat en les consultes de QuotaConfig.
export type QuotaConfigWithCategory = Prisma.QuotaConfigGetPayload<{
    include: typeof quotaConfigInclude;
}>;

// Classe d'error personalitzada per a indicar que algunes QuotaConfig tenen pagaments relacionats.
export class QuotaConfigsWithPaymentsError extends Error {
    constructor(public readonly quotaConfigIds: string[]) {
        super('Algunes QuotaConfig tenen pagaments relacionats.');
        this.name = 'QuotaConfigsWithPaymentsError';
    }
}

export class QuotaConfigRepository {
    async create(data: Prisma.QuotaConfigCreateInput): Promise<QuotaConfigWithCategory> {
        return prisma.quotaConfig.create({ data, include: quotaConfigInclude });
    }

    async findById(id: string): Promise<QuotaConfigWithCategory | null> {
        return prisma.quotaConfig.findUnique({ where: { id }, include: quotaConfigInclude });
    }

    async findAll(): Promise<QuotaConfigWithCategory[]> {
        return prisma.quotaConfig.findMany({ orderBy: [{ tipus: 'asc' }, { nom: 'asc' }], include: quotaConfigInclude });
    }

    // Retorna una pàgina de QuotaConfig usant paginació per cursor.
    // El cursor és el nom (únic i no nullable) de l'última QuotaConfig de la pàgina anterior.
    async findPaginated(args: {
        limit: number;
        cursor?: string | undefined;
        where: Prisma.QuotaConfigWhereInput;
    }): Promise<{ items: QuotaConfigWithCategory[]; nextCursor: string | null }> {
        let rows: QuotaConfigWithCategory[];

        try {
            rows = await prisma.quotaConfig.findMany({
                where: args.where,
                orderBy: [{ tipus: 'asc' }, { nom: 'asc' }],
                // Es demana una fila extra per saber si hi ha més pàgines sense fer un count extra.
                take: args.limit + 1,
                ...(args.cursor ? { cursor: { nom: args.cursor }, skip: 1 } : {}),
                include: quotaConfigInclude,
            });
        } catch (error: unknown) {
            // P2025: el cursor no correspon a cap QuotaConfig existent.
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

    // Compta les QuotaConfig que compleixen el filtre (per obtenir el total independentment de la pàgina).
    async count(where: Prisma.QuotaConfigWhereInput): Promise<number> {
        return prisma.quotaConfig.count({ where });
    }

    // Indica si el cursor correspon a una QuotaConfig que encara forma part del conjunt filtrat.
    async cursorExists(where: Prisma.QuotaConfigWhereInput, nom: string): Promise<boolean> {
        const row = await prisma.quotaConfig.findFirst({
            where: { AND: [{ nom }, where] },
            select: { id: true },
        });
        return row !== null;
    }

    async findByName(nom: string): Promise<QuotaConfigWithCategory | null> {
        return prisma.quotaConfig.findUnique({ where: { nom }, include: quotaConfigInclude });
    }

    async findByType(tipus: TQuota): Promise<QuotaConfigWithCategory[]> {
        return prisma.quotaConfig.findMany({
            where: { tipus },
            orderBy: { nom: 'asc' },
            include: quotaConfigInclude,
        });
    }

    async categoryExists(categoriaId: string): Promise<boolean> {
        const category = await prisma.categoria.findUnique({
            where: { id: categoriaId },
            select: { id: true },
        });
        return Boolean(category);
    }

    async update(id: string, data: Prisma.QuotaConfigUpdateInput): Promise<QuotaConfigWithCategory> {
        return prisma.quotaConfig.update({ where: { id }, data, include: quotaConfigInclude });
    }

    async deleteMany(ids: string[]): Promise<void> {
        await prisma.$transaction(async (transaction) => {
            const configs = await transaction.quotaConfig.findMany({
                where: { id: { in: ids } },
                select: {
                    id: true,
                    _count: { select: { pagaments: true } },
                },
            });

            const withPayments = configs
                .filter((config) => config._count.pagaments > 0)
                .map((config) => config.id);
            if (withPayments.length > 0) {
                throw new QuotaConfigsWithPaymentsError(withPayments);
            }

            await transaction.quotaConfig.deleteMany({ where: { id: { in: ids } } });
        });
    }

    // Activa una QuotaConfig i desactiva les altres del mateix tipus i categoria.
    // Retorna la QuotaConfig activada i les que s'han desactivat, perquè el client
    // pugui actualizar la llista sense tornar-la a demanar.
    async activate(id: string): Promise<{ activated: QuotaConfigWithCategory; deactivated: QuotaConfigWithCategory[] }> {
        return prisma.$transaction(async (transaction) => {
            const target = await transaction.quotaConfig.findUnique({ where: { id } });
            if (!target) throw new Error('QuotaConfig no trobada.');

            // Es recullen les ids de les quotes que s'han de desactivar.
            const sisters = await transaction.quotaConfig.findMany({
                where: {
                    categoriaId: target.categoriaId,
                    tipus: target.tipus,
                    id: { not: target.id },
                    activa: true,
                },
                select: { id: true },
            });

            await transaction.quotaConfig.updateMany({
                where: {
                    categoriaId: target.categoriaId,
                    tipus: target.tipus,
                    id: { not: target.id },
                    activa: true,
                },
                data: { activa: false },
            });

            // Es tornen a llegir perquè retornin l'estat ja actualitzat (activa = false).
            const deactivated = await transaction.quotaConfig.findMany({
                where: { id: { in: sisters.map((sister) => sister.id) } },
                include: quotaConfigInclude,
            });

            const activated = await transaction.quotaConfig.update({
                where: { id: target.id },
                data: { activa: true },
                include: quotaConfigInclude,
            });

            return { activated, deactivated };
        });
    }

    async deactivate(id: string): Promise<QuotaConfigWithCategory> {
        return prisma.quotaConfig.update({
            where: { id },
            data: { activa: false },
            include: quotaConfigInclude,
        });
    }

    async addTemporades(id: string, temporadesAplicada: string[]): Promise<QuotaConfigWithCategory> {
        return prisma.$transaction(async (transaction) => {
            const target = await transaction.quotaConfig.findUnique({ where: { id } });
            if (!target) throw new Error('QuotaConfig no trobada.');

            return transaction.quotaConfig.update({
                where: { id },
                data: {
                    temporadesAplicada: {
                        set: [...target.temporadesAplicada, ...temporadesAplicada],
                    },
                },
                include: quotaConfigInclude,
            });
        });
    }

    async removeTemporades(id: string, temporadesAplicada: string[]): Promise<QuotaConfigWithCategory> {
        return prisma.$transaction(async (transaction) => {
            const target = await transaction.quotaConfig.findUnique({ where: { id } });
            if (!target) throw new Error('QuotaConfig no trobada.');

            return transaction.quotaConfig.update({
                where: { id },
                data: {
                    temporadesAplicada: {
                        set: target.temporadesAplicada.filter((season) => !temporadesAplicada.includes(season)),
                    },
                },
                include: quotaConfigInclude,
            });
        });
    }
}
