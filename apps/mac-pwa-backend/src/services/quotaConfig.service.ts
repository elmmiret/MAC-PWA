import { Prisma, TQuota, TTipusSequencia } from '@prisma/client';
import type {
    CreateQuotaConfigDTO,
    DeleteQuotaConfigsDTO,
    AddTemporadesQuotaConfigDTO,
    PaginatedQuotaConfigsResponseDTO,
    QuotaConfigsPaginatsFiltersDTO,
    QuotaConfigResponseDTO,
    RemoveTemporadesQuotaConfigDTO,
    UpdateQuotaConfigDTO,
} from 'shared';
import type { IQuotaConfigService } from '../interfaces/quotaConfig.interface.js';
import { QuotaConfigRepository, type QuotaConfigWithCategory } from '../repositories/quotaConfig.repository.js';
import { buildQuotaConfigWhere } from './quotaConfigFilters.service.js';
import { InvalidCursorError } from '../utils/errors.js';

export class QuotaConfigService implements IQuotaConfigService {
    private repository: QuotaConfigRepository;

    constructor() {
        this.repository = new QuotaConfigRepository();
    }

    // Comprova si l'error és un error de Prisma amb el codi indicat
    // (P2002: unicitat, P2025: registre inexistent).
    private isPrismaError(error: unknown, code: string): boolean {
        return typeof error === 'object' && error !== null && 'code' in error && error.code === code;
    }

    // Converteix el model Prisma en un DTO HTTP i serialitza les dates com ISO.
    // El DTO evita exposar directament l'estructura interna de Prisma.
    private mapToDTO(config: QuotaConfigWithCategory): QuotaConfigResponseDTO {
        return {
            id: config.id,
            tipus: config.tipus,
            nom: config.nom,
            preuBase: config.preuBase,
            // Les temporades es mostren de la més recent a la més antiga.
            temporadesAplicada: [...config.temporadesAplicada].sort((a, b) => {
                const startA = Number(a.split('-')[0]);
                const startB = Number(b.split('-')[0]);
                return startB - startA;
            }),
            activa: config.activa,
            tipusSequenciaDefecte: config.tipusSequenciaDefecte,
            categoria: config.categoria?.id ?? null,
            categoriaTipus: config.categoria?.tipus ?? null,
            numPagaments: config._count.pagaments,
            createdAt: config.createdAt.toISOString(),
            updatedAt: config.updatedAt.toISOString(),
        };
    }

    // Valida el format de les temporades abans de persistir-les. Aquesta regla
    // pertany al domini i no a Prisma, per això es manté al servei.
    private validateSeasons(seasons: string[]): void {
        const currentYear = new Date().getFullYear();
        const unique = new Set(seasons);

        if (unique.size !== seasons.length) {
            throw new Error('No es poden repetir temporades.');
        }

        for (const season of seasons) {
            const match = /^(\d{4})-(\d{4})$/.exec(season);
            if (!match) {
                throw new Error(`Temporada invàlida: ${season}. Format esperat: YYYY-YYYY.`);
            }

            const start = Number(match[1]);
            const end = Number(match[2]);
            if (end !== start + 1) {
                throw new Error(`La temporada ${season} ha de tenir exactament un any de diferència.`);
            }

            if (start > currentYear || end > currentYear + 1) {
                throw new Error(`La temporada ${season} és massa futura.`);
            }
        }
    }

    // Converteix l'string rebut per l'API en l'enum generat per Prisma i 
    // centralitza la validació dels quatre tipus permesos.
    private parseType(value: string): TQuota {
        if (!Object.values(TQuota).includes(value as TQuota)) {
            throw new Error(`Tipus de quota invàlid: ${value}.`);
        }
        return value as TQuota;
    }

    // Converteix el DTO de creació en l'input Prisma, incloent la relació
    // amb la categoria seleccionada.
    private mapCreateDTOToPrisma(dto: CreateQuotaConfigDTO): Prisma.QuotaConfigCreateInput {
        return {
            nom: dto.nom,
            tipus: this.parseType(dto.tipus),
            preuBase: dto.preuBase,
            temporadesAplicada: [],
            categoria: { connect: { id: dto.categoriaId } },
            ...(dto.tipusSequenciaDefecte !== undefined
                ? { tipusSequenciaDefecte: dto.tipusSequenciaDefecte }
                : {}),
        };
    }

    // Converteix només els camps permesos per l'endpoint PATCH en un input Prisma parcial,
    // evitant actualitzar relacions o camps protegits.
    private mapUpdateDTOToPrisma(dto: UpdateQuotaConfigDTO): Prisma.QuotaConfigUpdateInput {
        return {
            ...(dto.nom === undefined ? {} : { nom: dto.nom }),
            ...(dto.tipusSequenciaDefecte === undefined
                ? {}
                : { tipusSequenciaDefecte: dto.tipusSequenciaDefecte as TTipusSequencia }),
        };
    }

    async create(dto: CreateQuotaConfigDTO): Promise<QuotaConfigResponseDTO> {
        if (!dto.nom || !dto.tipus || dto.preuBase === undefined || !dto.categoriaId) {
            throw new Error('nom, tipus, preuBase i categoriaId són obligatoris.');
        }
        if (!Number.isFinite(dto.preuBase) || dto.preuBase < 0) {
            throw new Error('preuBase ha de ser un número positiu o zero.');
        }
        if (!await this.repository.categoryExists(dto.categoriaId)) {
            throw new Error('La categoria no existeix.');
        }

        try {
            const config = await this.repository.create(this.mapCreateDTOToPrisma(dto));
            return this.mapToDTO(config);
        } catch (error: unknown) {
            // P2002: el nom de la QuotaConfig ja existeix (és únic a la base de dades).
            if (this.isPrismaError(error, 'P2002')) {
                throw new Error(`Ja existeix una quota amb el nom «${dto.nom}».`);
            }
            throw error;
        }
    }

    async deleteMany(dto: DeleteQuotaConfigsDTO): Promise<void> {
        const ids = [...new Set(dto.ids ?? [])];
        if (ids.length === 0) throw new Error('Cal indicar almenys un id.');
        await this.repository.deleteMany(ids);
    }

    async update(id: string, dto: UpdateQuotaConfigDTO): Promise<QuotaConfigResponseDTO> {
        if (dto.nom === undefined && dto.tipusSequenciaDefecte === undefined) {
            throw new Error('No s\'ha indicat cap camp per editar.');
        }
        if (dto.nom !== undefined && !dto.nom.trim()) {
            throw new Error('El nom no pot estar buit.');
        }
        if (
            dto.tipusSequenciaDefecte !== undefined
            && !Object.values(TTipusSequencia).includes(dto.tipusSequenciaDefecte as TTipusSequencia)
        ) {
            throw new Error(`Seqüència de pagament invàlida: ${dto.tipusSequenciaDefecte}.`);
        }

        try {
            const config = await this.repository.update(id, this.mapUpdateDTOToPrisma(dto));
            return this.mapToDTO(config);
        } catch (error: unknown) {
            // P2002: el nom de la QuotaConfig ja existeix (és únic a la base de dades).
            if (this.isPrismaError(error, 'P2002')) {
                throw new Error(`Ja existeix una quota amb el nom «${dto.nom}».`);
            }
            // P2025: no hi ha cap QuotaConfig amb aquest id.
            if (this.isPrismaError(error, 'P2025')) {
                throw new Error('QuotaConfig no trobada.');
            }
            throw error;
        }
    }

    async addTemporades(id: string, dto: AddTemporadesQuotaConfigDTO): Promise<QuotaConfigResponseDTO> {
        const current = await this.repository.findById(id);
        if (!current) throw new Error('QuotaConfig no trobada.');
        if (!dto.temporadesAplicada?.length) throw new Error('Cal indicar almenys una temporada.');

        this.validateSeasons(dto.temporadesAplicada);
        const repeated = dto.temporadesAplicada.some((season) => current.temporadesAplicada.includes(season));
        if (repeated) throw new Error('Una temporada ja existeix a la QuotaConfig.');

        return this.mapToDTO(await this.repository.addTemporades(id, dto.temporadesAplicada));
    }

    async removeTemporades(
        id: string,
        dto: RemoveTemporadesQuotaConfigDTO,
    ): Promise<{ quotaConfig: QuotaConfigResponseDTO; removed: string[]; notFound: string[] }> {
        const current = await this.repository.findById(id);
        if (!current) throw new Error('QuotaConfig no trobada.');
        if (!dto.temporadesAplicada?.length) throw new Error('Cal indicar almenys una temporada.');

        this.validateSeasons(dto.temporadesAplicada);

        const currentSeasons = new Set(current.temporadesAplicada);
        const removed: string[] = [];
        const notFound: string[] = [];

        for (const season of dto.temporadesAplicada) {
            if (currentSeasons.has(season)) {
                removed.push(season);
            } else {
                notFound.push(season);
            }
        }

        const updated = await this.repository.removeTemporades(id, removed);
        return { quotaConfig: this.mapToDTO(updated), removed, notFound };
    }

    async activate(id: string): Promise<{ quotaConfig: QuotaConfigResponseDTO; deactivated: QuotaConfigResponseDTO[] }> {
        const { activated, deactivated } = await this.repository.activate(id);

        return {
            quotaConfig: this.mapToDTO(activated),
            deactivated: deactivated.map((config) => this.mapToDTO(config)),
        };
    }

    async deactivate(id: string): Promise<QuotaConfigResponseDTO> {
        return this.mapToDTO(await this.repository.deactivate(id));
    }

    async getById(id: string): Promise<QuotaConfigResponseDTO> {
        const config = await this.repository.findById(id);
        if (!config) throw new Error('QuotaConfig no trobada.');
        return this.mapToDTO(config);
    }

    async getByName(nom: string): Promise<QuotaConfigResponseDTO> {
        const config = await this.repository.findByName(nom);
        if (!config) throw new Error('QuotaConfig no trobada.');
        return this.mapToDTO(config);
    }

    async getByType(tipus: string): Promise<QuotaConfigResponseDTO[]> {
        const parsedType = this.parseType(tipus);
        const configs = await this.repository.findByType(parsedType);
        return configs.map((config) => this.mapToDTO(config));
    }

    async getAll(): Promise<QuotaConfigResponseDTO[]> {
        const configs = await this.repository.findAll();
        return configs.map((c) => this.mapToDTO(c));
    }

    async obtenirQuotaConfigsPaginats(params: {
        limit: number;
        cursor?: string | undefined;
        filters: QuotaConfigsPaginatsFiltersDTO;
    }): Promise<PaginatedQuotaConfigsResponseDTO> {
        const where = buildQuotaConfigWhere(params.filters);

        // Prisma devuelve una página vacía si el cursor no existe; se valida explícitamente
        // para poder avisar al cliente y reiniciar la lista en lugar de truncarla en silencio.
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
            data: items.map((config) => this.mapToDTO(config)),
            nextCursor,
            total,
        };
    }

}
