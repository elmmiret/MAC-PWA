import type { PaginatedResponseDTO } from './pagination.dto.js';
import type { QuotaTipus } from './quotaConfig.dto.js';

export interface CreatePagamentsByCategoriesDTO {
    categoriaIds: string[];
}

// Combinació de tipus de quota i categoria que no té cap QuotaConfig activa,
// de manera que no es poden generar pagaments per a aquesta categoria.
export interface CombinacioFaltantDTO {
    categoriaId: string;
    categoriaTipus: string;
    tipus: QuotaTipus;
}

// Resum d'una categoria que sí que té QuotaConfig activa: quants usuaris es
// facturaran i amb quina quota.
export interface ResumCategoriaDTO {
    categoriaId: string;
    categoriaTipus: string;
    quotaConfigId: string;
    quotaConfigNom: string;
    preuBase: number;
    // Nombre d'usuaris no administradors als que se'ls generarà un pagament.
    numUsuaris: number;
}

// Resposta de la previsualització de la generació de pagaments per categories.
export interface PagamentsPreviewResponseDTO {
    tipus: QuotaTipus;
    // Combinacions tipus + categoria que no tenen QuotaConfig activa.
    combinacionsFaltants: CombinacioFaltantDTO[];
    // Resum per categoria amb QuotaConfig activa.
    resum: ResumCategoriaDTO[];
}

export interface UpdatePagamentsEstatDTO {
    // Ids concrets dels pagaments a modificar.
    ids?: string[];
    // Filtres: s'apliquen a tots els pagaments que els compleixen (per exemple,
    // tots els que hi ha a la llista filtrada, encara que no estiguin carregats).
    filtres?: PagamentsPaginatsFiltersDTO;
}

export interface DeletePagamentsDTO {
    // Ids concrets dels pagaments a eliminar.
    ids?: string[];
    // Filtres: s'eliminen tots els pagaments que els compleixen.
    filtres?: PagamentsPaginatsFiltersDTO;
}

export interface PagamentResponseDTO {
    id: string;
    preu: number;
    estat: string;
    dataPagament: string | null;
    dataLimit: string;
    motiu: string;
    usuariId: string;
    quotaConfigId: string;
    createdAt: string;
    updatedAt: string;
}

export interface MePagamentResponseDTO {
    preu: number;
    estat: string;
    dataPagament: string | null;
    dataLimit: string;
    motiu: string;
    // Data de creació del pagament: el motiu no la inclou, de manera que s'exposa
    // explícitament perquè el llistat de l'usuari la pugui mostrar.
    createdAt: string;
}

// Estat del pagament. Ha de coincidir amb l'enum TEstat de Prisma.
export type PagamentEstat = 'PENDENT' | 'PAGAT' | 'CANCELAT';

// Filtres aplicables al llistat paginat de pagaments.
// Els filtres no aplicats s'ometen; cada rang de dates és independent
// (es pot filtrar només per l'inici, només pel fi o per tots dos).
export interface PagamentsPaginatsFiltersDTO {
    // Text lliure: es cerca al nom, cognoms i número de soci de l'usuari.
    cerca?: string;
    // Categoria de la QuotaConfig del pagament (Categoria.id).
    categoriaId?: string;
    // Tipus de la quota del pagament.
    tipus?: QuotaTipus;
    // Estat del pagament.
    estat?: PagamentEstat;
    // Preu mínim i màxim del pagament.
    preuMinim?: number;
    preuMaxim?: number;
    // Rang de dates de creació del pagament (AAAA-MM-DD).
    dataCreacioInici?: string;
    dataCreacioFi?: string;
    // Rang de dates de pagament (AAAA-MM-DD): només aplica als pagaments pagats.
    dataPagamentInici?: string;
    dataPagamentFi?: string;
    // Només els pagaments el venciment dels quals ja ha passat (dataLimit anterior
    // a l'inici del dia d'avui).
    vencuts?: boolean;
    // Usuari exacte del pagament (Usuari.id).
    usuariId?: string;
}

// Paràmetres de consulta acceptats per la paginació de pagaments.
export interface PagamentsPaginatsQueryDTO extends PagamentsPaginatsFiltersDTO {
    // Nombre màxim de pagaments per pàgina (1-100).
    limit?: number;
    // Cursor de la pàgina anterior (nextCursor de la resposta anterior).
    cursor?: string;
}

// Pagament amb les dades relacionades que mostra el llistat administratiu.
export interface PagamentListResponseDTO {
    id: string;
    preu: number;
    estat: string;
    dataPagament: string | null;
    dataLimit: string;
    motiu: string;
    usuariId: string;
    // Número de soci de l'usuari del pagament (identificador del club).
    usuariNumeroSoci: string | null;
    // Correu principal de l'usuari del pagament.
    usuariEmail: string;
    // Nom i cognoms de l'usuari (null si no en té).
    usuariNom: string | null;
    quotaConfigId: string;
    // Nom de la quota config assignada al pagament.
    quotaConfigNom: string;
    // Tipus de la quota config (LLICENCIA, ACTIVITAT, COMPETICIO o SOCI).
    quotaConfigTipus: string;
    // Categoria de la quota config del pagament.
    categoriaId: string;
    categoriaTipus: string;
    createdAt: string;
    updatedAt: string;
}

// Resposta paginada de pagaments.
export type PaginatedPagamentsResponseDTO = PaginatedResponseDTO<PagamentListResponseDTO>;

