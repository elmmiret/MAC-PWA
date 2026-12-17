import { Prisma, TEstat, TMetodePagament, TQuota, TTipusSequencia } from '@prisma/client';
import { prisma } from '../config/prisma.js';

const pagamentInclude = {
    usuari: { select: { id: true } },
    quotaConfig: { select: { id: true } },
} satisfies Prisma.PagamentInclude;

export type PagamentWithRelations = Prisma.PagamentGetPayload<{
    include: typeof pagamentInclude;
}>;

// Dades relacionades que mostra el llistat administratiu de pagaments.
const pagamentListInclude = {
    usuari: {
        select: { id: true, numeroSoci: true, emailPrincipal: true, nom: true, cognom1: true, cognom2: true },
    },
    quotaConfig: {
        select: {
            id: true,
            nom: true,
            tipus: true,
            categoria: { select: { id: true, tipus: true } },
        },
    },
} satisfies Prisma.PagamentInclude;

export type PagamentWithListRelations = Prisma.PagamentGetPayload<{
    include: typeof pagamentListInclude;
}>;

// Cursor de paginació: la marca de temps i l'id de l'última fila de la pàgina anterior.
// createdAt no és únic (dos pagaments poden compartir la mateixa marca de temps), així que
// l'id actua com a desempata perquè la paginació no repeteixi ni salti files.
export interface PagamentCursor {
    createdAt: Date;
    id: string;
}

// Codifica el cursor en base64url perquè sigui opaco i segur d'enviar per la URL.
export function encodePagamentCursor(pagament: { createdAt: Date; id: string }): string {
    return Buffer.from(`${pagament.createdAt.toISOString()}|${pagament.id}`, 'utf8').toString('base64url');
}

// Descodifica el cursor. Retorna null si el valor no té el format expected.
export function decodePagamentCursor(cursor: string): PagamentCursor | null {
    try {
        const decoded = Buffer.from(cursor, 'base64url').toString('utf8');
        const separator = decoded.indexOf('|');
        if (separator <= 0) return null;

        const createdAt = new Date(decoded.slice(0, separator));
        const id = decoded.slice(separator + 1);
        if (Number.isNaN(createdAt.getTime()) || !id) return null;

        return { createdAt, id };
    } catch {
        return null;
    }
}

export type CategoryWithUsersAndConfig = {
    id: string;
    tipus: string;
    // Es porta el firebaseUid per poder descartar els usuaris administradors
    // (l'estat d'admin només viu al claim `admin` de Firebase, no a la base de dades).
    usuaris: { id: string; firebaseUid: string | null; metodePagamentDefecte: TMetodePagament }[];
    // Només les quota configs del tipus demanat que estan actives.
    quotaConfigs: { id: string; nom: string; preuBase: number; tipusSequenciaDefecte: TTipusSequencia }[];
};

export class PagamentRepository {
    async findCategoriesWithUsersAndConfigs(
        categoriaIds: string[],
        tipus: TQuota,
    ): Promise<CategoryWithUsersAndConfig[]> {
        return prisma.categoria.findMany({
            where: { id: { in: categoriaIds } },
            select: {
                id: true,
                tipus: true,
                usuaris: { select: { id: true, firebaseUid: true, metodePagamentDefecte: true } },
                quotaConfigs: {
                    where: { tipus, activa: true },
                    select: { id: true, nom: true, preuBase: true, tipusSequenciaDefecte: true },
                },
            },
        });
    }

    async createMany(data: Prisma.PagamentCreateManyInput[]): Promise<PagamentWithRelations[]> {
        return prisma.pagament.createManyAndReturn({
            data,
            include: pagamentInclude,
        });
    }

    async findByIds(ids: string[]): Promise<{ id: string; estat: TEstat }[]> {
        return prisma.pagament.findMany({
            where: { id: { in: ids } },
            select: { id: true, estat: true },
        });
    }

    // Canvia l'estat de tots els pagaments que compleixen el filtre i que estan PENDENT.
    // La data de pagament només s'assigna quan el pagament passa a PAGAT.
    async updateEstatByWhere(where: Prisma.PagamentWhereInput, estat: TEstat, dataPagament?: Date): Promise<number> {
        const result = await prisma.pagament.updateMany({
            where: { AND: [where, { estat: TEstat.PENDENT }] },
            data: {
                estat,
                ...(dataPagament ? { dataPagament } : {}),
            },
        });
        return result.count;
    }

    // Compta els pagaments del filtre que NO estan en estat PENDENT.
    async countNotPending(where: Prisma.PagamentWhereInput): Promise<number> {
        return prisma.pagament.count({
            where: { AND: [where, { estat: { not: TEstat.PENDENT } }] },
        });
    }

    // Elimina tots els pagaments que compleixen el filtre.
    async deleteByWhere(where: Prisma.PagamentWhereInput): Promise<number> {
        const result = await prisma.pagament.deleteMany({ where });
        return result.count;
    }

    async findByUsuariId(usuariId: string): Promise<PagamentWithRelations[]> {
        return prisma.pagament.findMany({
            where: { usuariId },
            include: pagamentInclude,
            orderBy: { createdAt: 'desc' },
        });
    }

    async findByFirebaseUid(firebaseUid: string): Promise<PagamentWithRelations[]> {
        return prisma.pagament.findMany({
            where: { usuari: { firebaseUid } },
            include: pagamentInclude,
            orderBy: { createdAt: 'desc' },
        });
    }

    // Retorna una pàgina de pagaments usant paginació per cursor.
    // L'ordre és el més recent primer (createdAt desc) i, en cas d'empat, l'id desc.
    // El cursor és compost (createdAt + id) perquè createdAt no és únic.
    async findPaginated(args: {
        limit: number;
        cursor?: PagamentCursor | undefined;
        where: Prisma.PagamentWhereInput;
    }): Promise<{ items: PagamentWithListRelations[]; nextCursor: string | null }> {
        const where: Prisma.PagamentWhereInput = args.cursor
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

        const rows = await prisma.pagament.findMany({
            where,
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
            // Es demana una fila extra per saber si hi ha més pàgines sense fer un count extra.
            take: args.limit + 1,
            include: pagamentListInclude,
        });

        const hasMore = rows.length > args.limit;
        const items = hasMore ? rows.slice(0, args.limit) : rows;
        const last = items[items.length - 1];

        return {
            items,
            nextCursor: hasMore && last ? encodePagamentCursor(last) : null,
        };
    }

    // Compta els pagaments que compleixen el filtre (per obtenir el total independentment de la pàgina).
    async count(where: Prisma.PagamentWhereInput): Promise<number> {
        return prisma.pagament.count({ where });
    }

    // Indica si el cursor correspon a un pagament que encara forma part del conjunt filtrat.
    async cursorExists(where: Prisma.PagamentWhereInput, cursor: PagamentCursor): Promise<boolean> {
        const row = await prisma.pagament.findFirst({
            where: { AND: [where, { createdAt: cursor.createdAt, id: cursor.id }] },
            select: { id: true },
        });
        return row !== null;
    }
}
