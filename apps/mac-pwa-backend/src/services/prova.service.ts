import { Prisma, TProva } from '@prisma/client';
import type {
    CreateProvaDTO,
    DeleteProvasDTO,
    PaginatedProvasResponseDTO,
    ProvaListResponseDTO,
    ProvaResponseDTO,
    ProvasPaginatsFiltersDTO,
} from 'shared';
import type { IProvaService } from '../interfaces/prova.interface.js';
import {
    ProvaRepository,
    type ProvaWithListRelations,
    type ProvaWithRankings,
} from '../repositories/prova.repository.js';
import { buildProvaWhere } from './provaFilters.service.js';
import { InvalidCursorError } from '../utils/errors.js';

export class ProvaService implements IProvaService {
    private repository: ProvaRepository;

    constructor() {
        this.repository = new ProvaRepository();
    }

    private mapToDTO(prova: ProvaWithRankings): ProvaResponseDTO {
        return {
            id: prova.id,
            nom: prova.nom,
            tipus: prova.tipus,
            createdAt: prova.createdAt.toISOString(),
            updatedAt: prova.updatedAt.toISOString(),
        };
    }

    async create(dto: CreateProvaDTO): Promise<ProvaResponseDTO> {
        if (!dto.nom?.trim()) {
            throw new Error('El nom de la prova és obligatori.');
        }

        const tipus = this.parseTipus(dto.tipus);

        const input: Prisma.ProvaCreateInput = { nom: dto.nom.trim(), tipus };

        try {
            return this.mapToDTO(await this.repository.create(input));
        } catch (error: unknown) {
            // P2002: el nom de la prova ja existeix (és únic a la base de dades).
            if (this.isPrismaError(error, 'P2002')) {
                throw new Error(`Ja existeix una prova amb el nom «${dto.nom.trim()}».`);
            }
            throw error;
        }
    }

    // Comprova si l'error és un error de Prisma amb el codi indicat (P2002: unicitat).
    private isPrismaError(error: unknown, code: string): boolean {
        return typeof error === 'object' && error !== null && 'code' in error && error.code === code;
    }

    private parseTipus(value: string): TProva {
        if (!value || !Object.values(TProva).includes(value as TProva)) {
            throw new Error(
                `Tipus de prova invàlid: ${value ?? ''}. Valors permesos: ${Object.values(TProva).join(', ')}.`,
            );
        }
        return value as TProva;
    }

    private mapToListDTO(prova: ProvaWithListRelations): ProvaListResponseDTO {
        return {
            id: prova.id,
            nom: prova.nom,
            tipus: prova.tipus,
            numRankings: prova._count.rankings,
            createdAt: prova.createdAt.toISOString(),
        };
    }

    // Les proves de la pàgina, paginades i filtrades.
    async obtenirProvasPaginats(params: {
        limit: number;
        cursor?: string | undefined;
        filters: ProvasPaginatsFiltersDTO;
    }): Promise<PaginatedProvasResponseDTO> {
        const where = buildProvaWhere(params.filters);

        // Un cursor que ja no forma part del filtre es tradueix a HTTP 400 perquè
        // el client reiniciï la llista en lloc de truncar-la en silenci.
        if (params.cursor && !(await this.repository.cursorExists(where, params.cursor))) {
            throw new InvalidCursorError();
        }

        const { items, nextCursor } = await this.repository.findPaginated({
            limit: params.limit,
            cursor: params.cursor,
            where,
        });

        const total = await this.repository.count(where);

        return {
            data: items.map((prova) => this.mapToListDTO(prova)),
            nextCursor,
            total,
        };
    }

    async getAll(): Promise<ProvaResponseDTO[]> {
        const provas = await this.repository.findAll();
        return provas.map((prova) => this.mapToDTO(prova));
    }

    async deleteMany(dto: DeleteProvasDTO): Promise<void> {
        const ids = [...new Set(dto.ids ?? [])];
        if (ids.length === 0) {
            throw new Error('Cal indicar almenys un id.');
        }

        // Una prova amb rankings associats no es pot esborrar: la clau forana
        // és restrictiva, així que cal esborrar primer els rankings.
        const proves = await this.repository.findAll();
        const bloquejada = proves.find((prova) => ids.includes(prova.id) && prova.rankings.length > 0);
        if (bloquejada) {
            throw new Error(
                `No es pot eliminar la prova «${bloquejada.nom}» perquè té ${bloquejada.rankings.length} ranking(s) associats. Cal eliminar-los primer.`,
            );
        }

        await this.repository.deleteMany(ids);
    }
}
