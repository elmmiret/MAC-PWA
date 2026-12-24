import type { PaginatedResponseDTO } from './pagination.dto.js';
import type { TipusSequencia } from './pagament.dto.js';
import type { QuotaTipus } from './quotaConfig.dto.js';

// Estat d'una remesa SEPA. Ha de coincidir amb l'enum TEstatRemesa de Prisma.
export type RemesaEstat = 'GENERADA' | 'ENVIADA' | 'CONCILIADA' | 'ANULLADA';

export interface RemesaResponseDTO {
    id: string;
    // Identificador únic del fitxer XML (MsgId).
    idMissatge: string;
    // Nom descriptiu de la remesa.
    nom: string;
    // Data sol·licitada de càrrec al banc (AAAA-MM-DD).
    dataCobrament: string;
    estat: RemesaEstat;
    // Suma exacta dels imports dels rebuts inclosos (CtrlSum).
    importTotal: number;
    // Nombre de rebuts inclosos (NbOfTxs).
    nombrePagaments: number;
    // Data en què l'administrador confirma haver pujat el XML al banc.
    enviatEl: string | null;
    // Data en què es concilia el resultat del banc.
    conciliatEl: string | null;
    createdAt: string;
    updatedAt: string;
}

// Filtres per triar els rebuts elegibles d'una remesa.
export interface RemesaFiltresDTO {
    // Ids concrets dels rebuts que entren a la remesa. Si s'ometen, entren tots
    // els rebuts elegibles que compleixin els filtres.
    pagamentIds?: string[];
    // Filtre opcional del període facturat dels rebuts elegibles.
    periodeFacturacio?: string;
    // Filtre opcional del tipus de quota dels rebuts elegibles.
    tipus?: QuotaTipus;
}

// Creació d'una remesa: es selecciona el període facturat i, si s'envien, els ids
// dels rebuts que hi han d'anar (normalment, els que ha retornat la
// previsualització).
export interface CreateRemesaDTO extends RemesaFiltresDTO {
    // Nom descriptiu de la remesa.
    nom: string;
    // Data sol·licitada de càrrec al banc (AAAA-MM-DD).
    dataCobrament: string;
}

// Rebut retornat pel banc dins d'una conciliació.
export interface PagamentRetornatDTO {
    // Id del rebut retornat.
    pagamentId: string;
    // Motiu del retorn (p. ex. «AM04 - Saldo insuficient»).
    motiu?: string;
}

// Conciliació d'una remesa amb devolucions parcials.
export interface ConciliarRemesaDTO {
    // Rebuts que el banc ha retornat. La resta passen a PAGAT.
    pagamentsRetornats: PagamentRetornatDTO[];
}

// Rebut elegible per a una remesa, amb les dades necessàries per al XML.
export interface RemesaPagamentDTO {
    id: string;
    preu: number;
    concepte: string;
    // Referència única del rebut a SEPA (EndToEndId).
    idExtremAExtrem: string;
    // Seqüència de pagament dins de la remesa (SeqTp).
    tipusSequencia: TipusSequencia;
    // Estat del rebut: pot canviar després de la conciliació (p. ex. si el banc
    // el retorna més endavant, la remesa es queda com a conciliada).
    estat: string;
    // Data del retorn bancari (si el rebut s'ha retornat).
    retornatEl: string | null;
    // Motiu del retorn bancari.
    motiuRetorn: string | null;
    // Número de soci de l'usuari del rebut.
    usuariNumeroSoci: string | null;
    // Nom i cognoms de l'usuari del rebut.
    usuariNom: string | null;
    // Correu principal de l'usuari del rebut.
    usuariEmail: string;
    // Nom complet del titular del compte.
    nomTitularCompte: string;
    // DNI/NIE del titular del compte.
    dniTitularCompte: string;
    // IBAN del compte del deutor.
    iban: string;
    // Referència única de l'ordre de domiciliació (MndtId).
    idMandat: string;
    // Data de signatura del mandat (AAAA-MM-DD).
    dataSignaturaMandat: string;
}

// Rebut exclòs d'una remesa, amb el motiu exacte pel qual no hi entra.
export interface RemesaPagamentExclosDTO {
    id: string;
    preu: number;
    concepte: string;
    // Motiu(s) pels quals el rebut no entra a la remesa.
    motius: string[];
    usuariNumeroSoci: string | null;
    usuariNom: string | null;
    usuariEmail: string;
}

// Detall d'una remesa: la remesa i els rebuts que hi ha entrat.
// Detall d'una remesa. Els rebuts no s'inclouen: es demanen a la llista
// paginada de pagaments filtrada per remesa.
export interface RemesaDetallDTO extends RemesaResponseDTO {
}

// Previsualització d'una remesa: quins rebuts hi entren, quins queden fora i per què.
export interface RemesaPreviewResponseDTO {
    // Rebuts que es poden incloure a la remesa.
    pagamentsValids: RemesaPagamentDTO[];
    // Rebuts que s'han d'excloure, amb el motiu.
    pagamentsExclusos: RemesaPagamentExclosDTO[];
    // Suma exacta dels rebuts vàlids (CtrlSum).
    importTotal: number;
    // Nombre de rebuts vàlids (NbOfTxs).
    nombrePagaments: number;
}

// Filtres aplicables al llistat paginat de remeses.
export interface RemesesPaginatsFiltersDTO {
    // Estat de la remesa.
    estat?: RemesaEstat;
    // Text buscat al nom de la remesa o al seu identificador de missatge.
    cerca?: string;
    // Rang de dates de cobrament (AAAA-MM-DD).
    dataCobramentInici?: string;
    dataCobramentFi?: string;
    // Rang de dates de creació de la remesa (AAAA-MM-DD).
    createdAtInici?: string;
    createdAtFi?: string;
    // Rang de dates d'enviament al banc (AAAA-MM-DD).
    enviatElInici?: string;
    enviatElFi?: string;
}

// Paràmetres de consulta acceptats per la paginació de remeses.
export interface RemesesPaginatsQueryDTO extends RemesesPaginatsFiltersDTO {
    limit?: number;
    cursor?: string;
}

// Resposta paginada de remeses.
export type PaginatedRemesesResponseDTO = PaginatedResponseDTO<RemesaResponseDTO>;
