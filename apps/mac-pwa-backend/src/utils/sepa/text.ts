// Neteig del text que surt al fitxer SEPA (SEPA Core admet un alfabet reduït).

// Caràcters que el fitxer SEPA admet: lletres, números, espais i alguns
// signes. La resta s'elimina. El guió s'escapa perquè no s'interpreti com un
// interval de caràcters.
const CARACTERS_NO_ADMESOS = /[^A-Za-z0-9 /\-?:().,'+]/g;

// Signes combinants (accents, diacrítics) que s'eliminen després de
// normalitzar el text a NFD.
const SIGNES_COMBINANTS = /[\u0300-\u036f]/g;

// Espais en blanc (inclou els espais durs).
const ESPAIS = /\s+/g;

/**
 * Neteja un text perquè pugui anar al fitxer SEPA.
 *
 * 1. Normalitza a Unicode NFD i elimina els signes combinants: «à» → «a»,
 *    «ç» → «c», «ñ» → «n», «ü» → «u».
 * 2. Substitueix l'ela geminada («l·l») per «ll» i el punt medi («·») per un
 *    espai.
 * 3. Elimina els caràcters que el fitxer no admet.
 * 4. Col·lapsa els espais, retalla i limita la longitud.
 *
 * L'escapament XML el fa el serialitzador, no aquesta funció.
 */
export function netejarTextSepa(text: string, longitudMaxima: number): string {
    if (!text) return '';

    const senseAccents = text
        .normalize('NFD')
        .replace(SIGNES_COMBINANTS, '')
        .replace(/l·l/g, 'll')
        .replace(/·/g, ' ');

    const netejat = senseAccents
        .replace(CARACTERS_NO_ADMESOS, ' ')
        .replace(ESPAIS, ' ')
        .trim();

    return netejat.slice(0, longitudMaxima).trim();
}
