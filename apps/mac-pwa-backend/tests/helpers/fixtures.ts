// Fixtures compartides per les proves d'integració del backend.
//
// Els valors que es repeteixen a les proves (IBAN vàlid, DNI/NIE, dates) i les
// funcions de creació i de neteja dels registres viuen aquí, de manera que cada
// fitxer de provingues només hagi de descriure el cas que vols comprovar.

// Tipus del client de Prisma. S'importa com a tipus (no com a valor) per no
// carregar el client de Prisma abans de temps: el client llegeix
// DATABASE_URL en el moment de la importació, i les proves d'integració l'han
// d'ajustar abans (vegeu la preparació de la base de dades de proves més
// avall).
import type { prisma } from '../../src/config/prisma.js';
import type {
    DiesSetmana,
    Prisma,
    TCategoria,
    TEstat,
    TMetodePagament,
    TProva,
    TQuota,
} from '@prisma/client';

export type PrismaDeProves = typeof prisma;

// ---------------------------------------------------------------------------
// Preparació de la base de dades de proves
// ---------------------------------------------------------------------------

// Les proves d'integració només es poden executar si s'ha definit
// TEST_DATABASE_URL: sense aquesta variable es salten i no toquen mai la base
// de dades de desenvolupament.
//
// La preparació s'ha de fer ABANS de carregar el client de Prisma, perquè les
// importacions ESM s'evaluen abans del codi del mòdul. Aquest fitxer s'importa
// de manera estàtica a la capçalera de cada prova, de manera que la variable
// ja està ajustada quan el fitxer de proves fa el `await import` del client.
const urlTest = process.env.TEST_DATABASE_URL;

export const MOTIU_SALT = 'Cal definir TEST_DATABASE_URL per executar les proves d’integració.';

// Indica si les proves d'integració es poden executar (o si s'han de saltar).
export const hiHaBaseDeDadesDeProves = Boolean(urlTest);

if (urlTest) {
    process.env.DATABASE_URL = urlTest;
}

// ---------------------------------------------------------------------------
// Dades vàlides de referència
// ---------------------------------------------------------------------------

// IBAN vàlid (passa el control MOD 97-10) i la seva versió trencada.
export const IBAN_VALID = 'ES9121000418450200051332';
export const IBAN_INVALID = 'ES9121000418450200051333';

// DNI i NIE vàlids.
export const DNI_VALID = '12345678Z';
export const NIE_VALID = 'X1234567L';

// Dates de naixement: un adult i un menor d'edat (18 anys).
export const DATA_NAIXEMENT_ADULT = '1990-05-04';
export const DATA_NAIXEMENT_MENOR = '2015-05-04';

// ---------------------------------------------------------------------------
// Creació de registres
// ---------------------------------------------------------------------------

// Converteix una data en format AAAA-MM-DD (o null) en un instant.
function aData(value: string | null | undefined): Date | null {
    return value === null || value === undefined ? null : new Date(value);
}

export interface DadesCategoria {
    id: string;
    tipus: TCategoria;
    anyNaixement?: number[];
    diesActivitat?: DiesSetmana[];
    horaEntrada?: string;
    horaSortida?: string;
    detalls?: string;
}

// Crea una categoria. Per defecte no té anys de naixement ni dies d'activitat:
// les categories oficials els calcula el servei.
export async function creaCategoria(prisma: PrismaDeProves, dades: DadesCategoria) {
    return prisma.categoria.create({
        data: {
            id: dades.id,
            tipus: dades.tipus,
            anyNaixement: dades.anyNaixement ?? [],
            diesActivitat: dades.diesActivitat ?? [],
            ...(dades.horaEntrada === undefined ? {} : { horaEntrada: new Date(`1970-01-01T${dades.horaEntrada}:00Z`) }),
            ...(dades.horaSortida === undefined ? {} : { horaSortida: new Date(`1970-01-01T${dades.horaSortida}:00Z`) }),
            ...(dades.detalls === undefined ? {} : { detalls: dades.detalls }),
        },
    });
}

export interface DadesQuota {
    id: string;
    nom: string;
    categoriaId: string;
    tipus?: TQuota;
    preuBase?: number;
    activa?: boolean;
    temporadesAplicada?: string[];
    tipusSequenciaDefecte?: 'RCUR' | 'OOFF' | 'FRST' | 'FNAL';
}

// Crea una quota config. Per defecte és activa i sense temporades.
export async function creaQuota(prisma: PrismaDeProves, dades: DadesQuota) {
    return prisma.quotaConfig.create({
        data: {
            id: dades.id,
            nom: dades.nom,
            tipus: dades.tipus ?? 'LLICENCIA',
            preuBase: dades.preuBase ?? 45.5,
            categoriaId: dades.categoriaId,
            activa: dades.activa ?? true,
            temporadesAplicada: dades.temporadesAplicada ?? [],
            ...(dades.tipusSequenciaDefecte === undefined
                ? {}
                : { tipusSequenciaDefecte: dades.tipusSequenciaDefecte }),
        },
    });
}

export interface DadesUsuari {
    id: string;
    numeroSoci?: string | null;
    emailPrincipal?: string;
    dataNaixement?: string;
    iban?: string | null;
    firebaseUid?: string | null;
    nom?: string | null;
    cognom1?: string | null;
    cognom2?: string | null;
    emailSecundari?: string | null;
    telefonPrincipal?: string | null;
    telefonSecundari?: string | null;
    sexe?: 'M' | 'F' | null;
    adreca?: string | null;
    codiPostal?: string | null;
    poblacio?: string | null;
    tipusDocument?: 'DNI' | 'NIE' | null;
    numeroDocument?: string | null;
    nomTutor?: string | null;
    emailTutor?: string | null;
    tipusDocumentTutor?: 'DNI' | 'NIE' | null;
    numeroDocumentTutor?: string | null;
    dataInscripcio?: string | null;
    dataBaixa?: string | null;
    dataAltaProva?: string | null;
    metodePagamentDefecte?: TMetodePagament;
    nomTitularCompte?: string | null;
    dniTitularCompte?: string | null;
    idMandat?: string | null;
    dataSignaturaMandat?: string | null;
    categoriaId?: string | null;
    usuariFamiliarId?: string | null;
    entrenador?: boolean;
}

// Crea un usuari. Per defecte és un adult sense compte de Google (mai ha
// iniciat sessió) i sense categoria.
export async function creaUsuari(prisma: PrismaDeProves, dades: DadesUsuari) {
    return prisma.usuari.create({
        data: {
            id: dades.id,
            // El número de soci és únic: si no se'n passa cap, s'usa el id,
            // que ja és únic dins de la base de dades de proves.
            numeroSoci: dades.numeroSoci === undefined ? dades.id : dades.numeroSoci,
            emailPrincipal: dades.emailPrincipal ?? `${dades.id}@exemple.com`,
            dataNaixement: new Date(dades.dataNaixement ?? DATA_NAIXEMENT_ADULT),
            firebaseUid: dades.firebaseUid ?? null,
            nom: dades.nom ?? 'Nom',
            cognom1: dades.cognom1 ?? 'Primer',
            cognom2: dades.cognom2 ?? 'Prova',
            // El paquet de dades bancàries (IBAN, titular, DNI/NIE i mandat) ha
            // d'anar sencer: el backend rebutja qualsevol edició d'un usuari
            // que el tingui a mitges.
            iban: dades.iban === undefined ? IBAN_VALID : dades.iban,
            nomTitularCompte: dades.nomTitularCompte === undefined
                ? 'Titular de Prova'
                : dades.nomTitularCompte,
            dniTitularCompte: dades.dniTitularCompte === undefined ? DNI_VALID : dades.dniTitularCompte,
            emailSecundari: dades.emailSecundari ?? null,
            telefonPrincipal: dades.telefonPrincipal ?? null,
            telefonSecundari: dades.telefonSecundari ?? null,
            sexe: dades.sexe ?? null,
            adreca: dades.adreca ?? null,
            codiPostal: dades.codiPostal ?? null,
            poblacio: dades.poblacio ?? null,
            tipusDocument: dades.tipusDocument ?? null,
            numeroDocument: dades.numeroDocument ?? null,
            nomTutor: dades.nomTutor ?? null,
            emailTutor: dades.emailTutor ?? null,
            tipusDocumentTutor: dades.tipusDocumentTutor ?? null,
            numeroDocumentTutor: dades.numeroDocumentTutor ?? null,
            dataInscripcio: aData(dades.dataInscripcio),
            dataBaixa: aData(dades.dataBaixa),
            dataAltaProva: aData(dades.dataAltaProva),
            metodePagamentDefecte: dades.metodePagamentDefecte ?? 'SEPA',
            // El número de mandat el genera la seqüència de la base de dades.
            ...(dades.idMandat === undefined ? {} : { idMandat: dades.idMandat }),
            dataSignaturaMandat: aData(dades.dataSignaturaMandat) ?? new Date('2026-01-15'),
            categoriaId: dades.categoriaId ?? null,
            usuariFamiliarId: dades.usuariFamiliarId ?? null,
            entrenador: dades.entrenador ?? false,
        },
    });
}

export interface DadesProva {
    id: string;
    nom: string;
    tipus?: TProva;
}

// Crea una prova. Per defecte és una prova de curses de pista.
export async function creaProva(prisma: PrismaDeProves, dades: DadesProva) {
    return prisma.prova.create({
        data: {
            id: dades.id,
            nom: dades.nom,
            tipus: dades.tipus ?? 'CURSES_PISTA',
        },
    });
}

export interface DadesRanking {
    id: string;
    nom: string;
    sexe?: 'M' | 'F';
    tipus?: TProva;
    provaId: string;
    categoriaId: string;
}

// Crea un ranking. El tipus, per defecte, és el de la prova.
export async function creaRanking(prisma: PrismaDeProves, dades: DadesRanking) {
    const tipus = dades.tipus ?? (await prisma.prova.findUnique({ where: { id: dades.provaId } }))?.tipus;

    return prisma.ranking.create({
        data: {
            id: dades.id,
            nom: dades.nom,
            sexe: dades.sexe ?? 'M',
            tipus: tipus ?? 'CURSES_PISTA',
            provaId: dades.provaId,
            categoriaId: dades.categoriaId,
        },
    });
}

export interface DadesAtletaRanking {
    id: string;
    usuariId: string;
    rankingId: string;
    localitatMarca?: string;
    dataMarca?: string;
    // Marca en valor canònic (centisegundos, centímetres o punts).
    marca?: number;
}

// Crea un AtletaRanking. Per defecte és una marca de 1'23"45 (8345).
export async function creaAtletaRanking(prisma: PrismaDeProves, dades: DadesAtletaRanking) {
    return prisma.atletaRanking.create({
        data: {
            id: dades.id,
            usuariId: dades.usuariId,
            rankingId: dades.rankingId,
            localitatMarca: dades.localitatMarca ?? 'Girona',
            dataMarca: new Date(dades.dataMarca ?? '2026-11-15'),
            marca: dades.marca ?? 8345,
        },
    });
}

export interface DadesPagament {
    id: string;
    usuariId: string;
    quotaConfigId: string;
    preu?: number;
    estat?: TEstat;
    dataLimit?: string;
    dataPagament?: string | null;
    concepte?: string;
    metodePagament?: TMetodePagament;
    periodeFacturacio?: string;
    numeroIntent?: number;
    idExtremAExtrem?: string | null;
    remesaId?: string | null;
    pagamentReintentatId?: string | null;
}

// Crea un rebut. Per defecte és un rebut pendent de SEPA del període 2026-12.
export async function creaPagament(prisma: PrismaDeProves, dades: DadesPagament) {
    return prisma.pagament.create({
        data: {
            id: dades.id,
            usuariId: dades.usuariId,
            quotaConfigId: dades.quotaConfigId,
            preu: dades.preu ?? 45.5,
            estat: dades.estat ?? 'PENDENT',
            dataLimit: new Date(dades.dataLimit ?? '2026-12-01'),
            dataPagament: aData(dades.dataPagament),
            concepte: dades.concepte ?? 'Quota «Llicència» · SUB_20 · 2026-12',
            metodePagament: dades.metodePagament ?? 'SEPA',
            tipusSequencia: 'RCUR',
            periodeFacturacio: dades.periodeFacturacio ?? '2026-12',
            numeroIntent: dades.numeroIntent ?? 1,
            idExtremAExtrem: dades.idExtremAExtrem ?? null,
            remesaId: dades.remesaId ?? null,
            pagamentReintentatId: dades.pagamentReintentatId ?? null,
        },
    });
}

export interface DadesNoticia {
    id: string;
    titol: string;
    text?: string;
    portada?: string | null;
    imatges?: string[];
    // Data de creació (per provar l'ordre i el filtre per data).
    createdAt?: string;
}

// Crea una notícia. Per defecte és una notícia sense imatges.
export async function creaNoticia(prisma: PrismaDeProves, dades: DadesNoticia) {
    return prisma.noticia.create({
        data: {
            id: dades.id,
            titol: dades.titol,
            text: dades.text ?? `Text de la notícia «${dades.titol}».`,
            portada: dades.portada ?? null,
            imatges: dades.imatges ?? [],
            ...(dades.createdAt ? { createdAt: new Date(dades.createdAt) } : {}),
        },
    });
}

// ---------------------------------------------------------------------------
// Neteja
// ---------------------------------------------------------------------------

export interface RegistresANetejar {
    usuaris?: string[];
    quotes?: string[];
    categories?: string[];
    // Ids de les remeses que s'han d'esborrar.
    remeses?: string[];
    // Noms de les remeses que s'han d'esborrar.
    nomsRemesa?: string[];
    // Esborra les remeses l'idMissatge de les quals comenci per aquest prefix.
    prefixIdMissatge?: string;
    // Esborra els usuaris el número de soci dels quals comenci per aquest
    // prefix. Serveix per netejar els usuaris que crea el propi servei
    // (per exemple, els que es registren), que no tenen un id conegut.
    numeroSociPrefix?: string;
    // Esborra les categories amb aquests tipus. Serveix per netejar les
    // categories que crea el propi servei, que no tenen un id conegut.
    tipusCategoria?: string[];
    // Ids de les proves que s'han d'esborrar.
    proves?: string[];
    // Noms de les proves que s'han d'esborrar. Serveix per netejar les proves
    // que crea el propi servei, que no tenen un id conegut.
    nomsProva?: string[];
    // Ids dels AtletaRanking que s'han d'esborrar.
    atletaRankings?: string[];
    // Si és cert, s'esborra la configuració SEPA del club (n'hi ha només una).
    configuracioClub?: boolean;
    // Ids de les notícies que s'han d'esborrar.
    noticies?: string[];
    // Esborra les notícies el títol dels quals comenci per aquest prefix. Serveix
    // per netejar les notícies que crea el propi servei, que no tenen un id conegut.
    prefixTitolNoticia?: string;
}

// Esborra els registres de les proves. L'ordre importa: s'esborren primer els
// fills (els rebuts, que estan lligats a les remeses i als usuaris) i després
// els pares, perquè les claus foranes no impedeixin l'esborrat.
export async function neteja(prisma: PrismaDeProves, registres: RegistresANetejar): Promise<void> {
    const usuaris = registres.usuaris ?? [];
    const remeses = registres.remeses ?? [];

    // Els rebuts primer: són els que estan lligats a les remeses.
    if (usuaris.length > 0) {
        await prisma.pagament.deleteMany({ where: { usuariId: { in: usuaris } } });
    }

    if (remeses.length > 0) {
        // Els rebuts d'una remesa s'han d'esborrar o deslligar abans de la remesa.
        await prisma.pagament.updateMany({ where: { remesaId: { in: remeses } }, data: { remesaId: null } });
        await prisma.remesa.deleteMany({ where: { id: { in: remeses } } });
    }

    if (registres.nomsRemesa && registres.nomsRemesa.length > 0) {
        await prisma.pagament.updateMany({
            where: { remesa: { nom: { in: registres.nomsRemesa } } },
            data: { remesaId: null },
        });
        await prisma.remesa.deleteMany({ where: { nom: { in: registres.nomsRemesa } } });
    }

    if (registres.prefixIdMissatge) {
        await prisma.pagament.updateMany({
            where: { remesa: { idMissatge: { startsWith: registres.prefixIdMissatge } } },
            data: { remesaId: null },
        });
        await prisma.remesa.deleteMany({
            where: { idMissatge: { startsWith: registres.prefixIdMissatge } },
        });
    }

    if (usuaris.length > 0) {
        await prisma.usuari.deleteMany({ where: { id: { in: usuaris } } });
    }

    if (registres.numeroSociPrefix) {
        await prisma.usuari.deleteMany({
            where: { numeroSoci: { startsWith: registres.numeroSociPrefix } },
        });
    }

    // Les categories i les seves dependències (quotes i rankings) tenen claus
    // foranes restrictives: les dependències s'esborren primer.
    const condicionsCategoria: Prisma.CategoriaWhereInput[] = [];
    if (registres.categories && registres.categories.length > 0) {
        condicionsCategoria.push({ id: { in: registres.categories } });
    }
    if (registres.tipusCategoria && registres.tipusCategoria.length > 0) {
        condicionsCategoria.push({ tipus: { in: registres.tipusCategoria as TCategoria[] } });
    }

    if (condicionsCategoria.length > 0) {
        // Les quotes de la categoria: n'hi ha que es crea el servei, amb un id
        // autogenerat, i per això no es pot netejar només per id.
        await prisma.quotaConfig.deleteMany({
            where: { categoria: { OR: condicionsCategoria } },
        });
        // Els rankings de la categoria.
        await prisma.ranking.deleteMany({
            where: { categoria: { OR: condicionsCategoria } },
        });
    }

    if (registres.quotes && registres.quotes.length > 0) {
        await prisma.quotaConfig.deleteMany({ where: { id: { in: registres.quotes } } });
    }

    // Els atletes dels rankings s'esborren en cascada amb el ranking, però
    // també es poden netejar pel seu id.
    if (registres.atletaRankings && registres.atletaRankings.length > 0) {
        await prisma.atletaRanking.deleteMany({ where: { id: { in: registres.atletaRankings } } });
    }

    // Les proves depenen dels rankings: s'esborren després.
    if (registres.proves && registres.proves.length > 0) {
        await prisma.prova.deleteMany({ where: { id: { in: registres.proves } } });
    }

    if (registres.nomsProva && registres.nomsProva.length > 0) {
        await prisma.prova.deleteMany({ where: { nom: { in: registres.nomsProva } } });
    }

    if (condicionsCategoria.length > 0) {
        await prisma.categoria.deleteMany({ where: { OR: condicionsCategoria } });
    }

    if (registres.configuracioClub) {
        await prisma.configuracioClub.deleteMany();
    }

    // Les notícies no tenen relacions amb altres registres: es poden esborrar
    // directament.
    if (registres.noticies && registres.noticies.length > 0) {
        await prisma.noticia.deleteMany({ where: { id: { in: registres.noticies } } });
    }

    if (registres.prefixTitolNoticia) {
        await prisma.noticia.deleteMany({
            where: { titol: { startsWith: registres.prefixTitolNoticia } },
        });
    }
}
