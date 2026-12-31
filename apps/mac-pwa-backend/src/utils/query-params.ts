// Normalitza un paràmetre de query que pot ser una cadena, un array de cadenes
// o indefinit, retornant sempre una cadena o undefined.
export function getQueryParam(value: unknown): string | undefined {
    if (typeof value === 'string') return value;
    if (Array.isArray(value)) {
        const first = value[0];
        return typeof first === 'string' ? first : undefined;
    }
    return undefined;
}
