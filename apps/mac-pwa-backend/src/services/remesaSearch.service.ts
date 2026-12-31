import { RemesaRepository } from '../repositories/remesa.repository.js';
import { normalitzarText } from '../utils/text.js';

// Nombre màxim de paraules que es tenen en compte a la cerca.
const MAX_SEARCH_TOKENS = 10;

/**
 * Cerca de remeses insensible als accents i a les majúscules.
 *
 * La base de dades no ho pot fer: el mode «insensitive» de Prisma (ILIKE) és
 * insensible a les majúscules però NO als accents, de manera que «Llicencia»
 * no trobaria mai «Llicència». Aquí es carrega el nom de les remeses (la taula
 * és molt petita), es normalitza el text i es calcula el conjunt de remeses
 * que coincideixen. El servei que llegeix-les ja filtra després per aquests
 * identificadors.
 */
export class RemesaSearchService {
    private remesaRepository: RemesaRepository;

    constructor() {
        this.remesaRepository = new RemesaRepository();
    }

    /**
     * Ids de les remeses el nom de les quals conté el text cercat.
     *
     * El text es busca de parcial (pot ser una part del nom), sense tenir en
     * compte els accents ni les majúscules.
     */
    async idsAmbNom(nom: string): Promise<string[]> {
        const cercat = normalitzarText(nom);
        if (!cercat) return [];

        const remeses = await this.remesaRepository.findAllPerfil();

        return remeses
            .filter((remesa) => normalitzarText(remesa.nom).includes(cercat))
            .map((remesa) => remesa.id);
    }

    /**
     * Ids de les remeses que coincideixen amb la cerca.
     *
     * Totes les paraules han d'aparèixer (AND entre paraules) i cada paraula
     * pot aparèixer al nom o a l'identificador del missatge (OR entre camps),
     * sense tenir en compte els accents ni les majúscules.
     */
    async idsAmbCerca(cerca: string): Promise<string[]> {
        const tokens = cerca
            .split(/\s+/)
            .filter(Boolean)
            .slice(0, MAX_SEARCH_TOKENS)
            .map(normalitzarText);

        if (tokens.length === 0) return [];

        const remeses = await this.remesaRepository.findAllPerfil();

        return remeses
            .filter((remesa) => {
                const nom = normalitzarText(remesa.nom);
                const idMissatge = normalitzarText(remesa.idMissatge);
                return tokens.every((token) => nom.includes(token) || idMissatge.includes(token));
            })
            .map((remesa) => remesa.id);
    }
}
