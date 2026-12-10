import type { CombinacioFaltantDTO } from 'shared';

// Error de domini per a cursors de paginació que ja no existeixen
// (p. ex. si el correu de l'usuari ha canviat entre pàgines).
export class InvalidCursorError extends Error {
    constructor(message = "El cursor ja no és vàlid. Torna a carregar la llista des del principi.") {
        super(message);
        this.name = 'InvalidCursorError';
    }
}

// Error de domini per a filtres de consulta invàlids (es tradueix a HTTP 400).
export class InvalidFilterError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'InvalidFilterError';
    }
}

// Error de domini per a recursos que no existeixen (es tradueix a HTTP 404).
export class NotFoundError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'NotFoundError';
    }
}

// Error de domini per a les combinacions tipus de quota + categoria que no tenen
// cap QuotaConfig activa. Les combinacions que falten s'acompanyen al costat del
// missatge, perquè el client les pugui mostrar totes d'un cop.
export class MissingQuotaConfigsError extends Error {
    combinacionsFaltants: CombinacioFaltantDTO[];

    constructor(combinacionsFaltants: CombinacioFaltantDTO[], message: string) {
        super(message);
        this.name = 'MissingQuotaConfigsError';
        this.combinacionsFaltants = combinacionsFaltants;
    }
}
