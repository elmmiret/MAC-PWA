// Zona horaria de l'aplicació: els dies dels filtres es consideren en aquesta zona,
// igual que fa el backend, perquè el límit "Fi" coincideixi amb el dia civil de l'admin.
const APP_TIME_ZONE = 'Europe/Madrid';

// Data d'avui (AAAA-MM-DD) en la zona horaria de l'aplicació.
export function todayInAppTimeZone(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: APP_TIME_ZONE }).format(new Date());
}
