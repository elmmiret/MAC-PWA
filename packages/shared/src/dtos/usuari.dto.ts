import type { PaginatedResponseDTO } from './pagination.dto.js';
import type { MetodePagament } from './pagament.dto.js';

// Dades del tutor legal: obligatòries quan l'usuari és menor d'edat.
export interface DadesTutorDTO {
    nomTutor: string;
    emailTutor: string;
    tipusDocumentTutor: 'DNI' | 'NIE';
    numeroDocumentTutor: string;
}

// Registre d'un usuari nou. Si l'usuari és menor d'edat, cal enviar també
// les dades del tutor legal (el backend ho valida a partir de la data de
// naixement). L'IBAN és el de l'usuari o, en el cas dels menors, el del tutor.
export interface RegistrarUsuariDTO {
    numeroSoci: string;
    emailPrincipal: string;
    dataNaixement: string;
    nom: string;
    cognom1: string;
    cognom2: string;
    iban: string;
    tutor?: DadesTutorDTO | null;
    // Mètode de pagament per defecte (per defecte, SEPA).
    metodePagamentDefecte?: MetodePagament;
    // Nom complet del titular del compte (per defecte, el nom de l'usuari).
    nomTitularCompte?: string;
    // DNI/NIE del titular del compte.
    dniTitularCompte?: string;
    // Data de signatura del mandat de domiciliació (per defecte, avui).
    dataSignaturaMandat?: string;
}

export interface GoogleLoginDTO {
    firebaseToken: string;
}

export interface SetAdminDTO {
    firebaseUid: string;
    // true (per defecte) promoveix l'usuari a administrador; false el degrada
    // (li treu el claim «admin» de Firebase).
    admin?: boolean;
}

export interface OperacioUsuariResponseDTO {
    message: string;
    usuariId?: string;
}

export interface SetFamiliarDTO {
    usuariIds: string[];
}

export interface UpdateUsuariDTO {
    // Marca l'usuari com a entrenador (es pot desmarcar, però mai deixar null).
    entrenador?: boolean;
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
    tipusDocument?: 'DNI' | 'NIE' | null;
    numeroDocument?: string | null;
    nomTutor?: string | null;
    emailTutor?: string | null;
    tipusDocumentTutor?: 'DNI' | 'NIE' | null;
    numeroDocumentTutor?: string | null;
    numAbPatronat?: number | null;
    dataInscripcio?: string | null;
    dataBaixa?: string | null;
    dataAltaProva?: string | null;
    iban?: string | null;
    // Mètode de pagament per defecte dels rebuts de l'usuari.
    metodePagamentDefecte?: MetodePagament;
    // Nom complet del titular del compte.
    nomTitularCompte?: string | null;
    // DNI/NIE del titular del compte.
    dniTitularCompte?: string | null;
    // Referència única de l'ordre de domiciliació (MndtId).
    idMandat?: string | null;
    // Data de signatura del mandat de domiciliació (AAAA-MM-DD).
    dataSignaturaMandat?: string | null;
}

// Retorna les dades bàsiques d'un Usuari
// AFEGIR ATRIBUTS QUE FALTEN (id Categoria, ids Pagaments, ids AtletaRanking)
export interface UsuariResponseDTO {
    id: string;
    firebaseUid: string | null;
    // Número de soci (únic). Pot ser null en usuaris registrats abans d'introduir-lo.
    numeroSoci: string | null;
    entrenador: boolean;
    admin: boolean;
    usuariFamiliarId: string | null;
    // Nom complet del familiar (llegible, en lloc de l'identificador).
    usuariFamiliarNom: string | null;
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
    emailTutor: string | null;
    tipusDocumentTutor: string | null;
    numeroDocumentTutor: string | null;
    numAbPatronat: number | null;
    dataInscripcio: string | null;
    dataBaixa: string | null;
    dataAltaProva: string | null;
    iban: string | null;
    // Mètode de pagament per defecte dels rebuts de l'usuari.
    metodePagamentDefecte: string;
    // Nom complet del titular del compte.
    nomTitularCompte: string | null;
    // DNI/NIE del titular del compte.
    dniTitularCompte: string | null;
    // Referència única de l'ordre de domiciliació (MndtId).
    idMandat: string | null;
    // Data de signatura del mandat de domiciliació.
    dataSignaturaMandat: string | null;
    categoriaId: string | null;
    // Tipus de la categoria (llegible, per exemple SUB_20).
    categoriaTipus: string | null;
    pagamentIds: string[];
    // Nombre de pagaments en estat PENDENT de l'usuari.
    pagamentsPendents: number;
    createdAt: string;
    updatedAt: string;
}

export interface MeUsuariResponseDTO {
    numeroSoci: string | null;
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
    emailTutor: string | null;
    tipusDocumentTutor: string | null;
    numeroDocumentTutor: string | null;
    numAbPatronat: number | null;
    dataInscripcio: string | null;
    dataBaixa: string | null;
    dataAltaProva: string | null;
    iban: string | null;
    // Mètode de pagament per defecte dels rebuts de l'usuari.
    metodePagamentDefecte: string;
    // Referència única de l'ordre de domiciliació (MndtId).
    idMandat: string | null;
}

// Filtres aplicables al llistat paginat d'usuaris.
// Els filtres no aplicats s'ometen; cada rang de dates és independent
// (es pot filtrar només per l'inici, només pel fi o per tots dos).
export interface UsuarisPaginatsFiltersDTO {
    // Categoria exacta de l'usuari (Categoria.id).
    categoriaId?: string;
    // Text lliure: es cerca al nom i als cognoms.
    cerca?: string;
    // Número de soci exacte: tota la cadena ha de coincidir amb el número,
    // de manera que «2» no correspon al «12» ni al «22».
    numeroSoci?: string;
    // Cerca parcial al número de soci: la cadena només ha d'aparèixer dins
    // del número («1» troba el «1», el «11» i el «201»).
    numeroSociCerca?: string;
    // Només entrenadors. Si s'omet (o és false) no es filtra per aquest camp.
    entrenador?: boolean;
    // Només usuaris sense categoria (categoriaId = null).
    senseCategoria?: boolean;
    // Administradors: true només els administradors, false només els que no ho
    // són i 'all' tots. Si s'omet, es comporta com false.
    admin?: boolean | 'all';
    // Text buscat al correu principal (coincidència parcial).
    email?: string;
    // Mètode de pagament per defecte de l'usuari (SEPA, efectiu, Bizum o transferència).
    metodePagamentDefecte?: MetodePagament;
    // Rang de dates de naixement (AAAA-MM-DD).
    dataNaixementInici?: string;
    dataNaixementFi?: string;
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
    // Cursor de la pàgina anterior (numeroSoci del darrer usuari retornat).
    cursor?: string;
}

// Resposta paginada d'usuaris: permet continuar la càrrega amb scroll sense
// tornar a demanar els usuaris ja carregats.
export type PaginatedUsuarisResponseDTO = PaginatedResponseDTO<UsuariResponseDTO>;
