import { Prisma, TEstat, TMetodePagament, TQuota, TTipusSequencia } from '@prisma/client';
import type { PagamentReintentDTO } from 'shared';
import { prisma } from '../config/prisma.js';
import {
    decodeTimestampCursor,
    encodeTimestampCursor,
    type TimestampCursor,
} from '../utils/pagination.js';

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
    // La remesa SEPA on ha entrat el rebut (només per veure'n el nom).
    remesa: { select: { id: true, nom: true } },
} satisfies Prisma.PagamentInclude;

export type PagamentWithListRelations = Prisma.PagamentGetPayload<{
    include: typeof pagamentListInclude;
}>;

// Dades relacionades del detall d'un rebut: les del llistat amb les dades
// bancàries de l'usuari i les de la remesa (MsgId i estat), que serven per
// decidir com s'ha de cobrar el rebut.
const pagamentDetallInclude = {
    usuari: {
        select: {
            id: true,
            numeroSoci: true,
            emailPrincipal: true,
            nom: true,
            cognom1: true,
            cognom2: true,
            iban: true,
            nomTitularCompte: true,
            dniTitularCompte: true,
            metodePagamentDefecte: true,
        },
    },
    quotaConfig: {
        select: {
            id: true,
            nom: true,
            tipus: true,
            preuBase: true,
            categoria: { select: { id: true, tipus: true } },
        },
    },
    remesa: { select: { id: true, nom: true, idMissatge: true, estat: true } },
} satisfies Prisma.PagamentInclude;

export type PagamentWithDetallRelations = Prisma.PagamentGetPayload<{
    include: typeof pagamentDetallInclude;
}>;

// Cursor de paginació: la marca de temps i l'id de l'última fila de la pàgina anterior.
// createdAt no és únic (dos pagaments poden compartir la mateixa marca de temps), així que
// l'id actua com a desempata perquè la paginació no repeteixi ni salti files.
// El codificador és el genèric de la utilitat de paginació, compartit amb les remeses.
export type PagamentCursor = TimestampCursor;

// Codifica el cursor en base64url perquè sigui opaco i segur d'enviar per la URL.
export function encodePagamentCursor(pagament: { createdAt: Date; id: string }): string {
    return encodeTimestampCursor(pagament);
}

// Descodifica el cursor. Retorna null si el valor no té el format expected.
export function decodePagamentCursor(cursor: string): PagamentCursor | null {
    return decodeTimestampCursor(cursor);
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

    // Crea un pagament (amb l'id i l'EndToEndId ja calculats) i el retorna amb les
    // dades del llistat administratiu.
    async create(data: Prisma.PagamentUncheckedCreateInput): Promise<PagamentWithListRelations> {
        return prisma.pagament.create({
            data,
            include: pagamentListInclude,
        });
    }

    // Actualitza un pagament i el retorna amb les dades del llistat administratiu.
    async update(id: string, data: Prisma.PagamentUpdateInput): Promise<PagamentWithListRelations> {
        return prisma.pagament.update({
            where: { id },
            data,
            include: pagamentListInclude,
        });
    }

    async findByIds(ids: string[]): Promise<{ id: string; estat: TEstat }[]> {
        return prisma.pagament.findMany({
            where: { id: { in: ids } },
            select: { id: true, estat: true },
        });
    }

    // Retorna un pagament amb les dades del llistat administratiu.
    async findByIdWithRelations(id: string): Promise<PagamentWithListRelations | null> {
        return prisma.pagament.findUnique({
            where: { id },
            include: pagamentListInclude,
        });
    }

    // Retorna un rebut amb totes les dades del seu detall.
    async findByIdWithDetall(id: string): Promise<PagamentWithDetallRelations | null> {
        return prisma.pagament.findUnique({
            where: { id },
            include: pagamentDetallInclude,
        });
    }

    // Retorna els reintents d'un rebut (els pagaments que el tenen com a original).
    async findReintents(pagamentId: string): Promise<PagamentReintentDTO[]> {
        const reintents = await prisma.pagament.findMany({
            where: { pagamentReintentatId: pagamentId },
            select: {
                id: true,
                estat: true,
                preu: true,
                dataLimit: true,
                dataPagament: true,
                idExtremAExtrem: true,
                numeroIntent: true,
                createdAt: true,
            },
            orderBy: { numeroIntent: 'asc' },
        });

        return reintents.map((reintent) => ({
            id: reintent.id,
            estat: reintent.estat,
            preu: reintent.preu,
            numeroIntent: reintent.numeroIntent,
            dataLimit: reintent.dataLimit.toISOString(),
            dataPagament: reintent.dataPagament?.toISOString() ?? null,
            idExtremAExtrem: reintent.idExtremAExtrem,
            createdAt: reintent.createdAt.toISOString(),
        }));
    }

    // Retorna els usuaris que ja tenen un pagament del mateix període per a la
    // quota indicada. Els pagaments anul·lats no compten: un rebut cancel·lat es
    // pot tornar a generar.
    async findUsuarisAmbPagamentDelPeriode(
        usuariIds: string[],
        quotaConfigId: string,
        periodeFacturacio: string,
    ): Promise<string[]> {
        const pagaments = await prisma.pagament.findMany({
            where: {
                usuariId: { in: usuariIds },
                quotaConfigId,
                periodeFacturacio,
                estat: { not: TEstat.ANULLAT },
            },
            select: { usuariId: true },
            distinct: ['usuariId'],
        });

        return pagaments.map((pagament) => pagament.usuariId);
    }

    // Número d'intent més alt que té un rebut d'aquest usuari, quota i període.
    // El reintent següent és aquest + 1.
    async findMaxNumeroIntent(
        usuariId: string,
        quotaConfigId: string,
        periodeFacturacio: string,
    ): Promise<number> {
        const pagament = await prisma.pagament.findFirst({
            where: { usuariId, quotaConfigId, periodeFacturacio },
            orderBy: { numeroIntent: 'desc' },
            select: { numeroIntent: true },
        });

        return pagament?.numeroIntent ?? 0;
    }

    // Número d'intent més alt per cada usuari (amb la seva quota i període).
    // Els rebuts anul·lats no bloquegen el cobrament, però el seu intent sí que
    // compta: el rebut nou ha de dur un intent nou, perquè l'índex únic
    // (usuariId, quotaConfigId, periodeFacturacio, numeroIntent) ho exigeix.
    async findMaxNumeroIntentPerUsuari(
        usuariIds: string[],
        quotaConfigId: string,
        periodeFacturacio: string,
    ): Promise<Map<string, number>> {
        if (usuariIds.length === 0) return new Map();

        const files = await prisma.pagament.groupBy({
            by: ['usuariId'],
            where: { usuariId: { in: usuariIds }, quotaConfigId, periodeFacturacio },
            _max: { numeroIntent: true },
        });

        return new Map(files.map((fila) => [fila.usuariId, fila._max.numeroIntent ?? 0]));
    }

    // Reintent que encara està viu (pendent, en remesa o pagat) del rebut original.
    async findReintentActiu(pagamentId: string): Promise<{ id: string } | null> {
        return prisma.pagament.findFirst({
            where: {
                pagamentReintentatId: pagamentId,
                estat: { in: [TEstat.PENDENT, TEstat.EN_REMESA, TEstat.PAGAT] },
            },
            select: { id: true },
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
        // Els pagaments que ja formen part d'una remesa no s'eliminen:
        // esborrar-los trencaria el llibre comptable de la remesa.
        const result = await prisma.pagament.deleteMany({
            where: { AND: [where, { remesaId: null }] },
        });
        return result.count;
    }

    // Compta els pagaments del filtre que ja formen part d'una remesa (i que,
    // per tant, no s'esborren).
    async countAmbRemesa(where: Prisma.PagamentWhereInput): Promise<number> {
        return prisma.pagament.count({
            where: { AND: [where, { remesaId: { not: null } }] },
        });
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
