/**
 * Normalitza un text per poder-lo comparar sense accents ni diferència de
 * majúscules: «Llicència» i «Llicencia» es converteixen en el mateix text.
 *
 * Cal perquè la base de dades no ho pot fer: el mode «insensitive» de Prisma
 * (ILIKE) és insensible a les majúscules però NO als accents, de manera que
 * «Llicencia» no trobaria mai «Llicència».
 *
 * L'ela geminada («L·l») es tracta com «ll» i el punt mig («·») com un
 * separador, tal com fa el netejador de text SEPA.
 */
export function normalitzarText(text: string): string {
    return text
        .normalize('NFD')
        // Es treuen els diacrítics: NFD deixa les marques combinants
        // (U+0300–U+036F) i aquí s'eliminen.
        .replace(/[\u0300-\u036f]/g, '')
        // L'ela geminada («L·l») és «ll».
        .replace(/l·l/gi, 'll')
        // El punt mig és un separador.
        .replace(/·/g, ' ')
        .toLowerCase()
        // Els espais repetits es redueixen a un de sol: dos textos que només
        // es diferencien en el nombre d'espais han de comparar-se iguals.
        .replace(/\s+/g, ' ')
        .trim();
}
