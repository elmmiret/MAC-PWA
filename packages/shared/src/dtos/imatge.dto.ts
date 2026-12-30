// Imatge pujada al Storage de Firebase.
export interface ImatgeResponseDTO {
    // URL pública de la imatge (serveix directament en un <img src>).
    url: string;
    // Camí de l'objecte dins del bucket (per poder-lo esborrar després).
    path: string;
}

// Esborrat d'una imatge del Storage.
export interface DeleteImatgeDTO {
    // Camí de l'objecte dins del bucket.
    path: string;
}
