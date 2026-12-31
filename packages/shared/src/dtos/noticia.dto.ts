// Notícia del club. Les imatges (la portada i les del text) són les URL del
// Storage de Firebase.

export interface NoticiaResponseDTO {
    id: string;
    titol: string;
    text: string;
    // URL de la imatge de portada (pot ser null).
    portada: string | null;
    // URLs de les imatges que complementen la notícia (com a molt cinc).
    imatges: string[];
    createdAt: string;
    updatedAt: string;
}

// Fila del llistat de notícies: no hi ha el text perquè és llarg.
export interface NoticiaListResponseDTO {
    id: string;
    titol: string;
    // URL de la imatge de portada (pot ser null).
    portada: string | null;
    // Nombre d'imatges que acompanyen la notícia.
    numImatges: number;
    createdAt: string;
}

export interface PaginatedNoticiesResponseDTO {
    data: NoticiaListResponseDTO[];
    nextCursor: string | null;
    total: number;
}

// Creació d'una notícia.
export interface CreateNoticiaDTO {
    titol: string;
    text: string;
    // URL de la imatge de portada (opcional).
    portada?: string | null;
    // URLs de les imatges que complementen la notícia (opcional, com a molt cinc).
    imatges?: string[];
}

// Edició d'una notícia: els camps que no s'enviën no es toquen.
export interface UpdateNoticiaDTO {
    titol?: string;
    text?: string;
    portada?: string | null;
    imatges?: string[];
}

// Filtres del llistat paginat de notícies.
export interface NoticiesPaginatsFiltersDTO {
    // Inclusió del rang de dates de creació (AAAA-MM-DD).
    dataInici?: string;
    dataFi?: string;
}
