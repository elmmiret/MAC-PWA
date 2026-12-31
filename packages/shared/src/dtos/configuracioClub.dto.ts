// Configuració SEPA del club (creditor): un únic registre.
export interface ConfiguracioClubResponseDTO {
    id: string;
    // Nom del presentador de la remesa (GrpHdr/InitgPty/Nm).
    nomPresentador: string;
    // Identificador del presentador (GrpHdr/InitgPty/Id/PrvtId/Othr/Id).
    idPresentador: string;
    // Raó social del club (PmtInf/Cdtr/Nm).
    nomCreditor: string;
    // Codi ISO del país del club (Cdtr/PstlAdr/Ctry).
    paisCreditor: string;
    // Adreça postal del club (Cdtr/PstlAdr/AdrLine).
    adrecaCreditor: string;
    // IBAN del compte bancari del club (CdtrAcct/Id/IBAN).
    ibanCreditor: string;
    // BIC/SWIFT del banc del club (CdtrAgt/FinInstnId/BIC).
    bicCreditor: string;
    // Identificador de creditor SEPA (CdtrSchmeId).
    idCreditorSepa: string;
    // Nom del creditor final (PmtInf/UltmtCdtr/Nm).
    nomCreditorFinal: string;
    // Identificador del creditor final (PmtInf/UltmtCdtr/Id/OrgId/Othr/Id).
    idCreditorFinal: string;
    // Valor de BtchBookg: false deixa els rebuts desglossats al compte.
    apuntamentAgrupat: boolean;
    // URL del logotip del club (al Storage de Firebase). Pot ser null.
    logotip: string | null;
    createdAt: string;
    updatedAt: string;
}

// Edició de la configuració SEPA del club.
export interface UpdateConfiguracioClubDTO {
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
    // URL del logotip del club. Opcional: si no s'envia, el logotip no canvia;
    // si s'envia buit, el logotip s'esborra.
    logotip?: string | null;
}

// El logotip del club: el mostra el sidebar a tots els usuaris.
export interface LogotipClubResponseDTO {
    // URL del logotip (pot ser null si el club encara no en té).
    logotip: string | null;
}
