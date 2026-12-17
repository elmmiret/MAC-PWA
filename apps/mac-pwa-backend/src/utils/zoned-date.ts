import { APP_TIME_ZONE } from '../config/timezone.js';

const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const partsFormatter = new Intl.DateTimeFormat('en-US', {
    timeZone: APP_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
});

function getParts(date: Date): Record<string, number> {
    const parts = partsFormatter.formatToParts(date);
    const values: Record<string, number> = {};
    for (const part of parts) {
        if (part.type !== 'literal') {
            values[part.type] = Number(part.value);
        }
    }
    return values;
}

// Comprova que un valor sigui una data real en format AAAA-MM-DD (rebutja 31/02, per exemple).
export function isValidDateOnly(value: string): boolean {
    if (!DATE_ONLY_REGEX.test(value)) return false;

    const [year, month, day] = value.split('-').map(Number);
    if (!year || !month || !day) return false;

    const probe = new Date(Date.UTC(year, month - 1, day));
    return probe.getUTCFullYear() === year
        && probe.getUTCMonth() === month - 1
        && probe.getUTCDate() === day;
}

// Data d'avui (AAAA-MM-DD) en la zona horaria de l'aplicació.
export function todayInAppTimeZone(): string {
    const parts = getParts(new Date());
    const month = String(parts.month).padStart(2, '0');
    const day = String(parts.day).padStart(2, '0');
    return `${parts.year}-${month}-${day}`;
}

// Data (DD/MM/AAAA) d'un instant en la zona horaria de l'aplicació.
export function formatDateInAppTimeZone(date: Date): string {
    const parts = getParts(date);
    const day = String(parts.day).padStart(2, '0');
    const month = String(parts.month).padStart(2, '0');
    return `${day}/${month}/${parts.year}`;
}

// Marca de temps (YYYYMMDDHHmmss) d'un instant en la zona horària de l'aplicació.
// És el format que s'empra a l'identificador del missatge SEPA (MsgId).
export function formatTimestampInAppTimeZone(date: Date): string {
    const parts = getParts(date);
    const year = String(parts.year);
    const month = String(parts.month).padStart(2, '0');
    const day = String(parts.day).padStart(2, '0');
    const hour = String(parts.hour).padStart(2, '0');
    const minute = String(parts.minute).padStart(2, '0');
    const second = String(parts.second).padStart(2, '0');
    return `${year}${month}${day}${hour}${minute}${second}`;
}

// Converteix un dia (AAAA-MM-DD) i una hora local de la zona de l'aplicació en un instant UTC.
function zonedTimeToUtc(dateOnly: string, hour: number, minute: number, second: number, millisecond: number): Date {
    const [year, month, day] = dateOnly.split('-').map(Number);
    const utcGuess = Date.UTC(year ?? 1970, (month ?? 1) - 1, day ?? 1, hour, minute, second, millisecond);

    // La diferència entre la data-eye local i la mateixa data-eye en UTC és el desplaçament horari.
    const parts = getParts(new Date(utcGuess));
    const asUtc = Date.UTC(
        parts.year ?? 1970,
        (parts.month ?? 1) - 1,
        parts.day ?? 1,
        (parts.hour ?? 0) % 24,
        parts.minute ?? 0,
        parts.second ?? 0,
    );

    return new Date(utcGuess - (asUtc - utcGuess));
}

// Inici i final (ambdós inclusius) d'un dia en la zona horaria de l'aplicació.
export function getDayRange(dateOnly: string): { start: Date; end: Date } {
    return {
        start: zonedTimeToUtc(dateOnly, 0, 0, 0, 0),
        end: zonedTimeToUtc(dateOnly, 23, 59, 59, 999),
    };
}
