/**
 * Nom complet d'un usuari per mostrar-lo: «Pere Puig Roca».
 *
 * Les parts buides s'ometen (un usuari pot no tenir cognom2) i, si no queda
 * cap nom, es torna null perquè el who's l'ha de llegir d'alguna altra manera
 * (el correu, el número de soci…).
 */
export function buildUsuariNom(parts: {
    nom?: string | null;
    cognom1?: string | null;
    cognom2?: string | null;
}): string | null {
    const nom = [parts.nom, parts.cognom1, parts.cognom2]
        .filter((part): part is string => Boolean(part && part.trim()))
        .join(' ');

    return nom || null;
}
