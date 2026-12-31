import { Prisma, type Usuari } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import { InvalidCursorError } from '../utils/errors.js';
import { CATEGORIES_OFICIALS } from './categoria.repository.js';

const userInclude = {
    // Es porta l'estat dels pagaments per poder comptar els pendents (veure
    // UsuariResponseDTO.pagamentsPendents) sense fer una consulta per usuari.
    pagaments: { select: { id: true, estat: true } },
    // El tipus de la categoria (SUB_20…) i el nom del familiar: l'administrador
    // necessita la informació llegible, no els identificadors.
    categoria: { select: { tipus: true } },
    usuariFamiliar: { select: { nom: true, cognom1: true, cognom2: true, numeroSoci: true } },
} satisfies Prisma.UsuariInclude;

export type UsuariWithPayments = Prisma.UsuariGetPayload<{
    include: typeof userInclude;
}>;

export class UsuariRepository {
    async findAll(): Promise<UsuariWithPayments[]> {
        return await prisma.usuari.findMany({
            orderBy: { emailPrincipal: 'asc' },
            include: userInclude,
        });
    }

    // Retorna una pàgina d'usuaris usant paginació per cursor.
    // El cursor és el número de soci (únic) del darrer usuari de la pàgina anterior,
    // de manera que l'ordre és determinista i no hi ha empats entre files.
    // Els usuaris sense número de soci (els registrat abans que existís) es
    // col·lquen al final (PostgreSQL posa els NULL al final en orderBy ASC) i
    // tanquen la paginació.
    async findPaginated(args: {
        limit: number;
        cursor?: string | undefined;
        where: Prisma.UsuariWhereInput;
    }): Promise<{ items: UsuariWithPayments[]; nextCursor: string | null }> {
        let rows: UsuariWithPayments[];

        try {
            rows = await prisma.usuari.findMany({
                where: args.where,
                orderBy: [{ numeroSoci: 'asc' }, { id: 'asc' }],
                // Es demana una fila extra per saber si hi ha més pàgines sense fer un count extra.
                take: args.limit + 1,
                ...(args.cursor
                    ? { cursor: { numeroSoci: args.cursor }, skip: 1 }
                    : {}),
                include: userInclude,
            });
        } catch (error: unknown) {
            // P2025: el cursor no correspon a cap usuari existent (p. ex. s'ha esborrat).
            if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2025') {
                throw new InvalidCursorError();
            }
            throw error;
        }

        const hasMore = rows.length > args.limit;
        const items = hasMore ? rows.slice(0, args.limit) : rows;

        return {
            items,
            nextCursor: hasMore ? items[items.length - 1]?.numeroSoci ?? null : null,
        };
    }

    // Compta els usuaris que compleixen el filtre (per obtenir el total independentment de la pàgina).
    async count(where: Prisma.UsuariWhereInput): Promise<number> {
        return await prisma.usuari.count({ where });
    }

    // Indica si el cursor correspon a un usuari que encara forma part delconjunt filtrat.
    // Si l'usuari s'ha eliminat o ha canviat el número de soci, el cursor ja no és vàlid.
    async cursorExists(where: Prisma.UsuariWhereInput, numeroSoci: string): Promise<boolean> {
        const row = await prisma.usuari.findFirst({
            where: { AND: [{ numeroSoci }, where] },
            select: { id: true },
        });
        return row !== null;
    }

    async findByFirebaseUid(firebaseUid: string): Promise<UsuariWithPayments | null> {
        return await prisma.usuari.findUnique({
            where: { firebaseUid },
            include: userInclude,
        });
    }

    async findByEmail(emailPrincipal: string): Promise<UsuariWithPayments | null> {
        return await prisma.usuari.findUnique({
            where: { emailPrincipal },
            include: userInclude,
        });
    }

    // Busca l'usuari pel seu número de soci (identificador únic del club).
    async findByNumeroSoci(numeroSoci: string): Promise<UsuariWithPayments | null> {
        return await prisma.usuari.findUnique({
            where: { numeroSoci },
            include: userInclude,
        });
    }

    async findById(id: string): Promise<UsuariWithPayments | null> {
        return await prisma.usuari.findUnique({
            where: { id },
            include: userInclude,
        });
    }

    async deleteById(id: string): Promise<Usuari> {
        return await prisma.usuari.delete({
            where: { id }
        });
    }

    // Crear usuaris
    async create(data: Prisma.UsuariCreateInput): Promise<UsuariWithPayments> {
        return await prisma.usuari.create({
            data,
            include: userInclude,
        });
    }

    // Crea l'usuari i, si escau, li assigna la categoria oficial calculada a
    // partir de l'any de naixement. Les dues operacions es fan en una sola
    // transacció: si l'assignació falla, l'usuari tampoc es crea.
    async createWithCategory(
        data: Prisma.UsuariCreateInput,
        categoriaId: string | null,
    ): Promise<UsuariWithPayments> {
        return await prisma.$transaction(async (transaction) => {
            const usuari = await transaction.usuari.create({
                data,
                include: userInclude,
            });

            if (!categoriaId) return usuari;

            return await transaction.usuari.update({
                where: { id: usuari.id },
                data: { categoria: { connect: { id: categoriaId } } },
                include: userInclude,
            });
        });
    }

    async updateFirebaseUid(id: string, firebaseUid: string): Promise<UsuariWithPayments> {
        return await prisma.usuari.update({
            where: { id },
            data: { firebaseUid }
            , include: userInclude,
        });
    }

    async setEntrenador(id: string, entrenador: boolean): Promise<UsuariWithPayments> {
        return await prisma.usuari.update({
            where: { id },
            data: { entrenador },
            include: userInclude,
        });
    }

    async setFamiliar(familiarId: string, usuariIds: string[]): Promise<void> {
        await prisma.$transaction(async (transaction) => {
            const familiar = await transaction.usuari.findUnique({
                where: { id: familiarId },
                select: { id: true, usuariFamiliarId: true },
            });

            if (!familiar) throw new Error('L\'usuari familiar no existeix.');
            if (usuariIds.includes(familiarId)) {
                throw new Error('Un usuari no pot ser el seu propi familiar.');
            }
            if (familiar.usuariFamiliarId && usuariIds.includes(familiar.usuariFamiliarId)) {
                throw new Error('No es pot crear una relació familiar circular.');
            }

            const users = await transaction.usuari.findMany({
                where: { id: { in: usuariIds } },
                select: { id: true },
            });

            if (users.length !== usuariIds.length) {
                throw new Error('Un o més usuaris no existeixen.');
            }

            await transaction.usuari.updateMany({
                where: { id: { in: usuariIds } },
                data: { usuariFamiliarId: familiarId },
            });
        });
    }

    // Actualitzar perfil d'un Usuari
    // AFEGIR 
    async updateById(userId: string, data: Prisma.UsuariUpdateInput): Promise<UsuariWithPayments> {
        return await prisma.usuari.update({
            where: { id: userId },
            data,
            include: userInclude,
        });
    }

    // Retorna els usuaris que es poden reassignar per edat: els que no tenen categoria
    // i els que en tenen una d'oficial. Els usuaris d'una categoria no oficial
    // (G_A_S, INDIVIDUAL, NO_ATLETA) s'assignen a mà i no s'han de tocar.
    async findUsersForCategoriaAssignment(): Promise<{ id: string; dataNaixement: Date; categoriaId: string | null }[]> {
        return await prisma.usuari.findMany({
            where: {
                OR: [
                    { categoriaId: null },
                    { categoria: { tipus: { in: CATEGORIES_OFICIALS } } },
                ],
            },
            select: { id: true, dataNaixement: true, categoriaId: true },
        });
    }

    // Actualitza la categoria d'un grup d'usuaris en una sola transacció.
    // Un categoriaId null deixa l'usuari sense categoria.
    async updateCategoriaIds(updates: { id: string; categoriaId: string | null }[]): Promise<void> {
        if (updates.length === 0) return;

        await prisma.$transaction(
            updates.map((update) =>
                prisma.usuari.update({
                    where: { id: update.id },
                    data: { categoriaId: update.categoriaId },
                }),
            ),
        );
    }
}
