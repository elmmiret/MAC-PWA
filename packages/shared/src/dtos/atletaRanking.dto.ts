export interface CreateAtletaRankingDTO {
    usuariId: string;
    rankingId: string;
    localitatMarca: string;
    dataMarca: string;
    // Marca amb el format del tipus de la prova del ranking: temps
    // (1'23"45), distància (2,35) o punts (3500). El backend el tradueix al
    // valor canònic segons el tipus.
    marca: string;
}

export interface UpdateAtletaRankingDTO {
    localitatMarca?: string;
    dataMarca?: string;
    marca?: string;
}

export interface AtletaRankingResponseDTO {
    id: string;
    localitatMarca: string;
    dataMarca: string;
    // Marca en valor canònic segons el tipus de la prova: centisegundos
    // (curses), centímetres (salts i llançaments) o punts (combinades).
    marca: number;
    // La mateixa marca amb el format del tipus, per mostrar-la.
    marcaFormatada: string;
    usuariId: string;
    rankingId: string;
    createdAt: string;
    updatedAt: string;
}

export interface AtletaRankingsPaginatsFiltersDTO {
    // Id del ranking dels atletes.
    rankingId?: string;
    // Cerca al nom complet de l'usuari (totes les paraules han d'aparèixer).
    cerca?: string;
    // Text buscat dins de la localitat de la marca.
    localitat?: string;
    // Rang de dates de la marca (AAAA-MM-DD, inclusiu).
    dataMarcaInici?: string;
    dataMarcaFi?: string;
}

export interface AtletaRankingListResponseDTO {
    id: string;
    usuariId: string;
    // Número de soci de l'atleta (identificador del club).
    numeroSoci: string | null;
    nom: string | null;
    cognom1: string | null;
    cognom2: string | null;
    localitatMarca: string;
    dataMarca: string;
    // Marca en valor canònic segons el tipus de la prova del ranking.
    marca: number;
    // La mateixa marca amb el format del tipus, per mostrar-la.
    marcaFormatada: string;
    rankingId: string;
}

export interface PaginatedAtletaRankingsResponseDTO {
    data: AtletaRankingListResponseDTO[];
    nextCursor: string | null;
    total: number;
}
