import { TProva } from '@prisma/client';

/**
 * Etiquetes llegibles dels tipus de prova. El paquet `shared` només exporta
 * tipus (es compila com a CommonJS), així que les constants viuen aquí.
 */
export const PROVA_TIPUS_LABELS: Record<TProva, string> = {
    CURSES_PISTA: 'Curses de pista',
    CURSES_FORA_PISTA: 'Curses fora de pista',
    SALTS: 'Salts',
    LLANÇAMENTS: 'Llançaments',
    COMBINADES: 'Combinades',
};

// Els tipus en l'ordre de l'enum, per als desplegables.
export const PROVA_TIPUS_VALORS: readonly TProva[] = Object.values(TProva);
