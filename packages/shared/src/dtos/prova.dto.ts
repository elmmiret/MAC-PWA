export interface CreateProvaDTO {
    nom: string;
    // Tipus de la prova (TProva): el ranking que la utilitza el hereda.
    tipus: string;
}

export interface DeleteProvasDTO {
    ids: string[];
}

export interface ProvaResponseDTO {
    id: string;
    nom: string;
    tipus: string;
    createdAt: string;
    updatedAt: string;
}

export interface ProvasPaginatsFiltersDTO {
    // Text buscat dins del nom de la prova (coincidència parcial).
    nom?: string;
    // Tipus de la prova (TProva).
    tipus?: string;
}

export interface ProvaListResponseDTO {
    id: string;
    nom: string;
    tipus: string;
    // Nombre de rankings que utilitzen la prova.
    numRankings: number;
    createdAt: string;
}

export interface PaginatedProvasResponseDTO {
    data: ProvaListResponseDTO[];
    nextCursor: string | null;
    total: number;
}
