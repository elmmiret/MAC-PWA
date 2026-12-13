// Zona horaria de l'aplicació: els dies dels filtres es consideren en aquesta zona,
// igual que fa el backend, perquè el límit "Fi" coincideixi amb el dia civil de l'admin.
const APP_TIME_ZONE = 'Europe/Madrid';

// Data d'avui (AAAA-MM-DD) en la zona horaria de l'aplicació.
export function todayInAppTimeZone(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: APP_TIME_ZONE }).format(new Date());
}

// Edat mínima per ser considerat major d'edat.
export const MAJORITAT_EDAT = 18;

// Edat en anys complets a partir de la data de naixement i la data de referència
// (dues dates en format AAAA-MM-DD).
export function calculateAge(dataNaixement: string, dataReferencia: string): number {
  const [anyNaixement = 0, mesNaixement = 1, diaNaixement = 1] = dataNaixement.split('-').map(Number);
  const [anyReferencia = 0, mesReferencia = 1, diaReferencia = 1] = dataReferencia.split('-').map(Number);

  let edat = anyReferencia - anyNaixement;
  const encaraNoHaCumpitAny = mesReferencia < mesNaixement
    || (mesReferencia === mesNaixement && diaReferencia < diaNaixement);
  if (encaraNoHaCumpitAny) edat -= 1;

  return edat;
}

// Indica si la data de naixement correspon a un menor d'edat (menor de 18 anys
// a la data d'avui en la zona horaria de l'aplicació).
export function isMinor(dataNaixement: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dataNaixement)) return false;
  return calculateAge(dataNaixement, todayInAppTimeZone()) < MAJORITAT_EDAT;
}
