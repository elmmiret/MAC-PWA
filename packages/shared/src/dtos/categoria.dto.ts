// Tipus de categoria disponibles. Han de coincidir amb l'enum TCategoria de Prisma.
export type CategoriaTipus =
    | 'SUB_8'
    | 'SUB_10'
    | 'SUB_12'
    | 'SUB_14'
    | 'SUB_16'
    | 'SUB_18'
    | 'SUB_20'
    | 'SUB_23'
    | 'SENIOR'
    | 'MASTER'
    | 'G_A_S'
    | 'INDIVIDUAL'
    | 'NO_ATLETA';

// Dies d'activitat. Han de coincidir amb l'enum DiesSetmana de Prisma.
export type DiesSetmana = 'DILLUNS' | 'DIMARTS' | 'DIMECRES' | 'DIJOUS' | 'DIVENDRES';

export interface CreateCategoriaDTO {
    tipus: string;
    diesActivitat: string[];
    horaEntrada?: string | null;
    horaSortida?: string | null;
    detalls?: string | null;
}

export interface UpdateCategoriaDTO {
    diesActivitat?: string[];
    horaEntrada?: string | null;
    horaSortida?: string | null;
    detalls?: string | null;
}

export interface SetCategoriaDTO {
    usuariIds: string[];
}

export interface CategoriaRankingDTO {
    id: string;
    nom: string;
    sexe: string;
    provaId: string;
    createdAt: string;
    updatedAt: string;
}

// Informació de la configuració 
export interface CategoriaQuotaConfigDTO {
    id: string;
    tipus: string;
    nom: string;
    preuBase: number;
    temporadesAplicada: string[];
    activa: boolean;
    categoriaId: string;
    createdAt: string;
    updatedAt: string;
}

export interface CategoriaResponseDTO {
    id: string;
    tipus: string;
    anyNaixement: number[];
    diesActivitat: string[];
    horaEntrada: string | null;
    horaSortida: string | null;
    detalls: string | null;
    usuaris: string[];
    // Nombre d'usuaris de la categoria que no són administradors.
    numUsuarisNoAdmin: number;
    rankings: string[];
    quotaConfigs: string[];
    createdAt: string;
    updatedAt: string;
}

export interface MeCategoriaResponseDTO {
    tipus: string;
    anyNaixement: number[];
    diesActivitat: string[];
    horaEntrada: string | null;
    horaSortida: string | null;
    detalls: string | null;
}
