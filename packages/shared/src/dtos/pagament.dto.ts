import type { PaginatedResponseDTO } from './pagination.dto.js';
import type { QuotaTipus } from './quotaConfig.dto.js';

// Mètode de pagament d'un rebut o d'un usuari. Ha de coincidir amb l'enum
// TMetodePagament de Prisma.
export type MetodePagament = 'SEPA' | 'EFECTIU' | 'BIZUM' | 'TRANSFERENCIA';

// Seqüència de pagament dins d'una remesa SEPA (camp SeqTp del fitxer pain.008).
// Ha de coincidir amb l'enum TTipusSequencia de Prisma.
export type TipusSequencia = 'RCUR' | 'OOFF' | 'FRST' | 'FNAL';

export interface CreatePagamentsByCategoriesDTO {
    categoriaIds: string[];
    // Període facturat dels rebuts que es creen, en format AAAA-MM (p. ex. «2026-12»).
    // És obligatori: identifica el cobrament i evita duplicar-lo. Un mateix usuari
    // no pot tenir dos rebuts de la mateixa quota config i període.
    periodeFacturacio: string;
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
    // Nombre d'usuaris que ja tenen un pagament del mateix període (no se'ls
    // generarà un altre).
    numUsuarisJaExistents?: number;
}

// Resposta de la previsualització de la generació de pagaments per categories.
export interface PagamentsPreviewResponseDTO {
    tipus: QuotaTipus;
    // Combinacions tipus + categoria que no tenen QuotaConfig activa.
    combinacionsFaltants: CombinacioFaltantDTO[];
    // Resum per categoria amb QuotaConfig activa.
    resum: ResumCategoriaDTO[];
}

// Resum del resultat de generar pagaments per categories.
export interface GeneracioPagamentsResponseDTO {
    // Nombre de pagaments creats.
    creats: number;
    // Nombre de pagaments que ja existien per al mateix període: no es tornen a crear.
    omesosJaExistents: number;
    // Combinacions tipus + categoria que no tenien quota config activa i, per tant,
    // no s'ha generat cap pagament.
    omesosSenseQuotaActiva: CombinacioFaltantDTO[];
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

// Edició d'un rebut pendent: import i mètode de pagament.
export interface UpdatePagamentDTO {
    // Nou import del rebut (en euros). Ha de ser major que zero.
    preu?: number;
    // Mètode de pagament del rebut.
    metodePagament?: MetodePagament;
}

// Marcar un rebut com a retornat pel banc (devolució).
export interface MarcarRetornatDTO {
    // Motiu del retorn (p. ex. «AM04 - Saldo insuficient»).
    motiu?: string;
}

// Reintent de cobrament d'un rebut retornat.
export interface ReintentarPagamentDTO {
    // Mètode de pagament del rebut nou.
    metodePagament: MetodePagament;
    // Import del rebut nou (per defecte, el de l'original).
    preu?: number;
    // Nota sobre la comissió de devolució: s'afegeix al concepte del rebut nou.
    notaComissio?: string;
    // Cert que el soci ja ha abonat el rebut (per exemple, en mà o Bizum).
    jaPagat?: boolean;
}

export interface PagamentResponseDTO {
    id: string;
    preu: number;
    estat: string;
    dataPagament: string | null;
    dataLimit: string;
    // Text que veu el soci a l'extracte bancari.
    concepte: string;
    // Mètode de pagament del rebut.
    metodePagament: string;
    // Període facturat del rebut.
    periodeFacturacio: string;
    // Número d'intent del període (1 = cobrament original, 2 = reintent).
    numeroIntent: number;
    // Id de la remesa SEPA on ha entrat el rebut (null si encara no n'hi ha cap).
    remesaId: string | null;
    // Referència única del rebut a SEPA (EndToEndId).
    idExtremAExtrem: string | null;
    // Id del rebut original, si aquest és un reintent.
    pagamentReintentatId: string | null;
    usuariId: string;
    quotaConfigId: string;
    createdAt: string;
    updatedAt: string;
}

export interface MePagamentResponseDTO {
    id: string;
    preu: number;
    estat: string;
    dataPagament: string | null;
    dataLimit: string;
    // Text que veu el soci a l'extracte bancari.
    concepte: string;
    // Mètode de pagament del rebut.
    metodePagament: string;
    // Període facturat del rebut.
    periodeFacturacio: string;
    // Data de creació del pagament: el concepte no la inclou, de manera que s'exposa
    // explícitament perquè el llistat de l'usuari la pugui mostrar.
    createdAt: string;
}

// Estat del pagament. Ha de coincidir amb l'enum TEstat de Prisma.
export type PagamentEstat = 'PENDENT' | 'EN_REMESA' | 'PAGAT' | 'RETORNAT' | 'ANULLAT';

// Filtres aplicables al llistat paginat de pagaments.
// Els filtres no aplicats s'ometen; cada rang de dates és independent
// (es pot filtrar només per l'inici, només pel fi o per tots dos).
export interface PagamentsPaginatsFiltersDTO {
    // Text lliure: es cerca al nom i als cognoms de l'usuari.
    cerca?: string;
    // Número de soci exacte de l'usuari del pagament: tota la cadena ha de
    // coincidir amb el número, de manera que «2» no correspon al «12» ni al «22».
    numeroSoci?: string;
    // Referència SEPA del rebut (EndToEndId): el banc la retorna quan un rebut
    // és retornat, i és la forma més ràpida de trobar-lo.
    referencia?: string;
    // Categoria de la QuotaConfig del pagament (Categoria.id).
    categoriaId?: string;
    // Tipus de la quota del pagament.
    tipus?: QuotaTipus;
    // Estat del pagament.
    estat?: PagamentEstat;
    // Mètode de pagament del rebut.
    metodePagament?: MetodePagament;
    // Període facturat del rebut, en format AAAA-MM (p. ex. «2026-12»).
    periodeFacturacio?: string;
    // Remesa SEPA on ha entrat el rebut (Remesa.id).
    remesaId?: string;
    // Nom de la remesa on ha entrat el rebut (Remesa.nom): coincidència parcial,
    // de manera que escriure «Desembre» troba la remesa «Mensualitat Desembre 2026».
    remesaNom?: string;
    // Preu mínim i màxim del pagament.
    preuMinim?: number;
    preuMaxim?: number;
    // Rang de dates de creació del pagament (AAAA-MM-DD).
    dataCreacioInici?: string;
    dataCreacioFi?: string;
    // Rang de dates de pagament (AAAA-MM-DD): només aplica als pagaments pagats.
    dataPagamentInici?: string;
    dataPagamentFi?: string;
    // Rang de dates de venciment del rebut (AAAA-MM-DD).
    dataLimitInici?: string;
    dataLimitFi?: string;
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
    // Text que veu el soci a l'extracte bancari.
    concepte: string;
    // Mètode de pagament del rebut.
    metodePagament: string;
    // Seqüència de pagament dins de la remesa SEPA (SeqTp).
    tipusSequencia: string;
    // Període facturat del rebut.
    periodeFacturacio: string;
    // Número d'intent del període (1 = cobrament original, 2 = reintent).
    numeroIntent: number;
    // Referència única del rebut a SEPA (EndToEndId).
    idExtremAExtrem: string | null;
    // Id de la remesa SEPA on ha entrat el rebut (null si encara no n'hi ha cap).
    remesaId: string | null;
    // Nom de la remesa SEPA on ha entrat el rebut.
    remesaNom: string | null;
    // Id del rebut original, si aquest és un reintent.
    pagamentReintentatId: string | null;
    // Data del retorn bancari (si el rebut s'ha retornat).
    retornatEl: string | null;
    // Motiu del retorn bancari.
    motiuRetorn: string | null;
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

// Un reintent de cobrament d'un rebut (una fila nova que apunta al rebut original).
export interface PagamentReintentDTO {
    id: string;
    estat: string;
    preu: number;
    // Número d'intent del període (2 = primer reintent).
    numeroIntent: number;
    dataLimit: string;
    dataPagament: string | null;
    // Referència única del rebut a SEPA (EndToEndId).
    idExtremAExtrem: string | null;
    createdAt: string;
}

// Detall complet d'un rebut: tota la informació que necessita l'administrador
// per decidir què fer amb el pagament (marcar-lo pagat, cancel·lar-lo, reintentar-lo
// o deixar-lo pendent).
export interface PagamentDetallDTO {
    id: string;
    preu: number;
    estat: string;
    dataPagament: string | null;
    dataLimit: string;
    // Text que veu el soci a l'extracte bancari.
    concepte: string;
    // Mètode de pagament del rebut.
    metodePagament: string;
    // Seqüència de pagament dins de la remesa SEPA (SeqTp).
    tipusSequencia: string;
    // Període facturat del rebut.
    periodeFacturacio: string;
    // Número d'intent del període (1 = cobrament original, 2 = reintent).
    numeroIntent: number;
    // Referència única del rebut a SEPA (EndToEndId).
    idExtremAExtrem: string | null;
    // Id de la remesa SEPA on ha entrat el rebut.
    remesaId: string | null;
    // Nom de la remesa SEPA on ha entrat el rebut.
    remesaNom: string | null;
    // MsgId de la remesa (l'identificador del fitxer XML).
    remesaIdMissatge: string | null;
    // Estat de la remesa SEPA on ha entrat el rebut.
    remesaEstat: string | null;
    // Id del rebut original, si aquest és un reintent.
    pagamentReintentatId: string | null;
    // Data del retorn bancari (si el rebut s'ha retornat).
    retornatEl: string | null;
    // Motiu del retorn bancari.
    motiuRetorn: string | null;
    usuariId: string;
    // Número de soci de l'usuari del pagament (identificador del club).
    usuariNumeroSoci: string | null;
    // Correu principal de l'usuari del pagament.
    usuariEmail: string;
    // Nom i cognoms de l'usuari.
    usuariNom: string | null;
    // IBAN de l'usuari (per decidir si el rebut es pot cobrar per domiciliació).
    usuariIban: string | null;
    // Nom del titular del compte de l'usuari.
    usuariNomTitularCompte: string | null;
    // DNI/NIE del titular del compte de l'usuari.
    usuariDniTitularCompte: string | null;
    // Mètode de pagament per defecte de l'usuari.
    usuariMetodePagamentDefecte: string;
    quotaConfigId: string;
    // Nom de la quota config assignada al pagament.
    quotaConfigNom: string;
    // Tipus de la quota config.
    quotaConfigTipus: string;
    // Preu base de la quota config.
    quotaConfigPreuBase: number;
    categoriaId: string;
    categoriaTipus: string;
    // Els reintents d'aquest rebut (la cadena de cobrament).
    reintents: PagamentReintentDTO[];
    createdAt: string;
    updatedAt: string;
}

// Resposta paginada de pagaments.
export type PaginatedPagamentsResponseDTO = PaginatedResponseDTO<PagamentListResponseDTO>;

// Resposta paginada dels pagaments de l'usuari autenticat («els meus pagaments»).
export type PaginatedMePagamentsResponseDTO = PaginatedResponseDTO<MePagamentResponseDTO>;
