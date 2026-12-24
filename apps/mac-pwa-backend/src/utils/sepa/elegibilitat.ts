import { todayInAppTimeZone } from '../zoned-date.js';
import { normalizeIban, validarIban } from './iban.js';
import { validarNif } from './nif.js';

// Motius pels quals un rebut no pot entrar en una remesa SEPA. Els textos els
// mostra l'administrador a la previsualització, de manera que estan centralitzats
// aquí perquè el backend i el frontend parlin el mateix idioma.
export const MOTIUS_EXCLUSIO = {
    senseIban: 'Falta l’IBAN del titular del compte.',
    ibanInvalida: 'L’IBAN del titular del compte no és vàlid.',
    senseTitular: 'Falta el nom del titular del compte.',
    senseDni: 'Falta el DNI/NIE del titular del compte.',
    dniInvalid: 'El DNI/NIE del titular del compte no és vàlid.',
    senseMandat: 'Falta el número de mandat.',
    senseDataSignatura: 'Falta la data de signatura del mandat.',
    dataSignaturaFutura: 'La data de signatura del mandat és futura.',
    importInvalida: 'L’import del rebut no és un número major que zero.',
    senseReferencia: 'El rebut no té referència SEPA (EndToEndId).',
    jaEnRemesa: 'El rebut ja pertany a una remesa.',
    estatNoPendent: 'El rebut no està pendent.',
    metodeNoSepa: 'El rebut no es cobra per domiciliació SEPA.',
} as const;

// Dades bancàries de l'usuari que es necessiten per a domiciliació SEPA.
export interface DadesBancaries {
    iban: string | null;
    nomTitularCompte: string | null;
    dniTitularCompte: string | null;
    idMandat: string | null;
    dataSignaturaMandat: Date | null;
}

/**
 * Motius pels quals un rebut no pot entrar en una remesa SEPA.
 *
 * El fitxer XML ho exigeix tot: sense IBAN, sense titular, sense DNI/NIE del
 * titular, sense mandat i sense data de signatura, el banc rebutja el fitxer
 * sencer. Per això la previsualització els separa i en diu el motiu exacte.
 *
 * @param dades Dades bancàries de l'usuari del rebut.
 * @param preu Import del rebut.
 * @param referencia Referència SEPA del rebut (EndToEndId).
 * @param jaEnRemesa Indica si el rebut ja pertany a una remesa.
 * @param avui Data d'avui (AAAA-MM-DD) a la zona horària de l'aplicació.
 */
export function motiusExclusio(
    dades: DadesBancaries,
    preu: number,
    referencia: string | null,
    jaEnRemesa: boolean,
    avui: string = todayInAppTimeZone(),
): string[] {
    const motius: string[] = [];

    if (jaEnRemesa) {
        motius.push(MOTIUS_EXCLUSIO.jaEnRemesa);
    }

    if (!Number.isFinite(preu) || preu <= 0) {
        motius.push(MOTIUS_EXCLUSIO.importInvalida);
    }

    if (!referencia) {
        motius.push(MOTIUS_EXCLUSIO.senseReferencia);
    }

    const iban = dades.iban?.trim() ?? '';
    if (!iban) {
        motius.push(MOTIUS_EXCLUSIO.senseIban);
    } else if (!validarIban(iban)) {
        motius.push(MOTIUS_EXCLUSIO.ibanInvalida);
    }

    if (!dades.nomTitularCompte?.trim()) {
        motius.push(MOTIUS_EXCLUSIO.senseTitular);
    }

    const dni = dades.dniTitularCompte?.trim() ?? '';
    if (!dni) {
        motius.push(MOTIUS_EXCLUSIO.senseDni);
    } else if (!validarNif(dni)) {
        motius.push(MOTIUS_EXCLUSIO.dniInvalid);
    }

    if (!dades.idMandat?.trim()) {
        motius.push(MOTIUS_EXCLUSIO.senseMandat);
    }

    if (!dades.dataSignaturaMandat) {
        motius.push(MOTIUS_EXCLUSIO.senseDataSignatura);
    } else if (formatDateOnly(dades.dataSignaturaMandat) > avui) {
        motius.push(MOTIUS_EXCLUSIO.dataSignaturaFutura);
    }

    return motius;
}

// Data (AAAA-MM-DD) d'una data emmagatzemada com a data sense hora.
function formatDateOnly(date: Date): string {
    return date.toISOString().slice(0, 10);
}

// Dades bancàries normalitzades: els textos ja no són buits ni tenen espais.
export interface DadesBancariesNormalitzades {
    iban: string;
    nomTitularCompte: string;
    dniTitularCompte: string;
    idMandat: string;
    dataSignaturaMandat: Date | null;
}

/**
 * Normalitza les dades bancàries per al fitxer XML: l'IBAN sense espais i en
 * majúscules, i els textos retallats.
 */
export function normalitzaDadesBancaries(dades: DadesBancaries): DadesBancariesNormalitzades {
    return {
        iban: normalizeIban(dades.iban ?? ''),
        nomTitularCompte: dades.nomTitularCompte?.trim() ?? '',
        dniTitularCompte: dades.dniTitularCompte?.trim().toUpperCase() ?? '',
        idMandat: dades.idMandat?.trim() ?? '',
        dataSignaturaMandat: dades.dataSignaturaMandat,
    };
}
