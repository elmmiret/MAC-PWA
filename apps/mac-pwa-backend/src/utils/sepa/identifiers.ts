import {
    END_TO_END_PREFIX,
    MAX_SEPA_ID_LENGTH,
    MNDT_ID_PREFIX,
    MSG_ID_PREFIX,
} from '../../config/sepa.js';
import { formatTimestampInAppTimeZone } from '../zoned-date.js';

// Alfabè per a la codificació Base62 (0-9, A-Z, a-z).
const BASE62_ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

// Longitud de l'UUID sense guions (32 caràcters hexadecimals).
const COMPACT_UUID_LENGTH = 32;

// Caràcters de la marca de temps (YYYYMMDDHHmmss).
const TIMESTAMP_LENGTH = 14;

/**
 * Comprimeix un UUID de 36 caràcters en 32: s'eliminen els guions i es posa en
 * majúscules. És reversible i no perd gens d'entropia.
 */
export function compactUuid(uuid: string): string {
    return uuid.replace(/-/g, '').toUpperCase();
}

/**
 * Codifica un UUID en Base62 (22 caràcters per als 128 bits d'entropia).
 * Serveix per generar números de mandat llegibles i compactes.
 */
export function base62FromUuid(uuid: string): string {
    const hex = compactUuid(uuid);
    if (!/^[0-9A-F]{32}$/.test(hex)) {
        throw new Error(`L'UUID no té un format vàlid: ${uuid}`);
    }

    let value = BigInt(`0x${hex}`);
    let result = '';

    while (value > 0n) {
        result = BASE62_ALPHABET[Number(value % 62n)] + result;
        value /= 62n;
    }

    return result || '0';
}

/**
 * Comprova que un identificador del fitxer SEPA tingui entre 1 i 35 caràcters.
 * L'estàndard pain.008.001.02 ho imposa per a MsgId, PmtInfId, MndtId i
 * EndToEndId, i és la garantia que el banc accepta el fitxer.
 */
export function assertSepaId(value: string, label: string): string {
    if (!value || value.length > MAX_SEPA_ID_LENGTH) {
        throw new Error(
            `L'identificador ${label} ha de tenir entre 1 i ${MAX_SEPA_ID_LENGTH} caràcters (en té ${value.length}).`,
        );
    }
    return value;
}

/**
 * EndToEndId del rebut: «PAG» + l'UUID sense guions (35 caràcters exactes).
 * És la referència única del rebut dins de la remesa.
 */
export function buildEndToEndId(pagamentId: string): string {
    const compact = compactUuid(pagamentId);
    if (compact.length !== COMPACT_UUID_LENGTH) {
        throw new Error(`L'id del pagament no té un format d'UUID vàlid: ${pagamentId}`);
    }

    return assertSepaId(`${END_TO_END_PREFIX}${compact}`, 'EndToEndId');
}

/**
 * MsgId de la remesa: «REM» + la marca de temps (YYYYMMDDHHmmss, en la zona
 * horaria de l'aplicació) + 12 caràcters de l'UUID (29 caràcters en total).
 */
export function buildMsgId(remesaId: string, data: Date): string {
    const compact = compactUuid(remesaId);
    if (compact.length !== COMPACT_UUID_LENGTH) {
        throw new Error(`L'id de la remesa no té un format d'UUID vàlid: ${remesaId}`);
    }

    const timestamp = formatTimestampInAppTimeZone(data);
    if (timestamp.length !== TIMESTAMP_LENGTH) {
        throw new Error(`La marca de temps no té el format expected: ${timestamp}`);
    }

    return assertSepaId(`${MSG_ID_PREFIX}${timestamp}${compact.slice(0, 12)}`, 'MsgId');
}

/**
 * PmtInfId del bloc de pagament: el MsgId de la remesa i la seqüència del grup
 * (34 caràcters com a màxim). Es calcula al vol perquè no cal guardar-lo.
 */
export function buildPmtInfId(msgId: string, tipusSequencia: string): string {
    return assertSepaId(`${msgId}-${tipusSequencia}`, 'PmtInfId');
}

/**
 * MndtId d'un usuari sense número de mandat: «MND-» + l'UUID en Base62
 * (26 caràcters). Els usuaris amb mandat ja assignat conserven el seu.
 */
export function buildMndtId(usuariId: string): string {
    return assertSepaId(`${MNDT_ID_PREFIX}${base62FromUuid(usuariId)}`, 'MndtId');
}
