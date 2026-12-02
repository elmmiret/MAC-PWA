export interface RegisterUsuariDTO {
    emailPrincipal: string;
    dataNaixement: string;
    nom: string;
    cognom1: string;
    cognom2: string;
}

export interface GoogleLoginDTO {
    firebaseToken: string;
}

export interface SetAdminDTO {
    firebaseUid: string;
}

export interface OperacioUsuariResponseDTO {
    message: string;
    usuariId?: string;
}

export interface SetFamiliarDTO {
    usuariIds: string[];
}

export interface UpdateUsuariDTO {
    emailSecundari?: string | null;
    telefonPrincipal?: string | null;
    telefonSecundari?: string | null;
    sexe?: 'M' | 'F' | null;
    dataNaixement?: string | null;
    LocalitatNaixement?: string | null;
    numeroLlicencia?: string | null;
    adreca?: string | null;
    codiPostal?: string | null;
    poblacio?: string | null;
    tipusDocument?: 'DNI' | 'NIF' | null;
    numeroDocument?: string | null;
    nomTutor?: string | null;
    tipusDocumentTutor?: 'DNI' | 'NIF' | null;
    numeroDocumentTutor?: string | null;
    numAbPatronat?: number | null;
    dataInscripcio?: string | null;
    dataBaixa?: string | null;
    dataAltaProva?: string | null;
    iban?: string | null;
}

// Retorna les dades bàsiques d'un Usuari
// AFEGIR ATRIBUTS QUE FALTEN (id Categoria, ids Pagaments, ids AtletaRanking)
export interface UsuariResponseDTO {
    id: string;
    firebaseUid: string | null;
    entrenador: boolean;
    admin: boolean;
    usuariFamiliarId: string | null;
    emailPrincipal: string;
    imatgePerfil: string | null;
    emailSecundari: string | null;
    telefonPrincipal: string | null;
    telefonSecundari: string | null;
    nom: string | null;
    cognom1: string | null;
    cognom2: string | null;
    sexe: string | null;
    dataNaixement: string | null;
    LocalitatNaixement: string | null;
    numeroLlicencia: string | null;
    adreca: string | null;
    codiPostal: string | null;
    poblacio: string | null;
    tipusDocument: string | null;
    numeroDocument: string | null;
    nomTutor: string | null;
    tipusDocumentTutor: string | null;
    numeroDocumentTutor: string | null;
    numAbPatronat: number | null;
    dataInscripcio: string | null;
    dataBaixa: string | null;
    dataAltaProva: string | null;
    iban: string | null;
    categoriaId: string | null;
    pagamentIds: string[];
    createdAt: string;
    updatedAt: string;
}

export interface MeUsuariResponseDTO {
    entrenador: boolean;
    usuariFamiliarId: string | null;
    emailPrincipal: string;
    imatgePerfil: string | null;
    emailSecundari: string | null;
    telefonPrincipal: string | null;
    telefonSecundari: string | null;
    nom: string | null;
    cognom1: string | null;
    cognom2: string | null;
    sexe: string | null;
    dataNaixement: string | null;
    LocalitatNaixement: string | null;
    numeroLlicencia: string | null;
    adreca: string | null;
    codiPostal: string | null;
    poblacio: string | null;
    tipusDocument: string | null;
    numeroDocument: string | null;
    nomTutor: string | null;
    tipusDocumentTutor: string | null;
    numeroDocumentTutor: string | null;
    numAbPatronat: number | null;
    dataInscripcio: string | null;
    dataBaixa: string | null;
    dataAltaProva: string | null;
    iban: string | null;
}

// Filtres aplicables al llistat paginat d'usuaris.
// Els filtres no aplicats s'ometen; cada rang de dates és independent
// (es pot filtrar només per l'inici, només pel fi o per tots dos).
export interface UsuarisPaginatsFiltersDTO {
    // Categoria exacta de l'usuari (Categoria.id).
    categoriaId?: string;
    // Text lliure: es cerca al nom, cognoms i correu principal.
    cerca?: string;
    // Només entrenadors. Si s'omet (o és false) no es filtra per aquest camp.
    entrenador?: boolean;
    dataInscripcioInici?: string;
    dataInscripcioFi?: string;
    dataBaixaInici?: string;
    dataBaixaFi?: string;
    dataAltaProvaInici?: string;
    dataAltaProvaFi?: string;
}

// Paràmetres de consulta acceptats per la paginació d'usuaris.
export interface UsuarisPaginatsQueryDTO extends UsuarisPaginatsFiltersDTO {
    // Nombre màxim d'usuaris per pàgina (1-100).
    limit?: number;
    // Cursor de la pàgina anterior (emailPrincipal del darrer usuari retornat).
    cursor?: string;
}

// Resposta paginada d'usuaris: permet continuar la càrrega amb scroll sense
// tornar a demanar els usuaris ja carregats.
export interface PaginatedUsuarisResponseDTO {
    data: UsuariResponseDTO[];
    // Cursor per demanar la pàgina següent; null quan no hi ha més resultats.
    nextCursor: string | null;
    // Total d'usuaris no administradors (no només els de la pàgina actual).
    total: number;
}
