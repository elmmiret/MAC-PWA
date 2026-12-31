// Normalització i validació de l'IBAN (ISO 13616).

/**
 * Normalitza un IBAN: sense espais i en majúscules.
 * És el format amb què s'emmagatzema i amb què surt al fitxer SEPA.
 */
export function normalizeIban(iban: string): string {
    return iban.replace(/\s+/g, '').toUpperCase();
}

/**
 * Valida un IBAN: format ISO 13616 i checksum MOD 97-10.
 *
 * El format és de 2 lletres del país, 2 dígits de control i entre 10 i 30
 * caràcters alfanumèrics (a Espanya: ES + 22 dígits, 24 caràcters en total).
 * El checksum es calcula movent les quatre primeres posicions al final i
 * convertint les lletres en números (A=10 … Z=35): el residu ha de ser 1.
 */
export function validarIban(iban: string): boolean {
    const value = normalizeIban(iban);

    if (!/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(value)) return false;

    const reordered = value.slice(4) + value.slice(0, 4);

    let remainder = 0;
    for (const character of reordered) {
        const digits = character >= '0' && character <= '9'
            ? character
            : String(character.charCodeAt(0) - 55);

        for (const digit of digits) {
            remainder = (remainder * 10 + Number(digit)) % 97;
        }
    }

    return remainder === 1;
}
