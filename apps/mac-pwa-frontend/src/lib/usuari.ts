import type { UsuariResponseDTO } from 'shared';
import { formatDate, formatDateTime } from './format';

// Els camps de l'usuari, agrupats en seccions. Cada secció té el seu títol al
// diàleg d'informació. L'ordre dels camps dins d'un grup és el del DTO.
//
// Els identificadors tècnics (id, firebaseUid, usuariFamiliarId, imatgePerfil,
// categoriaId i pagamentIds) **no es mostren**: no serveixen a l'administrador.
// On el seu lloc hi ha la versió llegible (categoriaTipus i usuariFamiliarNom).
// El camp `admin` tampoc: a la llista d'usuaris sempre és fals, perquè els
// administradors no hi apareixen.
export const USUARI_DETALL_GROUPS = [
  {
    title: 'Identificació',
    fields: ['numeroSoci', 'usuariFamiliarNom'],
  },
  {
    title: 'Contacte',
    fields: ['emailPrincipal', 'emailSecundari', 'telefonPrincipal', 'telefonSecundari'],
  },
  {
    title: 'Dades personals',
    fields: ['nom', 'cognom1', 'cognom2', 'sexe', 'dataNaixement', 'LocalitatNaixement'],
  },
  {
    title: 'adreça',
    fields: ['adreca', 'codiPostal', 'poblacio'],
  },
  {
    title: 'Documentació',
    fields: ['tipusDocument', 'numeroDocument', 'numeroLlicencia', 'numAbPatronat'],
  },
  {
    title: 'Tutor legal',
    fields: ['nomTutor', 'emailTutor', 'tipusDocumentTutor', 'numeroDocumentTutor'],
  },
  {
    title: 'Club i inscripció',
    fields: ['categoriaTipus', 'entrenador', 'dataInscripcio', 'dataBaixa', 'dataAltaProva'],
  },
  {
    title: 'Dades bancàries',
    fields: [
      'metodePagamentDefecte',
      'iban',
      'nomTitularCompte',
      'dniTitularCompte',
      'idMandat',
      'dataSignaturaMandat',
    ],
  },
  {
    title: 'Pagaments',
    fields: ['pagamentsPendents'],
  },
  {
    title: 'Registre',
    fields: ['createdAt', 'updatedAt'],
  },
] as const satisfies readonly { title: string; fields: readonly (keyof UsuariResponseDTO)[] }[];

export const USUARI_FIELD_LABELS = {
  numeroSoci: 'Número de soci',
  id: 'Identificador',
  firebaseUid: 'UID de Firebase',
  entrenador: 'Entrenador',
  admin: 'Administrador',
  usuariFamiliarId: 'Usuari familiar (ID)',
  usuariFamiliarNom: 'Usuari familiar',
  emailPrincipal: 'Correu principal',
  imatgePerfil: 'Imatge de perfil (URL)',
  emailSecundari: 'Correu secundari',
  telefonPrincipal: 'Telèfon principal',
  telefonSecundari: 'Telèfon secundari',
  nom: 'Nom',
  cognom1: 'Primer cognom',
  cognom2: 'Segon cognom',
  sexe: 'Sexe',
  dataNaixement: 'Data de naixement',
  LocalitatNaixement: 'Localitat de naixement',
  numeroLlicencia: 'Número de llicència',
  adreca: 'Adreça',
  codiPostal: 'Codi postal',
  poblacio: 'Població',
  tipusDocument: 'Tipus de document',
  numeroDocument: 'Número de document',
  nomTutor: 'Nom del tutor',
  emailTutor: 'Correu electrònic del tutor',
  tipusDocumentTutor: 'Tipus de document del tutor',
  numeroDocumentTutor: 'Número de document del tutor',
  numAbPatronat: 'Número d’abonat al patronat',
  dataInscripcio: 'Data d’inscripció',
  dataBaixa: 'Data de baixa',
  dataAltaProva: 'Data d’alta a la prova',
  iban: 'IBAN',
  metodePagamentDefecte: 'Mètode de pagament per defecte',
  nomTitularCompte: 'Titular del compte',
  dniTitularCompte: 'DNI/NIE del titular del compte',
  idMandat: 'Número de mandat',
  dataSignaturaMandat: 'Data de signatura del mandat',
  categoriaId: 'Categoria (ID)',
  categoriaTipus: 'Categoria',
  pagamentIds: 'Pagaments (IDs)',
  pagamentsPendents: 'Pagaments pendents',
  createdAt: 'Data de creació',
  updatedAt: 'Darrera actualització',
} satisfies Record<keyof UsuariResponseDTO, string>;

const DATE_FIELDS = new Set<keyof UsuariResponseDTO>([
  'dataInscripcio',
  'dataBaixa',
  'dataAltaProva',
  'dataSignaturaMandat',
  'createdAt',
  'updatedAt',
]);

export const USUARI_FIELDS = Object.keys(USUARI_FIELD_LABELS) as (keyof UsuariResponseDTO)[];

export function getUsuariDisplayName(usuari: UsuariResponseDTO): string {
  return [usuari.nom, usuari.cognom1, usuari.cognom2].filter(Boolean).join(' ') || usuari.emailPrincipal;
}

export function formatUsuariField(field: keyof UsuariResponseDTO, value: UsuariResponseDTO[keyof UsuariResponseDTO]): string {
  if (value === null) return '—';
  if (Array.isArray(value)) return value.length > 0 ? value.join(', ') : 'Cap';
  if (typeof value === 'boolean') return value ? 'Sí' : 'No';
  if (field === 'dataNaixement') return formatDate(value as string);
  if (DATE_FIELDS.has(field)) return formatDateTime(value as string);
  return String(value);
}

// Motius pels quals un usuari no es pot promoure a administrador. Són les mateixes
// regles que aplica el backend (AuthService.setAdmin): un administrador no cobra
// rebuts, no apareix a les llistes i ha de tenir un compte de Firebase.
export function getPromoteAdminBlockedReason(usuari: UsuariResponseDTO): string | null {
  if (!usuari.firebaseUid) {
    return 'L’usuari no ha iniciat sessió mai amb Google: no té compte de Firebase.';
  }
  if (usuari.admin) {
    return 'L’usuari ja és administrador.';
  }
  if (usuari.pagamentIds.length > 0) {
    return 'L’usuari té pagaments i no es pot promoure a administrador.';
  }
  if (usuari.categoriaId) {
    return 'L’usuari té categoria i no es pot promoure a administrador.';
  }
  return null;
}

// Motius pels quals un usuari no es pot degradar d'administrador. La degradació
// no té restriccions al backend (només cal que l'usuari existeixi), però sense
// compte de Firebase no hi ha cap «claim» que treure.
export function getDemoteAdminBlockedReason(usuari: UsuariResponseDTO): string | null {
  if (!usuari.firebaseUid) {
    return 'L’usuari no ha iniciat sessió mai amb Google: no té compte de Firebase.';
  }
  if (!usuari.admin) {
    return 'L’usuari no és administrador.';
  }
  return null;
}
