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
