// Serialitzador XML minimal per al fitxer SEPA. No cal cap dependència
// externa: el document té una estructura fixa i coneguda.

export interface XmlNode {
    name: string;
    // Atributs de l'element (per exemple, Ccy de l'import).
    attributes?: Record<string, string>;
    // Contingut de text (escapat).
    text?: string;
    // Elements fills.
    children?: XmlNode[];
}

// Caràcters que s'han d'escapar dins del text XML.
const ENTITATS: Record<string, string> = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&apos;',
};

/**
 * Escapa el text perquè pugui anar dins d'un element XML.
 */
export function escapeXml(text: string): string {
    return text.replace(/[&<>"']/g, (character) => ENTITATS[character] ?? character);
}

/**
 * Serialitza un element XML amb la indentació de dos espais.
 * Un element sense text ni fills es tanca sol (<FinInstnId/>).
 */
export function renderXml(node: XmlNode, indent = 0): string {
    const padding = '  '.repeat(indent);
    const attributes = Object.entries(node.attributes ?? {})
        .map(([name, value]) => ` ${name}="${escapeXml(value)}"`)
        .join('');

    const hasText = node.text !== undefined && node.text !== '';
    const children = node.children ?? [];

    if (!hasText && children.length === 0) {
        return `${padding}<${node.name}${attributes}/>`;
    }

    if (hasText && children.length === 0) {
        return `${padding}<${node.name}${attributes}>${escapeXml(node.text ?? '')}</${node.name}>`;
    }

    const lines = children.map((child) => renderXml(child, indent + 1));
    return [
        `${padding}<${node.name}${attributes}>`,
        ...lines,
        `${padding}</${node.name}>`,
    ].join('\n');
}

/**
 * Document XML complet, amb la declaració XML i l'espai de noms de SEPA Core.
 */
export function renderDocument(root: XmlNode, namespace: string, xsiNamespace: string): string {
    const body = renderXml(root, 0);
    const attributes = `xmlns="${escapeXml(namespace)}" xmlns:xsi="${escapeXml(xsiNamespace)}"`;

    // L'element arrel rep els espais de noms, que no es poden afegir al
    // serialitzador perquè el text de la capçalera és fixe.
    const withNamespaces = body.replace('<Document', `<Document ${attributes}`);

    return `<?xml version="1.0" encoding="UTF-8"?>\n${withNamespaces}\n`;
}
