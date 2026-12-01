// Error de domini per a cursors de paginació que ja no existeixen
// (p. ex. si el correu de l'usuari ha canviat entre pàgines).
export class InvalidCursorError extends Error {
    constructor(message = "El cursor ja no és vàlid. Torna a carregar la llista des del principi.") {
        super(message);
        this.name = 'InvalidCursorError';
    }
}
