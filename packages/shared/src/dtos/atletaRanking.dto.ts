export interface CreateAtletaRankingDTO {
    usuariId: string;
    rankingId: string;
    localitatMarca: string;
    dataMarca: string;
    // Marca en valor canònic segons el tipus de la prova: centisegundos
    // (curses), centímetres (salts i llançaments) o punts (combinades).
    marca: number;
}

export interface UpdateAtletaRankingDTO {
    localitatMarca?: string;
    dataMarca?: string;
    marca?: number;
}

export interface AtletaRankingResponseDTO {
    id: string;
    localitatMarca: string;
    dataMarca: string;
    marca: number;
    usuariId: string;
    rankingId: string;
    createdAt: string;
    updatedAt: string;
}
