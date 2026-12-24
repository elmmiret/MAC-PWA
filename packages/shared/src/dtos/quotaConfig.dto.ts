import type { PaginatedResponseDTO } from './pagination.dto.js';
import type { TipusSequencia } from './pagament.dto.js';

// Tipus de quota disponibles. Han de coincidir amb l'enum TQuota de Prisma.
export type QuotaTipus = 'LLICENCIA' | 'ACTIVITAT' | 'COMPETICIO' | 'SOCI';

export interface CreateQuotaConfigDTO {
    nom: string;
    tipus: string;
    preuBase: number;
    categoriaId: string;
    // Seqüència de pagament per defecte dels rebuts d'aquesta quota (RCUR per a les
    // quotes periòdiques, OOFF per a les puntuals).
    tipusSequenciaDefecte?: TipusSequencia;
}

export interface DeleteQuotaConfigsDTO {
    ids: string[];
}

export interface UpdateQuotaConfigDTO {
    nom?: string;
    // Seqüència de pagament per defecte dels rebuts d'aquesta quota.
    tipusSequenciaDefecte?: TipusSequencia;
}

export interface AddTemporadesQuotaConfigDTO {
    temporadesAplicada: string[];
}

export interface RemoveTemporadesQuotaConfigDTO {
    temporadesAplicada: string[];
}

export interface QuotaConfigResponseDTO {
    id: string;
    tipus: string;
    nom: string;
    preuBase: number;
    temporadesAplicada: string[];
    activa: boolean;
    // Seqüència de pagament per defecte dels rebuts d'aquesta quota (SeqTp).
    tipusSequenciaDefecte: TipusSequencia;
    // Id de la Categoria associada.
    categoria: string | null;
    // Tipus de la Categoria associada (per exemple, SUB_20), llegible per a l'usuari.
    categoriaTipus: string | null;
    // Nombre de pagaments que tenen aquesta quota. Una quota amb pagaments no
    // es pot esborrar, així que el client ho avisa abans de confirmar.
    numPagaments: number;
    createdAt: string;
    updatedAt: string;
}

// Filtres aplicables al llistat paginat de QuotaConfig.
export interface QuotaConfigsPaginatsFiltersDTO {
    // 'actives' només les actives, 'inactives' només les inactives, 'all' totes.
    activa?: 'actives' | 'inactives' | 'all';
    categoriaId?: string;
    // Text buscat dins del nom de la quota (coincidència parcial, sense distinció de majúscules).
    nom?: string;
    tipus?: QuotaTipus;
    // Temporada aplicada (AAAA-AAAA).
    temporada?: string;
    // Preu base mínim.
    preuMinim?: number;
}

// Paràmetres de consulta acceptats per la paginació de QuotaConfig.
export interface QuotaConfigsPaginatsQueryDTO extends QuotaConfigsPaginatsFiltersDTO {
    limit?: number;
    cursor?: string;
}

// Resposta paginada de QuotaConfig.
export type PaginatedQuotaConfigsResponseDTO = PaginatedResponseDTO<QuotaConfigResponseDTO>;
