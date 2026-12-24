export interface CreateRankingDTO {
    nom: string;
    sexe: string;
    categoriaId: string;
    provaId: string;
}

export interface UpdateRankingDTO {
    nom?: string;
}

export interface RankingResponseDTO {
    id: string;
    nom: string;
    sexe: string;
    // Tipus de la prova del ranking (heretat de la Prova).
    tipus: string;
    categoriaId: string;
    // Tipus llegible de la categoria (p. ex. SUB_20).
    categoriaTipus: string;
    provaId: string;
    // Nom de la prova del ranking.
    provaNom: string;
    atletaRankingIds: string[];
    createdAt: string;
    updatedAt: string;
}

export interface RankingsPaginatsFiltersDTO {
    // Text buscat dins del nom del ranking (coincidència parcial).
    nom?: string;
    // Id de la categoria del ranking.
    categoriaId?: string;
    // Sexe del ranking (M o F).
    sexe?: string;
    // Tipus de la prova del ranking (TProva).
    tipus?: string;
}

export interface RankingListResponseDTO {
    id: string;
    nom: string;
    sexe: string;
    tipus: string;
    categoriaId: string;
    categoriaTipus: string;
    provaId: string;
    provaNom: string;
    // Nombre d'atletes (AtletaRanking) del ranking.
    numAtletes: number;
    createdAt: string;
}

export interface PaginatedRankingsResponseDTO {
    data: RankingListResponseDTO[];
    nextCursor: string | null;
    total: number;
}
