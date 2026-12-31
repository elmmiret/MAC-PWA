import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import pg from 'pg';

// url de connexió a la base de dades PostgreSQL
const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
    throw new Error('DATABASE_URL no està definida. Revisa el fitxer .env.');
}

// Tipus de l'adaptador i de la transacció que retorna (es dedueixen de la
// pròpia API de l'adaptador per no dependre de tipus privats).
type AdaptadorPg = Awaited<ReturnType<PrismaPg['connect']>>;
type TransaccionPg = Awaited<ReturnType<AdaptadorPg['startTransaction']>>;

// La transacció, sense les parts privades de la classe: el que necessitem per
// encapsular-la.
type TransaccionPublica = Pick<
    TransaccionPg,
    | 'provider'
    | 'adapterName'
    | 'options'
    | 'queryRaw'
    | 'executeRaw'
    | 'commit'
    | 'rollback'
    | 'createSavepoint'
    | 'rollbackToSavepoint'
    | 'releaseSavepoint'
>;

/**
 * Encadena les consultes d'una transacció: una darrere de l'altra.
 *
 * Dins d'una transacció totes les consultes comparteixen la mateixa connexió
 * de 'pg'. El motor de Prisma, en canvi, carrega en paral·lel les relacions
 * incloses (`include`), de manera que dues consultes poden arribar alhora a la
 * connexió: 'pg' les posa a la cua interna i avisa que a la versió 9 això serà
 * un error.
 *
 * Aquí les consultes s'encadenen, de manera que la connexió només executa una
 * consulta alhora. Fora de les transaccions no es toca res: el pool dona una
 * connexió diferent a cada consulta i, per tant, la paral·lelitat hi és
 * correcta.
 */
function serialitzaConsultes(transaccion: TransaccionPublica): TransaccionPublica {
    // Cadena de promeses: cada consulta espera que acabi l'anterior.
    let cua: Promise<unknown> = Promise.resolve();

    const enCua = <T>(operacio: () => Promise<T>): Promise<T> => {
        const resultat = cua.then(() => operacio());
        // La cua no es trenca mai amb un error: la consulta següent ha de poder
        // executar-se igual.
        cua = resultat.then(() => undefined, () => undefined);
        return resultat;
    };

    return {
        provider: transaccion.provider,
        adapterName: transaccion.adapterName,
        options: transaccion.options,
        queryRaw: (query) => enCua(() => transaccion.queryRaw(query)),
        executeRaw: (query) => enCua(() => transaccion.executeRaw(query)),
        commit: () => enCua(() => transaccion.commit()),
        rollback: () => enCua(() => transaccion.rollback()),
        createSavepoint: (name) => enCua(async () => {
            await transaccion.createSavepoint?.(name);
        }),
        rollbackToSavepoint: (name) => enCua(async () => {
            await transaccion.rollbackToSavepoint?.(name);
        }),
        releaseSavepoint: (name) => enCua(async () => {
            await transaccion.releaseSavepoint?.(name);
        }),
    };
}

/**
 * Adaptador de PostgreSQL amb les consultes de les transaccions en fila.
 *
 * És el mateix adaptador que `@prisma/adapter-pg`, però les transaccions que
 * crea tenen les consultes encadenades (vegeu `serialitzaConsultes`).
 */
class PrismaPgSerialitzat extends PrismaPg {
    override async connect(): Promise<AdaptadorPg> {
        const adapter = await super.connect();
        const startTransaction = adapter.startTransaction.bind(adapter);

        adapter.startTransaction = async (isolationLevel) => {
            const transaccion = await startTransaction(isolationLevel);
            return serialitzaConsultes(transaccion);
        };

        return adapter;
    }
}

// pool de connexions a la base de dades PostgreSQL (utilitzant la llibreria 'pg')
const pool = new pg.Pool({ connectionString });
const adapter = new PrismaPgSerialitzat(pool);

// creació d'una instància de PrismaClient amb l'adaptador de PostgreSQL
export const prisma = new PrismaClient({ adapter });
