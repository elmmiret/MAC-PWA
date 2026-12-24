import { Prisma, TProva } from '@prisma/client';
import type {
    CreateProvaDTO,
    DeleteProvasDTO,
    ProvaResponseDTO,
} from 'shared';
import type { IProvaService } from '../interfaces/prova.interface.js';
import { ProvaRepository, type ProvaWithRankings } from '../repositories/prova.repository.js';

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
        return this.mapToDTO(await this.repository.create(input));
    }

    private parseTipus(value: string): TProva {
        if (!value || !Object.values(TProva).includes(value as TProva)) {
            throw new Error(
                `Tipus de prova invàlid: ${value ?? ''}. Valors permesos: ${Object.values(TProva).join(', ')}.`,
            );
        }
        return value as TProva;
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
