// Validació del NIF del titular del compte: DNI, NIE o NIF d'entitat (CIF).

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
