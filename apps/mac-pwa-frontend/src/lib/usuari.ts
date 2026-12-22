import type { UsuariResponseDTO } from 'shared';
import { formatDate, formatDateTime } from './format';

export const USUARI_FIELD_LABELS = {
  numeroSoci: 'Número de soci',
  id: 'Identificador',
  firebaseUid: 'UID de Firebase',
  entrenador: 'Entrenador',
  admin: 'Administrador',
  usuariFamiliarId: 'Usuari familiar (ID)',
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
