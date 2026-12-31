import { TProva } from '@prisma/client';

/**
 * Nucli de les marques dels rankings.
 *
 * La marca es desa sempre en el seu valor canònic, que depèn del tipus de la
 * prova del ranking:
 *
 * - `CURSES_PISTA` i `CURSES_FORA_PISTA`: centisegundos (1'23"45 -> 8345)
 * - `SALTS` i `LLANÇAMENTS`: centímetres (2,35 m -> 235)
 * - `COMBINADES`: punts (3500 -> 3500)
 *
 * L'usuari escriu la marca amb el format del tipus (temps, distància o punts)
 * i el servei el tradueix al valor canònic. Com que el valor canònic és un
 * enter, l'ordenació dels atletes es pot fer a la base de dades.
 */

const TIPUS_CURSES: readonly TProva[] = ['CURSES_PISTA', 'CURSES_FORA_PISTA'];

export function esCurses(tipus: TProva): boolean {
    return TIPUS_CURSES.includes(tipus);
}

export function esDistancia(tipus: TProva): boolean {
    return tipus === 'SALTS' || tipus === 'LLANÇAMENTS';
}

// Unitat de la marca (buida en les curses: el temps ja és evident).
export function unitatMarca(tipus: TProva): string {
    if (esCurses(tipus)) return '';
    if (esDistancia(tipus)) return 'm';
    return 'p';
}

// Exemple del format esperat (per als missatges d'error i les ajudes).
export function formatEsperat(tipus: TProva): string {
    if (esCurses(tipus)) return `1'23"45`;
    if (esDistancia(tipus)) return '2,35';
    return '3500';
}

// Temps: minuts (') segons (") i centèsimes. També s'accepten el dos punts
// com a separador de minuts i el punt o la coma com a separador de centèsimes.
const RE_CURSES = /^(?:(\d{1,3})\s*['′:]\s*)?(\d{1,2})\s*(?:["″’]\s*(\d{1,2})|[\.,](\d{1,2}))?$/;

// Distància: metres amb com a molt dos decimals (2,35 -> 235 cm).
const RE_DISTANCIA = /^(\d{1,3})(?:[\.,](\d{1,2}))?$/;

// Punts: nombre enter (3500 -> 3500 punts).
const RE_PUNTS = /^\d{1,6}$/;

/**
 * Tradueix la marca escrita per l'usuari al valor canònic del tipus.
 * Lancia un error amb el format esperat si el valor no és correcte.
 */
export function parseMarca(tipus: TProva, valor: string): number {
    const net = (valor ?? '').trim();
    if (!net) {
        throw new Error('La marca és obligatòria.');
    }

    if (esCurses(tipus)) return parseMarcaCurses(net);
    if (esDistancia(tipus)) return parseMarcaDistancia(net);
    return parseMarcaPunts(net);
}

function parseMarcaCurses(valor: string): number {
    const coincideix = RE_CURSES.exec(valor);
    if (!coincideix) {
        throw new Error(
            `La marca no té un format vàlid. El temps s'escriu amb minuts, segons i centèsimes (${formatEsperat('CURSES_PISTA')}).`,
        );
    }

    const minuts = coincideix[1] ? Number(coincideix[1]) : 0;
    const segons = Number(coincideix[2]);
    const centesimes = coincideix[3] !== undefined ? Number(coincideix[3]) : Number(coincideix[4] ?? 0);

    if (segons > 59) {
        throw new Error('Els segons de la marca han de ser com a molt 59.');
    }
    if (centesimes > 99) {
        throw new Error('Les centèsimes de la marca han de ser com a molt 99.');
    }

    return minuts * 6000 + segons * 100 + centesimes;
}

function parseMarcaDistancia(valor: string): number {
    // Es tolera la unitat al final ("2,35 m").
    const net = valor.replace(/\s*m(etres)?\.?$/i, '').trim();

    const coincideix = RE_DISTANCIA.exec(net);
    if (!coincideix) {
        throw new Error(
            `La marca no té un format vàlid. La distància s'escriu en metres amb com a molt dos decimals (${formatEsperat('SALTS')}).`,
        );
    }

    const metres = Number(coincideix[1]);
    const centimetres = coincideix[2] ? Number(coincideix[2].padEnd(2, '0')) : 0;

    return metres * 100 + centimetres;
}

function parseMarcaPunts(valor: string): number {
    // Es tolera la unitat al final ("3500 p").
    const net = valor.replace(/\s*(p|pts|punts)\.?$/i, '').trim();

    if (!RE_PUNTS.test(net)) {
        throw new Error(
            `La marca no té un format vàlid. Els punts s'escriuen amb un nombre enter (${formatEsperat('COMBINADES')}).`,
        );
    }

    return Number(net);
}

/**
 * Escriu el valor canònic amb el format del tipus (el que veu l'usuari).
 */
export function formatMarca(tipus: TProva, marca: number): string {
    const total = Math.max(0, Math.round(marca));

    if (esCurses(tipus)) {
        const minuts = Math.floor(total / 6000);
        const segons = Math.floor((total % 6000) / 100);
        const centesimes = total % 100;
        const segonsText = String(segons).padStart(2, '0');
        const centesimesText = String(centesimes).padStart(2, '0');
        return minuts > 0
            ? `${minuts}'${segonsText}"${centesimesText}`
            : `${segonsText}"${centesimesText}`;
    }

    if (esDistancia(tipus)) {
        const metres = Math.floor(total / 100);
        const centimetres = String(total % 100).padStart(2, '0');
        return `${metres},${centimetres}`;
    }

    return String(total);
}

/**
 * Direcció de l'ordenació de les marques: a les curses el millor temps és el
 * més petit, a la resta el millor resultat és el més gran.
 */
export function direccioOrden(tipus: TProva): 'asc' | 'desc' {
    return esCurses(tipus) ? 'asc' : 'desc';
}
