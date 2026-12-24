import type {
    CreatePagamentsByCategoriesDTO,
    DeletePagamentsDTO,
    GeneracioPagamentsResponseDTO,
    MarcarRetornatDTO,
    MePagamentResponseDTO,
    PagamentListResponseDTO,
    PagamentsPaginatsFiltersDTO,
    PagamentsPreviewResponseDTO,
    PaginatedMePagamentsResponseDTO,
    PaginatedPagamentsResponseDTO,
    PagamentResponseDTO,
    ReintentarPagamentDTO,
    UpdatePagamentDTO,
    UpdatePagamentsEstatDTO,
} from 'shared';

export interface IPagamentService {
    createByCategories(type: string, dto: CreatePagamentsByCategoriesDTO): Promise<GeneracioPagamentsResponseDTO>;
    previewByCategories(type: string, dto: CreatePagamentsByCategoriesDTO): Promise<PagamentsPreviewResponseDTO>;
    markPaid(dto: UpdatePagamentsEstatDTO): Promise<number>;
    markCanceled(dto: UpdatePagamentsEstatDTO): Promise<number>;
    deleteMany(dto: DeletePagamentsDTO): Promise<{ deleted: number; ambRemesa: number }>;
    update(id: string, dto: UpdatePagamentDTO): Promise<PagamentListResponseDTO>;
    marcarRetornat(id: string, dto: MarcarRetornatDTO): Promise<PagamentListResponseDTO>;
    reintentar(id: string, dto: ReintentarPagamentDTO): Promise<PagamentListResponseDTO>;
    getByUsuariId(usuariId: string): Promise<PagamentResponseDTO[]>;
    getCurrentPagaments(firebaseUid: string): Promise<MePagamentResponseDTO[]>;
    obtenirPagamentsPaginats(params: {
        limit: number;
        cursor?: string | undefined;
        filters: PagamentsPaginatsFiltersDTO;
    }): Promise<PaginatedPagamentsResponseDTO>;
    obtenirMePagamentsPaginats(params: {
        limit: number;
        cursor?: string | undefined;
        filters: PagamentsPaginatsFiltersDTO;
        firebaseUid: string;
    }): Promise<PaginatedMePagamentsResponseDTO>;
}
