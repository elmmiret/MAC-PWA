import type {
    CreateRankingDTO,
    PaginatedRankingsResponseDTO,
    RankingResponseDTO,
    RankingsPaginatsFiltersDTO,
    UpdateRankingDTO,
} from 'shared';

export interface IRankingService {
    create(dto: CreateRankingDTO): Promise<RankingResponseDTO>;
    getAll(): Promise<RankingResponseDTO[]>;
    obtenirRankingsPaginats(params: {
        limit: number;
        cursor?: string | undefined;
        filters: RankingsPaginatsFiltersDTO;
    }): Promise<PaginatedRankingsResponseDTO>;
    getById(id: string): Promise<RankingResponseDTO>;
    update(id: string, dto: UpdateRankingDTO): Promise<RankingResponseDTO>;
    delete(id: string): Promise<void>;
}
