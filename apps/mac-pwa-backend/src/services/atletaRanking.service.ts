import { Prisma, TCategoria } from '@prisma/client';
import type {
    AtletaRankingListResponseDTO,
    AtletaRankingResponseDTO,
    AtletaRankingsPaginatsFiltersDTO,
    CreateAtletaRankingDTO,
    PaginatedAtletaRankingsResponseDTO,
    UpdateAtletaRankingDTO,
} from 'shared';
import type { IAtletaRankingService } from '../interfaces/atletaRanking.interface.js';
import {
    CategoriaRepository,
    COMPETITIVE_CATEGORIES_ORDER,
} from '../repositories/categoria.repository.js';
import {
    AtletaRankingRepository,
    decodeAtletaCursor,
    type AtletaRankingWithListRelations,
    type AtletaRankingWithRelations,
} from '../repositories/atletaRanking.repository.js';
import { RankingRepository } from '../repositories/ranking.repository.js';
import { UsuariRepository } from '../repositories/usuari.repository.js';
import { direccioOrden, formatMarca, parseMarca } from '../utils/ranking/marca.js';
import { buildAtletaRankingWhere } from './atletaRankingFilters.service.js';
import { InvalidCursorError } from '../utils/errors.js';
import { isValidDateOnly, todayInAppTimeZone } from '../utils/zoned-date.js';

export class AtletaRankingService implements IAtletaRankingService {
    private repository: AtletaRankingRepository;
    private rankingRepository: RankingRepository;
    private usuariRepository: UsuariRepository;
    private categoriaRepository: CategoriaRepository;

    constructor() {
        this.repository = new AtletaRankingRepository();
        this.rankingRepository = new RankingRepository();
        this.usuariRepository = new UsuariRepository();
        this.categoriaRepository = new CategoriaRepository();
    }

    private mapToDTO(atletaRanking: AtletaRankingWithRelations): AtletaRankingResponseDTO {
        return {
            id: atletaRanking.id,
            localitatMarca: atletaRanking.localitatMarca,
            dataMarca: atletaRanking.dataMarca.toISOString(),
            marca: atletaRanking.marca,
            marcaFormatada: formatMarca(atletaRanking.ranking.tipus, atletaRanking.marca),
            usuariId: atletaRanking.usuari.id,
            rankingId: atletaRanking.ranking.id,
            createdAt: atletaRanking.createdAt.toISOString(),
            updatedAt: atletaRanking.updatedAt.toISOString(),
        };
    }

    // La data de la marca és una data sense hora (AAAA-MM-DD) i no pot ser
    // posterior a avui.
    private mapToListDTO(atleta: AtletaRankingWithListRelations, isAdmin: boolean): AtletaRankingListResponseDTO {
        return {
            id: atleta.id,
            usuariId: atleta.usuari.id,
            // El número de soci només es mostra als administradors: els altres
            // usuaris del club només veuen el nom complet de l'atleta.
            numeroSoci: isAdmin ? atleta.usuari.numeroSoci : null,
            nom: atleta.usuari.nom,
            cognom1: atleta.usuari.cognom1,
            cognom2: atleta.usuari.cognom2,
            localitatMarca: atleta.localitatMarca,
            dataMarca: atleta.dataMarca.toISOString(),
            marca: atleta.marca,
            marcaFormatada: formatMarca(atleta.ranking.tipus, atleta.marca),
            rankingId: atleta.ranking.id,
        };
    }

    private parseDataMarca(value: string): Date {
        const data = (value ?? '').trim();
        const dia = data.includes('T') ? data.slice(0, 10) : data;

        if (!isValidDateOnly(dia)) {
            throw new Error('La data de la marca no té un format vàlid.');
        }
        if (dia > todayInAppTimeZone()) {
            throw new Error('La data de la marca no pot ser posterior a avui.');
        }

        return new Date(dia);
    }

    private isCompetitiveCategory(tipus: TCategoria): boolean {
        return COMPETITIVE_CATEGORIES_ORDER.includes(tipus);
    }

    private getCategoryIndex(tipus: TCategoria): number {
        const index = COMPETITIVE_CATEGORIES_ORDER.indexOf(tipus);
        if (index === -1) {
            throw new Error('La categoria no és competitiva.');
        }
        return index;
    }

    private async validateCreate(dto: CreateAtletaRankingDTO): Promise<{ marca: number }> {
        if (!dto.usuariId?.trim()) {
            throw new Error('L\'usuari és obligatori.');
        }
        if (!dto.rankingId?.trim()) {
            throw new Error('El ranking és obligatori.');
        }
        if (!dto.localitatMarca?.trim()) {
            throw new Error('La localitat de la marca és obligatòria.');
        }
        if (!dto.dataMarca?.trim()) {
            throw new Error('La data de la marca és obligatòria.');
        }

        const ranking = await this.rankingRepository.findById(dto.rankingId);
        if (!ranking) {
            throw new Error('El ranking no existeix.');
        }

        // La marca es tradueix segons el tipus de la prova del ranking.
        const marca = parseMarca(ranking.tipus, dto.marca);

        const usuari = await this.usuariRepository.findById(dto.usuariId);
        if (!usuari) {
            throw new Error('L\'usuari no existeix.');
        }

        // RT3: l'usuari ha de pertànyer a una categoria competitiva.
        if (!usuari.categoriaId) {
            throw new Error('L\'usuari no té cap categoria assignada.');
        }
        const categoriaUsuari = await this.categoriaRepository.findById(usuari.categoriaId);
        if (!categoriaUsuari) {
            throw new Error('La categoria de l\'usuari no existeix.');
        }
        if (!this.isCompetitiveCategory(categoriaUsuari.tipus)) {
            throw new Error('L\'usuari pertany a una categoria exclosa dels rankings.');
        }

        // RT4: el sexe de l'usuari ha de coincidir amb el del ranking.
        if (!usuari.sexe) {
            throw new Error('L\'usuari no té sexe assignat.');
        }
        if (usuari.sexe !== ranking.sexe) {
            throw new Error('El sexe de l\'usuari no coincideix amb el del ranking.');
        }

        // RT5: el ranking ha de ser de la mateixa categoria o d'una inferior.
        const usuariIndex = this.getCategoryIndex(categoriaUsuari.tipus);
        const rankingIndex = this.getCategoryIndex(ranking.categoria.tipus);
        if (rankingIndex > usuariIndex) {
            throw new Error('L\'usuari no pot participar en un ranking d\'una categoria superior.');
        }

        const alreadyExists = await this.repository.existsByUsuariAndRanking(dto.usuariId, dto.rankingId);
        if (alreadyExists) {
            throw new Error('L\'usuari ja està inscrit en aquest ranking.');
        }

        return { marca };
    }

    async create(dto: CreateAtletaRankingDTO): Promise<AtletaRankingResponseDTO> {
        const { marca } = await this.validateCreate(dto);

        const input: Prisma.AtletaRankingCreateInput = {
            localitatMarca: dto.localitatMarca.trim(),
            dataMarca: this.parseDataMarca(dto.dataMarca),
            marca,
            usuari: { connect: { id: dto.usuariId } },
            ranking: { connect: { id: dto.rankingId } },
        };

        return this.mapToDTO(await this.repository.create(input));
    }

    // Els atletes d'un ranking, paginats i filtrats. L'ordre depèn del tipus de
    // la prova del ranking.
    async obtenirAtletaRankingsPaginats(params: {
        limit: number;
        cursor?: string | undefined;
        filters: AtletaRankingsPaginatsFiltersDTO;
        isAdmin?: boolean;
    }): Promise<PaginatedAtletaRankingsResponseDTO> {
        // El ranking és necessari: sense ell no es sap l'ordre de les marques.
        if (!params.filters.rankingId) {
            throw new Error('Cal indicar el ranking dels atletes.');
        }

        const ranking = await this.rankingRepository.findById(params.filters.rankingId);
        if (!ranking) {
            throw new Error('El ranking no existeix.');
        }

        const where = buildAtletaRankingWhere(params.filters);

        let cursor = undefined;
        if (params.cursor) {
            const decoded = decodeAtletaCursor(params.cursor);
            // Un cursor amb un format invàlid o que ja no forma part del filtre
            // es tradueix a HTTP 400 perquè el client reiniciï la llista.
            if (!decoded || !(await this.repository.cursorExists(where, decoded))) {
                throw new InvalidCursorError();
            }
            cursor = decoded;
        }

        const { items, nextCursor } = await this.repository.findPaginated({
            limit: params.limit,
            cursor,
            where,
            direccio: direccioOrden(ranking.tipus),
        });

        const total = await this.repository.count(where);

        return {
            data: items.map((atleta) => this.mapToListDTO(atleta, params.isAdmin === true)),
            nextCursor,
            total,
        };
    }

    async getByRankingId(rankingId: string): Promise<AtletaRankingResponseDTO[]> {
        const ranking = await this.rankingRepository.findById(rankingId);
        if (!ranking) {
            throw new Error('El ranking no existeix.');
        }

        // Els atletes s'ordenen segons el tipus de la prova: a les curses el
        // millor temps és el més petit i a la resta el millor resultat és el
        // més gran.
        const atletes = await this.repository.findByRankingId(rankingId, direccioOrden(ranking.tipus));
        return atletes.map((atleta) => this.mapToDTO(atleta));
    }

    async update(id: string, dto: UpdateAtletaRankingDTO): Promise<AtletaRankingResponseDTO> {
        const existing = await this.repository.findById(id);
        if (!existing) {
            throw new Error('AtletaRanking no trobat.');
        }

        const data: Prisma.AtletaRankingUpdateInput = {};
        if (dto.localitatMarca !== undefined) {
            if (!dto.localitatMarca.trim()) {
                throw new Error('La localitat de la marca no pot estar buida.');
            }
            data.localitatMarca = dto.localitatMarca.trim();
        }
        if (dto.dataMarca !== undefined) {
            data.dataMarca = this.parseDataMarca(dto.dataMarca);
        }
        if (dto.marca !== undefined) {
            data.marca = parseMarca(existing.ranking.tipus, dto.marca);
        }

        return this.mapToDTO(await this.repository.update(id, data));
    }

    async delete(id: string): Promise<void> {
        const existing = await this.repository.findById(id);
        if (!existing) {
            throw new Error('AtletaRanking no trobat.');
        }
        await this.repository.delete(id);
    }
}
