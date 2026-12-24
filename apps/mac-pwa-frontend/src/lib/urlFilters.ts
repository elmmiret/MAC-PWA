// Utilitats compartides per mantenir els filtres als paràmetres de la URL.

export type FilterParamValue = string | boolean;

// Aplica els valors dels filtres als paràmetres de la URL, conservant la resta
// de paràmetres i eliminant els dels filtres que ja no estan actius.
export function mergeFilterParams(
  searchParams: URLSearchParams,
  keys: readonly string[],
  values: Record<string, FilterParamValue>,
): URLSearchParams {
  const merged = new URLSearchParams(searchParams);

  for (const key of keys) merged.delete(key);

  for (const [key, value] of Object.entries(values)) {
    if (value === '' || value === false) continue;
    merged.set(key, value === true ? 'true' : value);
  }

  return merged;
}

// Número de filtres actius (valores no vacíos ni falsos).
export function countActiveFilterValues(values: Record<string, string | boolean>): number {
  return Object.values(values).filter((value) => value !== '' && value !== false).length;
}

// Un rang de dates es compta com un sol filtre (no com dos): el panel mostra el
// rang amb un únic control, de manera que el comptador també el compta com un.
export function filterRangeValue(inici: string, fi: string): string {
  return inici || fi ? 'actiu' : '';
}
