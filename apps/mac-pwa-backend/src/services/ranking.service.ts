import { Prisma, TCategoria, TProva, TSexe } from '@prisma/client';
import type {
    CreateRankingDTO,
    PaginatedRankingsResponseDTO,
    RankingListResponseDTO,
    RankingResponseDTO,
    RankingsPaginatsFiltersDTO,
    UpdateRankingDTO,
} from 'shared';
import type { IRankingService } from '../interfaces/ranking.interface.js';
import {
    CategoriaRepository,
    COMPETITIVE_CATEGORIES_ORDER,
} from '../repositories/categoria.repository.js';
import { ProvaRepository } from '../repositories/prova.repository.js';
import {
    RankingRepository,
    type RankingWithListRelations,
    type RankingWithRelations,
} from '../repositories/ranking.repository.js';
import { buildRankingWhere } from './rankingFilters.service.js';
import { InvalidCursorError } from '../utils/errors.js';

export class RankingService implements IRankingService {
    private repository: RankingRepository;
    private categoriaRepository: CategoriaRepository;
    private provaRepository: ProvaRepository;

    constructor() {
        this.repository = new RankingRepository();
        this.categoriaRepository = new CategoriaRepository();
        this.provaRepository = new ProvaRepository();
    }

    private mapToDTO(ranking: RankingWithRelations): RankingResponseDTO {
        return {
            id: ranking.id,
            nom: ranking.nom,
            sexe: ranking.sexe,
            tipus: ranking.tipus,
            categoriaId: ranking.categoria.id,
            categoriaTipus: ranking.categoria.tipus,
            provaId: ranking.prova.id,
            provaNom: ranking.prova.nom,
            atletaRankingIds: ranking.atletaRankings.map((ar) => ar.id),
            createdAt: ranking.createdAt.toISOString(),
            updatedAt: ranking.updatedAt.toISOString(),
        };
    }

    private mapToListDTO(ranking: RankingWithListRelations): RankingListResponseDTO {
        return {
            id: ranking.id,
            nom: ranking.nom,
            sexe: ranking.sexe,
            tipus: ranking.tipus,
            categoriaId: ranking.categoria.id,
            categoriaTipus: ranking.categoria.tipus,
            provaId: ranking.prova.id,
            provaNom: ranking.prova.nom,
            numAtletes: ranking._count.atletaRankings,
            createdAt: ranking.createdAt.toISOString(),
        };
    }

    private parseSexe(value: string): TSexe {
        if (!Object.values(TSexe).includes(value as TSexe)) {
            throw new Error(`Sexe invàlid: ${value}. Valors permesos: M, F.`);
        }
        return value as TSexe;
    }

    private isCompetitiveCategory(tipus: TCategoria): boolean {
        return COMPETITIVE_CATEGORIES_ORDER.includes(tipus);
    }

    private async validateCreate(dto: CreateRankingDTO): Promise<{ sexe: TSexe; tipus: TProva }> {
        if (!dto.nom?.trim()) {
            throw new Error('El nom del ranking és obligatori.');
        }
        if (!dto.categoriaId?.trim()) {
            throw new Error('La categoria és obligatòria.');
        }
        if (!dto.provaId?.trim()) {
            throw new Error('La prova és obligatòria.');
        }

        const sexe = this.parseSexe(dto.sexe);

        const categoria = await this.categoriaRepository.findById(dto.categoriaId);
        if (!categoria) {
            throw new Error('La categoria no existeix.');
        }
        if (!this.isCompetitiveCategory(categoria.tipus)) {
            throw new Error('Només les categories competitives poden tenir rankings.');
        }

        const prova = await this.provaRepository.findById(dto.provaId);
        if (!prova) {
            throw new Error('La prova no existeix.');
        }

        // RT6: com a molt un ranking per (categoria, prova, sexe). La prova i la
        // categoria poden tenir, doncs, com a molt dos rankings: un per cada sexe.
        const existing = await this.repository.findByCategoriaProvaSexe(dto.categoriaId, dto.provaId, sexe);
        if (existing.length > 0) {
            throw new Error('Ja existeix un ranking per a aquesta combinació de categoria, prova i sexe.');
        }

        // El tipus del ranking el decideix la prova: el client no l'envia.
        return { sexe, tipus: prova.tipus };
    }

    async create(dto: CreateRankingDTO): Promise<RankingResponseDTO> {
        const { sexe, tipus } = await this.validateCreate(dto);

        const input: Prisma.RankingCreateInput = {
            nom: dto.nom.trim(),
            sexe,
            tipus,
            categoria: { connect: { id: dto.categoriaId } },
            prova: { connect: { id: dto.provaId } },
        };

        return this.mapToDTO(await this.repository.create(input));
    }

    // Els rankings de la pàgina, paginats i filtrats.
    async obtenirRankingsPaginats(params: {
        limit: number;
        cursor?: string | undefined;
        filters: RankingsPaginatsFiltersDTO;
    }): Promise<PaginatedRankingsResponseDTO> {
        const where = buildRankingWhere(params.filters);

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
            data: items.map((ranking) => this.mapToListDTO(ranking)),
            nextCursor,
            total,
        };
    }

    async getAll(): Promise<RankingResponseDTO[]> {
        const rankings = await this.repository.findAll();
        return rankings.map((r) => this.mapToDTO(r));
    }

    async getById(id: string): Promise<RankingResponseDTO> {
        const ranking = await this.repository.findById(id);
        if (!ranking) {
            throw new Error('Ranking no trobat.');
        }
        return this.mapToDTO(ranking);
    }

    async update(id: string, dto: UpdateRankingDTO): Promise<RankingResponseDTO> {
        if (dto.nom === undefined || !dto.nom.trim()) {
            throw new Error('El nom és obligatori.');
        }

        await this.getById(id);
        return this.mapToDTO(await this.repository.update(id, { nom: dto.nom.trim() }));
    }

    async delete(id: string): Promise<void> {
        await this.getById(id);
        await this.repository.delete(id);
    }
}
