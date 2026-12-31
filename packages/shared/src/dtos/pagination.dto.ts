// Resposta paginada genèrica: mateixa forma per a tots els llistats paginats.
// El cursor apunta a l'últim element de la pàgina actual per continuar la càrrega.
export interface PaginatedResponseDTO<T> {
    data: T[];
    // Cursor per demanar la pàgina següent; null quan no hi ha més resultats.
    nextCursor: string | null;
    // Total d'elements que compleixen el filtre (no només els de la pàgina actual).
    total: number;
}
