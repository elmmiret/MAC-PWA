import { Prisma, TEstat, TEstatRemesa, TMetodePagament, TQuota } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import { decodeTimestampCursor, encodeTimestampCursor, type TimestampCursor } from '../utils/pagination.js';

// Cursor de paginació de les remeses: la marca de temps i l'id de l'última fila.
export type RemesaCursor = TimestampCursor;

// Rebut amb les dades necessàries per al fitxer XML i per a la previsualització.
export const remesaPagamentSelect = {
    id: true,
    preu: true,
    concepte: true,
    idExtremAExtrem: true,
    tipusSequencia: true,
    estat: true,
    metodePagament: true,
    remesaId: true,
    retornatEl: true,
    motiuRetorn: true,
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
            idMandat: true,
            dataSignaturaMandat: true,
        },
    },
    quotaConfig: {
        select: { id: true, tipus: true },
    },
} satisfies Prisma.PagamentSelect;

export type RemesaPagamentRow = Prisma.PagamentGetPayload<{
    select: typeof remesaPagamentSelect;
}>;

// Dades de la remesa sense els rebuts.
export type RemesaResumen = {
    id: string;
    idMissatge: string;
    nom: string;
    dataCobrament: Date;
    estat: TEstatRemesa;
    importTotal: number;
    nombrePagaments: number;
    enviatEl: Date | null;
    conciliatEl: Date | null;
    createdAt: Date;
    updatedAt: Date;
};

export class RemesaRepository {
    /**
     * Rebuts candidats a entrar en una remesa.
     *
     * Sense ids concrets, només es consideren els rebuts pendents i amb mètode
     * SEPA: un rebut pagat, anul·lat, retornat o ja remès no es pot tornar a
     * enviar al banc. Quan el client envia ids concrets, es retornen tal qual
     * (amb el seu estat) perquè la previsualització pugui explicar per què no
     * hi entren.
     */
    async findCandidates(args: {
        pagamentIds?: string[] | undefined;
        periodeFacturacio?: string | undefined;
        tipus?: TQuota | undefined;
    }): Promise<RemesaPagamentRow[]> {
        const ids = args.pagamentIds ?? [];
        const idsExplicitats = ids.length > 0;

        const where: Prisma.PagamentWhereInput = {
            ...(idsExplicitats
                ? { id: { in: ids } }
                : { estat: TEstat.PENDENT, metodePagament: TMetodePagament.SEPA }),
            ...(args.periodeFacturacio ? { periodeFacturacio: args.periodeFacturacio } : {}),
            ...(args.tipus ? { quotaConfig: { tipus: args.tipus } } : {}),
        };

        return prisma.pagament.findMany({
            where,
            select: remesaPagamentSelect,
            orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        });
    }

    // Compta quins dels rebuts indicats pertanyen a la remesa.
    async countPagamentsDeRemesa(pagamentIds: string[], remesaId: string): Promise<number> {
        if (pagamentIds.length === 0) return 0;

        return prisma.pagament.count({
            where: { id: { in: pagamentIds }, remesaId },
        });
    }

    // Crea la remesa i hi mou els rebuts dins d'una transacció: o es crea tota
    // la remesa amb els seus rebuts, o no es crea res.
    async createWithPagaments(args: {
        id: string;
        idMissatge: string;
        nom: string;
        dataCobrament: Date;
        importTotal: number;
        pagamentIds: string[];
    }): Promise<{ id: string }> {
        return prisma.$transaction(async (tx) => {
            const remesa = await tx.remesa.create({
                data: {
                    id: args.id,
                    idMissatge: args.idMissatge,
                    nom: args.nom,
                    dataCobrament: args.dataCobrament,
                    importTotal: args.importTotal,
                    nombrePagaments: args.pagamentIds.length,
                },
                select: { id: true },
            });

            await tx.pagament.updateMany({
                where: { id: { in: args.pagamentIds }, remesaId: null, estat: TEstat.PENDENT },
                data: { estat: TEstat.EN_REMESA, remesaId: remesa.id },
            });

            return remesa;
        });
    }

    // Remesa amb els seus rebuts (per al detall i per reconstruir el XML).
    /**
     * Remesa sense els rebuts.
     *
     * És la consulta que fan servir les operacions que només necessiten la
     * capçalera (estat, dates i totals): carregar els rebuts amb les dades
     * bancàries dels socis seria una càrrega inútil.
     */
    async findByIdResumen(id: string): Promise<RemesaResumen | null> {
        return prisma.remesa.findUnique({ where: { id } });
    }

    /** Remesa amb tots els rebuts i les dades que surten al fitxer XML. */
    async findById(id: string): Promise<(RemesaResumen & { pagaments: RemesaPagamentRow[] }) | null> {
        return prisma.remesa.findUnique({
            where: { id },
            include: {
                pagaments: {
                    select: remesaPagamentSelect,
                    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
                },
            },
        });
    }

    // Actualitza l'estat de la remesa.
    async updateEstat(id: string, data: Prisma.RemesaUpdateInput): Promise<void> {
        await prisma.remesa.update({ where: { id }, data });
    }

    // Retorna els rebuts de la remesa a l'estat PENDENT i en deslliga.
    async alliberarPagaments(remesaId: string): Promise<number> {
        const result = await prisma.pagament.updateMany({
            where: { remesaId, estat: TEstat.EN_REMESA },
            data: { estat: TEstat.PENDENT, remesaId: null },
        });
        return result.count;
    }

    // Conciliació: els rebuts retornats passen a RETORNAT i la resta a PAGAT.
    async conciliarPagaments(args: {
        remesaId: string;
        retornats: { pagamentId: string; motiu?: string | undefined }[];
    }): Promise<{ pagats: number; retornats: number }> {
        const retornatIds = args.retornats.map((retornat) => retornat.pagamentId);
        const data = new Date();

        return prisma.$transaction(async (tx) => {
            for (const retornat of args.retornats) {
                await tx.pagament.updateMany({
                    where: { id: retornat.pagamentId, remesaId: args.remesaId },
                    data: {
                        estat: TEstat.RETORNAT,
                        retornatEl: data,
                        dataPagament: null,
                        motiuRetorn: retornat.motiu?.trim() || null,
                    },
                });
            }

            const pagats = await tx.pagament.updateMany({
                where: {
                    remesaId: args.remesaId,
                    estat: TEstat.EN_REMESA,
                    ...(retornatIds.length > 0 ? { id: { notIn: retornatIds } } : {}),
                },
                data: { estat: TEstat.PAGAT, dataPagament: data },
            });

            const retornats = await tx.pagament.count({
                where: { remesaId: args.remesaId, estat: TEstat.RETORNAT },
            });

            return { pagats: pagats.count, retornats };
        });
    }

    // Retorna una pàgina de remeses usant paginació per cursor.
    // L'ordre és el més recent primer (createdAt desc) i, en cas d'empat, l'id desc.
    async findPaginated(args: {
        limit: number;
        cursor?: RemesaCursor | undefined;
        where: Prisma.RemesaWhereInput;
    }): Promise<{ items: RemesaRow[]; nextCursor: string | null }> {
        const where: Prisma.RemesaWhereInput = args.cursor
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

        const rows = await prisma.remesa.findMany({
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
            nextCursor: hasMore && last ? encodeTimestampCursor(last) : null,
        };
    }

    // Compta les remeses que compleixen el filtre.
    async count(where: Prisma.RemesaWhereInput): Promise<number> {
        return prisma.remesa.count({ where });
    }

    /**
     * Id, nom i identificador de missatge de totes les remeses.
     *
     * Serveix per filtrar pel nom sense accents: la comparació es fa al
     * servidor perquè el text s'ha de normalitzar abans, i la base de dades no
     * ho pot fer. La taula de remeses és molt petita, així que es pot carregar
     * sencera.
     */
    async findAllPerfil(): Promise<{ id: string; nom: string; idMissatge: string }[]> {
        return prisma.remesa.findMany({
            select: { id: true, nom: true, idMissatge: true },
        });
    }

    // Indica si el cursor correspon a una remesa que encara forma part del conjunt filtrat.
    async cursorExists(where: Prisma.RemesaWhereInput, cursor: RemesaCursor): Promise<boolean> {
        const row = await prisma.remesa.findFirst({
            where: { AND: [where, { createdAt: cursor.createdAt, id: cursor.id }] },
            select: { id: true },
        });
        return row !== null;
    }
}

// Remesa del llistat paginat.
export type RemesaRow = Prisma.RemesaGetPayload<Record<string, never>>;

// Descodifica el cursor de les remeses.
export function decodeRemesaCursor(cursor: string): RemesaCursor | null {
    return decodeTimestampCursor(cursor);
}
