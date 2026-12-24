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
