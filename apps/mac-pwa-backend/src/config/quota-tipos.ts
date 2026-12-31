import { TQuota } from '@prisma/client';

// Etiquetas en català dels tipus de quota (enum TQuota de Prisma). El paquet
// `shared` solo exporta tipos, així que el backend necessita la seva pròpia còpia
// per poder construir els textos (p. ex. el motiu del pagament).
export const QUOTA_TIPUS_LABELS: Record<TQuota, string> = {
    LLICENCIA: 'Llicència',
    ACTIVITAT: 'Activitat',
    COMPETICIO: 'Competició',
    SOCI: 'Soci',
};
