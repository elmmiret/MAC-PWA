import type {
    CreateProvaDTO,
    DeleteProvasDTO,
    PaginatedProvasResponseDTO,
    ProvaResponseDTO,
    ProvasPaginatsFiltersDTO,
} from 'shared';

export interface IProvaService {
    create(dto: CreateProvaDTO): Promise<ProvaResponseDTO>;
    getAll(): Promise<ProvaResponseDTO[]>;
    obtenirProvasPaginats(params: {
        limit: number;
        cursor?: string | undefined;
        filters: ProvasPaginatsFiltersDTO;
    }): Promise<PaginatedProvasResponseDTO>;
    deleteMany(dto: DeleteProvasDTO): Promise<void>;
}
