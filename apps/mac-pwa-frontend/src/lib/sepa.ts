import type { MetodePagament, TipusSequencia } from 'shared';

// Mètodes de pagament d'un usuari (han de coincidir amb l'enum TMetodePagament
// de Prisma). El paquet `shared` només exporta tipus, així que el frontend té la
// seva pròpia còpia, igual que fa amb les etiquetes dels tipus de quota.
export const METODE_PAGAMENT: readonly MetodePagament[] = ['SEPA', 'EFECTIU', 'BIZUM', 'TRANSFERENCIA'];

export const METODE_PAGAMENT_LABELS: Record<MetodePagament, string> = {
  SEPA: 'Domiciliació SEPA',
  EFECTIU: 'Efectiu',
  BIZUM: 'Bizum',
  TRANSFERENCIA: 'Transferència',
};

// Seqüències de pagament dins d'una remesa SEPA (camp SeqTp del fitxer pain.008).
export const TIPUS_SEQUENCIA: readonly TipusSequencia[] = ['RCUR', 'OOFF', 'FRST', 'FNAL'];

export const TIPUS_SEQUENCIA_LABELS: Record<TipusSequencia, string> = {
  RCUR: 'Recurrent (RCUR)',
  OOFF: 'Puntual (OOFF)',
  FRST: 'Primera (FRST)',
  FNAL: 'Final (FNAL)',
};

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

// Lletres de control del DNI i del NIE, en l'ordre del residu módulo 23.
const CONTROL_LETTERS = 'TRWAGMYFPDXBNJZSQVHLCKE';

// Els prefixes del NIE es converteixen en el seu número (X=0, Y=1, Z=2).
const NIE_PREFIXES: Record<string, string> = { X: '0', Y: '1', Z: '2' };

/**
 * Valida un NIF: DNI (8 dígits + lletra), NIE (X/Y/Z + 7 dígits + lletra) o
 * NIF d'entitat (1 lletra + 7 dígits + control).
 */
export function validarNif(nif: string): boolean {
  const value = nif.replace(/\s+/g, '').toUpperCase();

  // DNI: 8 dígits i una lletra de control.
  if (/^\d{8}[A-Z]$/.test(value)) {
    return CONTROL_LETTERS[Number(value.slice(0, 8)) % 23] === value[8];
  }

  // NIE: X, Y o Z, 7 dígits i una lletra de control.
  if (/^[XYZ]\d{7}[A-Z]$/.test(value)) {
    const prefix = NIE_PREFIXES[value[0] ?? ''] ?? '';
    const digits = prefix + value.slice(1, 8);
    return CONTROL_LETTERS[Number(digits) % 23] === value[8];
  }

  // NIF d'entitat: una lletra, 7 dígits i el control.
  if (/^[A-Z]\d{7}[0-9]$/.test(value)) {
    return validarNifEntitat(value);
  }

  return false;
}

// Control del NIF d'entitat: les xifres en posició imparell (1, 3, 5 i 7) es
// multipliquen per 2 (el 9 es queda en 9) i les altres s'afegeixen directament.
// El control és el que fa 10 - (suma módulo 10), i si el resultat és 10, el
// control és la lletra «J».
function validarNifEntitat(value: string): boolean {
  const digits = value.slice(1, 8);

  let suma = 0;
  for (let index = 0; index < digits.length; index++) {
    const digit = Number(digits[index]);

    if (index % 2 === 0) {
      const doubled = digit * 2;
      suma += doubled > 9 ? doubled - 9 : doubled;
    } else {
      suma += digit;
    }
  }

  const control = 10 - (suma % 10);

  if (control === 10) return value[8] === 'J';
  return value[8] === String(control);
}
