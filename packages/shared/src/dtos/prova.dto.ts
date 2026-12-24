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
