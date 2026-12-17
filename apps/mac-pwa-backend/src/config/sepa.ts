// Constants del format SEPA Core (pain.008.001.02) i dels identificadors que hi
// intervenen. Els longituds són els que fixa l'estàndard: MsgId, PmtInfId, MndtId
// i EndToEndId no poden passar de 35 caràcters.

// Longitud màxima dels identificadors de la remesa (MsgId, PmtInfId, MndtId, EndToEndId).
export const MAX_SEPA_ID_LENGTH = 35;

// Longitud màxima de l'IBAN (34 caràcters).
export const MAX_IBAN_LENGTH = 34;

// Longitud màxima del NIF/NIE del titular del compte.
export const MAX_NIF_LENGTH = 20;

// Longitud màxima del BIC/SWIFT del banc.
export const MAX_BIC_LENGTH = 11;

// Longitud màxima del nom del titular del compte i del creditor.
export const MAX_NOM_LENGTH = 70;

// Longitud màxima del concepte del rebut (RmtInf/Ustrd).
export const MAX_CONCEPTE_LENGTH = 140;

// Longitud màxima del nom descriptiu de la remesa.
export const MAX_REMESA_NOM_LENGTH = 120;

// Longitud màxima del període facturat d'un rebut (p. ex. «2026-12»).
export const MAX_PERIODE_LENGTH = 20;

// Prefixos dels identificadors derivats de l'UUID del pagament.
export const END_TO_END_PREFIX = 'PAG';
export const MSG_ID_PREFIX = 'REM';
export const MNDT_ID_PREFIX = 'MND-';

// Espai de noms del document SEPA Core (pain.008.001.02).
export const PAIN_008_NAMESPACE = 'urn:iso:std:iso:20022:tech:xsd:pain.008.001.02';

// Espai de noms de l'esquema XML (per a l'atribut xmlns:xsi).
export const XSI_NAMESPACE = 'http://www.w3.org/2001/XMLSchema-instance';

// Mètode de pagament del fitxer SEPA (PmtMtd).
export const SEPA_PAYMENT_METHOD = 'DD';

// Nivell de servei (SvcLvl/Cd) i instrument local (LclInstrm/Cd) de SEPA Core.
export const SEPA_SERVICE_LEVEL = 'SEPA';
export const SEPA_LOCAL_INSTRUMENT = 'CORE';

// Divisa dels imports del fitxer SEPA.
export const SEPA_CURRENCY = 'EUR';

// Esquema d'identificació del deutor (Dbtr/Id/PrvtId/Othr/Issr).
export const SEPA_DEBTOR_ID_SCHEME = 'NIF';

// Esquema del creditor (CdtrSchmeId/Id/PrvtId/Othr/SchmeNm/Prtry).
export const SEPA_CREDITOR_SCHEME = 'SEPA';
