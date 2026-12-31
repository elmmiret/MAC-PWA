import type {
    AtletaRankingResponseDTO,
    AtletaRankingsPaginatsFiltersDTO,
    CreateAtletaRankingDTO,
    PaginatedAtletaRankingsResponseDTO,
    UpdateAtletaRankingDTO,
} from 'shared';

export interface IAtletaRankingService {
    create(dto: CreateAtletaRankingDTO): Promise<AtletaRankingResponseDTO>;
    getByRankingId(rankingId: string): Promise<AtletaRankingResponseDTO[]>;
    obtenirAtletaRankingsPaginats(params: {
        limit: number;
        cursor?: string | undefined;
        filters: AtletaRankingsPaginatsFiltersDTO;
        isAdmin?: boolean;
    }): Promise<PaginatedAtletaRankingsResponseDTO>;
    update(id: string, dto: UpdateAtletaRankingDTO): Promise<AtletaRankingResponseDTO>;
    delete(id: string): Promise<void>;
}
