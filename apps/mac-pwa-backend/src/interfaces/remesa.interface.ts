import type {
    ConciliarRemesaDTO,
    CreateRemesaDTO,
    PaginatedRemesesResponseDTO,
    RemesaDetallDTO,
    RemesaFiltresDTO,
    RemesaPreviewResponseDTO,
    RemesaResponseDTO,
    RemesesPaginatsFiltersDTO,
} from 'shared';

export interface IRemesaService {
    preview(dto: RemesaFiltresDTO): Promise<RemesaPreviewResponseDTO>;
    create(dto: CreateRemesaDTO): Promise<RemesaResponseDTO>;
    getById(id: string): Promise<RemesaDetallDTO>;
    getXml(id: string): Promise<{ xml: string; idMissatge: string }>;
    marcarEnviada(id: string): Promise<RemesaResponseDTO>;
    anular(id: string): Promise<RemesaResponseDTO>;
    conciliar(id: string, dto: ConciliarRemesaDTO): Promise<{
        remesa: RemesaResponseDTO;
        pagats: number;
        retornats: number;
    }>;
    obtenirPaginats(params: {
        limit: number;
        cursor?: string | undefined;
        filters: RemesesPaginatsFiltersDTO;
    }): Promise<PaginatedRemesesResponseDTO>;
}
