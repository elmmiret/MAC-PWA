import {
    MAX_CONCEPTE_LENGTH,
    MAX_NOM_LENGTH,
    PAIN_008_NAMESPACE,
    SEPA_CREDITOR_SCHEME,
    SEPA_CURRENCY,
    SEPA_DEBTOR_ID_SCHEME,
    SEPA_LOCAL_INSTRUMENT,
    SEPA_PAYMENT_METHOD,
    SEPA_SERVICE_LEVEL,
    XSI_NAMESPACE,
} from '../../config/sepa.js';
import { formatAmount, sumCents } from './amount.js';
import { buildPmtInfId } from './identifiers.js';
import { netejarTextSepa } from './text.js';
import { renderDocument, type XmlNode } from './xml.js';

// Dades del creditor SEPA del club (ConfiguracioClub).
export interface RemesaClub {
    nomPresentador: string;
    idPresentador: string;
    nomCreditor: string;
    paisCreditor: string;
    adrecaCreditor: string;
    ibanCreditor: string;
    bicCreditor: string;
    idCreditorSepa: string;
    nomCreditorFinal: string;
    idCreditorFinal: string;
    apuntamentAgrupat: boolean;
}

// Dades del deutor d'un rebut (l'usuari i el seu compte).
export interface RemesaPagament {
    id: string;
    preu: number;
    concepte: string;
    // Referència única del rebut (EndToEndId).
    idExtremAExtrem: string;
    // Seqüència de pagament dins de la remesa (SeqTp).
    tipusSequencia: string;
    // Nom complet del titular del compte.
    nomTitularCompte: string;
    // DNI/NIE/NIF del titular del compte.
    nifTitularCompte: string;
    // IBAN del compte del deutor.
    iban: string;
    // Referència única de l'ordre de domiciliació (MndtId).
    idMandat: string;
    // Data de signatura del mandat (AAAA-MM-DD).
    dataSignaturaMandat: string;
}

// Totes les dades que necessita el fitxer XML d'una remesa.
export interface RemesaDocument {
    // Identificador del missatge (MsgId).
    idMissatge: string;
    // Nombre de rebuts (NbOfTxs).
    nombrePagaments: number;
    // Suma dels imports (CtrlSum).
    importTotal: number;
    // Data de cobrament (ReqdColltnDt, AAAA-MM-DD).
    dataCobrament: string;
    // Data i hora de creació del fitxer (CreDtTm, AAAA-MM-DDTHH:mm:ss).
    creDtTm: string;
    // Els rebuts de la remesa.
    pagaments: RemesaPagament[];
    // Les dades del creditor.
    club: RemesaClub;
}

// Element auxiliar: un element amb text.
function element(name: string, text: string): XmlNode {
    return { name, text };
}

// Element auxiliar: un element amb fills.
function elementWith(name: string, children: XmlNode[]): XmlNode {
    return { name, children };
}

/**
 * Construeix el document XML SEPA Core (pain.008.001.02) d'una remesa.
 *
 * Hi ha un bloc <PmtInf> per cada seqüència de pagament diferent de la remesa
 * (normalment només RCUR) i un bloc <DrctDbtTxInf> per cada rebut.
 */
export function buildPain008(dades: RemesaDocument): string {
    const { club, pagaments } = dades;

    const grups = agruparPerSequencia(pagaments);

    const capcalera: XmlNode = elementWith('GrpHdr', [
        element('MsgId', dades.idMissatge),
        element('CreDtTm', dades.creDtTm),
        element('NbOfTxs', String(dades.nombrePagaments)),
        element('CtrlSum', formatAmount(dades.importTotal)),
        elementWith('InitgPty', [
            element('Nm', netejarTextSepa(club.nomPresentador, MAX_NOM_LENGTH)),
            elementWith('Id', [
                elementWith('PrvtId', [
                    elementWith('Othr', [
                        element('Id', club.idPresentador),
                    ]),
                ]),
            ]),
        ]),
    ]);

    const blocsPmtInf = grups.map((grup) => buildPmtInf(grup, dades));

    const root: XmlNode = elementWith('Document', [
        elementWith('CstmrDrctDbtInitn', [capcalera, ...blocsPmtInf]),
    ]);

    return renderDocument(root, PAIN_008_NAMESPACE, XSI_NAMESPACE);
}

// Un grup de rebuts que comparteixen la mateixa seqüència de pagament.
type GrupPagaments = {
    tipusSequencia: string;
    pagaments: RemesaPagament[];
};

// Agrupa els rebuts per seqüència, conservant l'ordre en què apareixen.
function agruparPerSequencia(pagaments: RemesaPagament[]): GrupPagaments[] {
    const grups: GrupPagaments[] = [];

    for (const pagament of pagaments) {
        const grup = grups.find((grupActual) => grupActual.tipusSequencia === pagament.tipusSequencia);

        if (grup) {
            grup.pagaments.push(pagament);
        } else {
            grups.push({ tipusSequencia: pagament.tipusSequencia, pagaments: [pagament] });
        }
    }

    return grups;
}

// Construeix el bloc <PmtInf> d'un grup de rebuts.
function buildPmtInf(grup: GrupPagaments, dades: RemesaDocument): XmlNode {
    const { club } = dades;

    const rebuts = grup.pagaments.map((pagament) => buildDrctDbtTxInf(pagament));

    return elementWith('PmtInf', [
        element('PmtInfId', buildPmtInfId(dades.idMissatge, grup.tipusSequencia)),
        element('PmtMtd', SEPA_PAYMENT_METHOD),
        element('BtchBookg', club.apuntamentAgrupat ? 'true' : 'false'),
        elementWith('PmtTpInf', [
            elementWith('SvcLvl', [element('Cd', SEPA_SERVICE_LEVEL)]),
            elementWith('LclInstrm', [element('Cd', SEPA_LOCAL_INSTRUMENT)]),
            element('SeqTp', grup.tipusSequencia),
        ]),
        element('ReqdColltnDt', dades.dataCobrament),
        elementWith('Cdtr', [
            element('Nm', netejarTextSepa(club.nomCreditor, MAX_NOM_LENGTH)),
            elementWith('PstlAdr', [
                element('Ctry', club.paisCreditor),
                element('AdrLine', netejarTextSepa(club.adrecaCreditor, MAX_NOM_LENGTH)),
            ]),
        ]),
        elementWith('CdtrAcct', [
            elementWith('Id', [element('IBAN', club.ibanCreditor)]),
        ]),
        elementWith('CdtrAgt', [
            elementWith('FinInstnId', [element('BIC', club.bicCreditor)]),
        ]),
        elementWith('UltmtCdtr', [
            element('Nm', netejarTextSepa(club.nomCreditorFinal, MAX_NOM_LENGTH)),
            elementWith('Id', [
                elementWith('OrgId', [
                    elementWith('Othr', [
                        element('Id', club.idCreditorFinal),
                    ]),
                ]),
            ]),
        ]),
        elementWith('CdtrSchmeId', [
            elementWith('Id', [
                elementWith('PrvtId', [
                    elementWith('Othr', [
                        element('Id', club.idCreditorSepa),
                        elementWith('SchmeNm', [element('Prtry', SEPA_CREDITOR_SCHEME)]),
                    ]),
                ]),
            ]),
        ]),
        ...rebuts,
    ]);
}

// Construeix el bloc <DrctDbtTxInf> d'un rebut.
function buildDrctDbtTxInf(pagament: RemesaPagament): XmlNode {
    return elementWith('DrctDbtTxInf', [
        elementWith('PmtId', [
            element('EndToEndId', pagament.idExtremAExtrem),
        ]),
        {
            name: 'InstdAmt',
            attributes: { Ccy: SEPA_CURRENCY },
            text: formatAmount(pagament.preu),
        },
        elementWith('DrctDbtTx', [
            elementWith('MndtRltdInf', [
                element('MndtId', pagament.idMandat),
                element('DtOfSgntr', pagament.dataSignaturaMandat),
            ]),
        ]),
        // L'agent del deutor no el coneixem: el banc el dedueix de l'IBAN.
        elementWith('DbtrAgt', [elementWith('FinInstnId', [])]),
        elementWith('Dbtr', [
            element('Nm', netejarTextSepa(pagament.nomTitularCompte, MAX_NOM_LENGTH)),
            elementWith('Id', [
                elementWith('PrvtId', [
                    elementWith('Othr', [
                        element('Id', pagament.nifTitularCompte),
                        element('Issr', SEPA_DEBTOR_ID_SCHEME),
                    ]),
                ]),
            ]),
        ]),
        elementWith('DbtrAcct', [
            elementWith('Id', [element('IBAN', pagament.iban)]),
        ]),
        elementWith('RmtInf', [
            element('Ustrd', netejarTextSepa(pagament.concepte, MAX_CONCEPTE_LENGTH)),
        ]),
    ]);
}

/**
 * Suma dels imports d'una remesa, en euros. És el CtrlSum del document.
 */
export function calcularImportTotal(pagaments: RemesaPagament[]): number {
    return sumCents(pagaments.map((pagament) => pagament.preu)) / 100;
}
