import type {
    CreateNoticiaDTO,
    NoticiaResponseDTO,
    NoticiesPaginatsFiltersDTO,
    PaginatedNoticiesResponseDTO,
    UpdateNoticiaDTO,
} from 'shared';

export interface INoticiaService {
    create(dto: CreateNoticiaDTO): Promise<NoticiaResponseDTO>;
    update(id: string, dto: UpdateNoticiaDTO): Promise<NoticiaResponseDTO>;
    getById(id: string): Promise<NoticiaResponseDTO>;
    delete(id: string): Promise<void>;
    obtenirNoticiesPaginats(params: {
        limit: number;
        cursor?: string | undefined;
        filters: NoticiesPaginatsFiltersDTO;
    }): Promise<PaginatedNoticiesResponseDTO>;
}
