// Proves d'integració dels pagaments (necessiten una base de dades de proves).
//
// Per executar-les cal una base de dades buida amb l'esquema actual:
//
//   createdb mac_pwa_test
//   TEST_DATABASE_URL='postgresql://admin_mac:Password123!@localhost:5433/mac_pwa_test?schema=public' \
//     npm run test:integration
//
// Sense TEST_DATABASE_URL les proves se salten (no toquen la base de dades de
// desenvolupament).
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

const urlTest = process.env.TEST_DATABASE_URL;
const reason = 'Cal definir TEST_DATABASE_URL per executar les proves d’integració.';

// La base de dades de proves s'ha d'utilitzar abans de carregar el client de
// Prisma (les importacions ESM s'evaluen abans del codi del mòdul).
if (urlTest) {
    process.env.DATABASE_URL = urlTest;
}

const { prisma } = await import('../../src/config/prisma.js');
const { AdminClaimsService } = await import('../../src/services/adminClaims.service.js');
const { PagamentService } = await import('../../src/services/pagament.service.js');

// Es simula la llista d'administradors per no dependre de Firebase.
AdminClaimsService.prototype.getAdminUids = async () => new Set<string>();

const CATEGORIA = 'cat-test';
const QUOTA = 'qc-test';
const USUARI_1 = 'usr-int-1';
const USUARI_2 = 'usr-int-2';
const USUARIS = [USUARI_1, USUARI_2];
const PERIODE = '2026-12';

const service = new PagamentService();

async function neteja() {
    // Els pagaments primer: són els que estan lligats a les remeses.
    await prisma.pagament.deleteMany({ where: { usuariId: { in: USUARIS } } });
    await prisma.remesa.deleteMany({ where: { idMissatge: { startsWith: 'REM-TEST' } } });
    await prisma.usuari.deleteMany({ where: { id: { in: USUARIS } } });
    await prisma.quotaConfig.deleteMany({ where: { id: QUOTA } });
    await prisma.categoria.deleteMany({ where: { id: CATEGORIA } });
}

async function prepara() {
    await neteja();

    await prisma.categoria.create({
        data: { id: CATEGORIA, tipus: 'SUB_20', anyNaixement: [], diesActivitat: [] },
    });

    await prisma.quotaConfig.create({
        data: {
            id: QUOTA,
            tipus: 'LLICENCIA',
            nom: 'Llicència de prova',
            preuBase: 45.5,
            temporadesAplicada: [],
            activa: true,
            categoriaId: CATEGORIA,
        },
    });

    for (const [index, id] of USUARIS.entries()) {
        await prisma.usuari.create({
            data: {
                id,
                numeroSoci: `8${index}`,
                emailPrincipal: `${id}@exemple.com`,
                dataNaixement: new Date('1990-05-04'),
                iban: 'ES9121000418450200051332',
                // L'estat d'administrador viu al claim `admin` de Firebase: un
                // usuari amb firebaseUid pot ser descartat en la generació.
                firebaseUid: `firebase-${id}`,
                nom: `Usuari ${index}`,
                cognom1: 'De',
                cognom2: 'Prova',
                // Els usuaris han de ser de la categoria perquè la generació
                // els trobi.
                categoriaId: CATEGORIA,
            },
        });
    }
}

describe('Generació de pagaments', { skip: urlTest ? false : reason }, () => {
    before(prepara);
    after(neteja);

    it('crea un pagament per usuari amb el període i la referència SEPA', async () => {
        const resultat = await service.createByCategories('LLICENCIA', {
            categoriaIds: [CATEGORIA],
            periodeFacturacio: PERIODE,
        });

        assert.equal(resultat.creats, 2);
        assert.equal(resultat.omesosJaExistents, 0);
        assert.deepEqual(resultat.omesosSenseQuotaActiva, []);

        const pagaments = await prisma.pagament.findMany({ where: { usuariId: { in: USUARIS } } });
        assert.equal(pagaments.length, 2);

        for (const pagament of pagaments) {
            assert.equal(pagament.periodeFacturacio, PERIODE);
            assert.equal(pagament.numeroIntent, 1);
            assert.equal(pagament.estat, 'PENDENT');
            assert.equal(pagament.remesaId, null);
            // L'EndToEndId és «PAG» + l'UUID sense guions (35 caràcters).
            assert.equal(pagament.idExtremAExtrem?.length, 35);
            assert.ok(pagament.idExtremAExtrem?.startsWith('PAG'));
            assert.equal(pagament.concepte, 'Quota «Llicència» · SUB_20 · 2026-12');
        }
    });

    it('és idempotent: una segona generació del mateix període no crea res', async () => {
        const resultat = await service.createByCategories('LLICENCIA', {
            categoriaIds: [CATEGORIA],
            periodeFacturacio: PERIODE,
        });

        assert.equal(resultat.creats, 0);
        assert.equal(resultat.omesosJaExistents, 2);

        const pagaments = await prisma.pagament.findMany({ where: { usuariId: { in: USUARIS } } });
        assert.equal(pagaments.length, 2);
    });

    it('rebutja un període que no té el format AAAA-MM', async () => {
        await assert.rejects(
            service.createByCategories('LLICENCIA', {
                categoriaIds: [CATEGORIA],
                periodeFacturacio: '2026/2027',
            }),
            /format AAAA-MM/,
        );

        await assert.rejects(
            service.createByCategories('LLICENCIA', {
                categoriaIds: [CATEGORIA],
                periodeFacturacio: '2026-13',
            }),
            /format AAAA-MM/,
        );

        // No s'ha creat cap pagament.
        const pagaments = await prisma.pagament.findMany({ where: { usuariId: { in: USUARIS } } });
        assert.equal(pagaments.length, 2);
    });

    it('torna a facturar un rebut anul·lat amb un intent nou', async () => {
        // Un rebut anul·lat no bloqueja el cobrament del mateix període, però el
        // rebut nou ha de dur un intent nou: l'índex únic
        // (usuariId, quotaConfigId, periodeFacturacio, numeroIntent) ho impedeix.
        const pagament = await prisma.pagament.findFirst({ where: { usuariId: USUARI_1 } });
        assert.ok(pagament);

        await prisma.pagament.update({
            where: { id: pagament.id },
            data: { estat: 'ANULLAT', periodeFacturacio: '2027-02' },
        });

        const resultat = await service.createByCategories('LLICENCIA', {
            categoriaIds: [CATEGORIA],
            periodeFacturacio: '2027-02',
        });

        // Els dos usuaris es facturen: l'anul·lat no bloqueja i l'altre encara
        // no tenia cap rebut del període.
        assert.equal(resultat.creats, 2);
        assert.equal(resultat.omesosJaExistents, 0);

        const rebuts = await prisma.pagament.findMany({
            where: { usuariId: USUARI_1, periodeFacturacio: '2027-02' },
            orderBy: { numeroIntent: 'asc' },
        });

        assert.equal(rebuts.length, 2);
        assert.deepEqual(rebuts.map((r) => r.numeroIntent), [1, 2]);
        assert.equal(rebuts[1]?.estat, 'PENDENT');

        // Es deixa el fixture tal com estava per a les proves següents.
        await prisma.pagament.deleteMany({
            where: { usuariId: { in: USUARIS }, periodeFacturacio: '2027-02', id: { not: pagament.id } },
        });
        await prisma.pagament.update({
            where: { id: pagament.id },
            data: { estat: 'PENDENT', periodeFacturacio: PERIODE },
        });
    });

    it('permet facturar el mateix mes per a un altre període', async () => {
        // Un altre mes és un altre període: l'usuari pot tenir un pagament de
        // la mateixa quota config per cada mes.
        const resultat = await service.createByCategories('LLICENCIA', {
            categoriaIds: [CATEGORIA],
            periodeFacturacio: '2026-11',
        });

        assert.equal(resultat.creats, 2);
        assert.equal(resultat.omesosJaExistents, 0);

        const pagaments = await prisma.pagament.findMany({
            where: { usuariId: { in: USUARIS } },
            orderBy: { periodeFacturacio: 'asc' },
        });

        assert.equal(pagaments.length, 4);
        assert.deepEqual(
            [...new Set(pagaments.map((pagament) => pagament.periodeFacturacio))],
            ['2026-11', '2026-12'],
        );
        // Cada rebut del mateix mes té el seu propi intent.
        for (const pagament of pagaments) {
            assert.equal(pagament.numeroIntent, 1);
        }
    });

    it('omet les categories sense quota activa i les informa', async () => {
        // Es desactiva la quota: la categoria queda sense quota facturable.
        await prisma.quotaConfig.update({ where: { id: QUOTA }, data: { activa: false } });

        const resultat = await service.createByCategories('LLICENCIA', {
            categoriaIds: [CATEGORIA],
            periodeFacturacio: '2027-01',
        });

        assert.equal(resultat.creats, 0);
        assert.equal(resultat.omesosSenseQuotaActiva.length, 1);
        assert.equal(resultat.omesosSenseQuotaActiva[0]?.categoriaTipus, 'SUB_20');

        await prisma.quotaConfig.update({ where: { id: QUOTA }, data: { activa: true } });
    });

    it('no crea pagaments per als administradors', async () => {
        // Simula un usuari administrador: es descarta en la generació.
        const original = AdminClaimsService.prototype.getAdminUids;
        AdminClaimsService.prototype.getAdminUids = async () => new Set<string>([`firebase-${USUARI_1}`]);

        try {
            const resultat = await service.createByCategories('LLICENCIA', {
                categoriaIds: [CATEGORIA],
                periodeFacturacio: '2027-02',
            });

            assert.equal(resultat.creats, 1);
        } finally {
            AdminClaimsService.prototype.getAdminUids = original;
        }
    });
});

describe('Edició, retorn i reintent', { skip: urlTest ? false : reason }, () => {
    before(prepara);
    after(neteja);

    it('edita l’import i el mètode d’un pagament pendent', async () => {
        await service.createByCategories('LLICENCIA', {
            categoriaIds: [CATEGORIA],
            periodeFacturacio: PERIODE,
        });

        const pagament = await prisma.pagament.findFirst({ where: { usuariId: USUARI_1 } });
        assert.ok(pagament);

        const actualitzat = await service.update(pagament.id, { preu: 40.555, metodePagament: 'BIZUM' });

        assert.equal(actualitzat.preu, 40.56);
        assert.equal(actualitzat.metodePagament, 'BIZUM');
    });

    it('no permet editar un pagament que no està pendent', async () => {
        const pagament = await prisma.pagament.findFirst({ where: { usuariId: USUARI_1 } });
        assert.ok(pagament);

        await prisma.pagament.update({ where: { id: pagament.id }, data: { estat: 'PAGAT' } });

        await assert.rejects(
            () => service.update(pagament.id, { preu: 10 }),
            /Només es pot editar un pagament en estat PENDENT/,
        );
    });

    it('marca un pagament pagat com a retornat i en conserva la remesa', async () => {
        const pagament = await prisma.pagament.findFirst({ where: { usuariId: USUARI_1 } });
        assert.ok(pagament);

        // Es simula que el pagament pertany a una remesa.
        const remesa = await prisma.remesa.create({
            data: {
                idMissatge: 'REM-TEST-000000000000',
                nom: 'Remesa de prova',
                dataCobrament: new Date('2026-12-20'),
                importTotal: 45.5,
                nombrePagaments: 1,
            },
        });

        await prisma.pagament.update({
            where: { id: pagament.id },
            data: { estat: 'PAGAT', dataPagament: new Date(), remesaId: remesa.id },
        });

        const retornat = await service.marcarRetornat(pagament.id, { motiu: 'AM04 - Saldo insuficient' });

        assert.equal(retornat.estat, 'RETORNAT');
        assert.equal(retornat.dataPagament, null);
        assert.equal(retornat.motiuRetorn, 'AM04 - Saldo insuficient');
        assert.ok(retornat.retornatEl);
        // La remesa no es toca: es conserva la traçabilitat comptable.
        assert.equal(retornat.remesaId, remesa.id);

        // El pagament deixa de tenir la remesa abans d'esborrar-la.
        await prisma.pagament.update({ where: { id: pagament.id }, data: { remesaId: null } });
        await prisma.remesa.delete({ where: { id: remesa.id } });
    });

    it('reintenta un rebut retornat amb un intent incrementat i una referència nova', async () => {
        const pagament = await prisma.pagament.findFirst({ where: { usuariId: USUARI_1 } });
        assert.ok(pagament);

        await prisma.pagament.update({
            where: { id: pagament.id },
            data: { estat: 'RETORNAT', retornatEl: new Date() },
        });

        const reintent = await service.reintentar(pagament.id, {
            metodePagament: 'SEPA',
            notaComissio: 'comissió 3 €',
        });

        assert.equal(reintent.numeroIntent, 2);
        assert.equal(reintent.estat, 'PENDENT');
        assert.equal(reintent.pagamentReintentatId, pagament.id);
        assert.equal(reintent.remesaId, null);
        // El rebut nou té la seva pròpia referència SEPA.
        assert.notEqual(reintent.idExtremAExtrem, pagament.idExtremAExtrem);
        assert.equal(reintent.idExtremAExtrem?.length, 35);
        assert.ok(reintent.concepte.startsWith('Reintent - '));
        assert.ok(reintent.concepte.includes('comissió 3 €'));

        // No es pot reintentar dues vegades el mateix rebut.
        await assert.rejects(
            () => service.reintentar(pagament.id, { metodePagament: 'SEPA' }),
            /ja té un reintent actiu/,
        );
    });

    it('rebutja un mètode de pagament invàlid en el reintent', async () => {
        const pagament = await prisma.pagament.findFirst({ where: { usuariId: USUARI_2 } });
        assert.ok(pagament);

        await prisma.pagament.update({
            where: { id: pagament.id },
            data: { estat: 'RETORNAT', retornatEl: new Date() },
        });

        await assert.rejects(
            () => service.reintentar(pagament.id, { metodePagament: 'BITCOIN' as never }),
            /Mètode de pagament invàlid/,
        );

        // No s'ha creat cap rebut.
        const rebuts = await prisma.pagament.findMany({
            where: { usuariId: USUARI_2, pagamentReintentatId: { not: null } },
        });
        assert.equal(rebuts.length, 0);
    });

    it('no esborra els pagaments que pertanyen a una remesa', async () => {
        const pagament = await prisma.pagament.findFirst({ where: { usuariId: USUARI_2 } });
        assert.ok(pagament);

        const remesa = await prisma.remesa.create({
            data: {
                idMissatge: 'REM-TEST-000000000001',
                nom: 'Remesa de prova 2',
                dataCobrament: new Date('2026-12-20'),
                importTotal: 45.5,
                nombrePagaments: 1,
            },
        });

        await prisma.pagament.update({ where: { id: pagament.id }, data: { remesaId: remesa.id } });

        const resultat = await service.deleteMany({ ids: [pagament.id] });

        assert.equal(resultat.deleted, 0);
        assert.equal(resultat.ambRemesa, 1);
        assert.ok(await prisma.pagament.findUnique({ where: { id: pagament.id } }));

        await prisma.pagament.update({ where: { id: pagament.id }, data: { remesaId: null } });
        await prisma.remesa.delete({ where: { id: remesa.id } });
    });
});

describe('Detall del pagament', { skip: urlTest ? false : reason }, () => {
    before(prepara);
    after(neteja);

    it('retorna tota la informació del rebut, amb les dades de l’usuari i de la quota', async () => {
        await service.createByCategories('LLICENCIA', {
            categoriaIds: [CATEGORIA],
            periodeFacturacio: PERIODE,
        });

        const pagament = await prisma.pagament.findFirst({ where: { usuariId: USUARI_1 } });
        assert.ok(pagament);

        const detall = await service.getDetall(pagament.id);

        assert.equal(detall.id, pagament.id);
        assert.equal(detall.preu, 45.5);
        assert.equal(detall.estat, 'PENDENT');
        assert.equal(detall.periodeFacturacio, PERIODE);
        assert.equal(detall.numeroIntent, 1);
        assert.equal(detall.usuariId, USUARI_1);
        assert.equal(detall.usuariEmail, `${USUARI_1}@exemple.com`);
        assert.equal(detall.quotaConfigNom, 'Llicència de prova');
        assert.equal(detall.quotaConfigPreuBase, 45.5);
        assert.equal(detall.categoriaTipus, 'SUB_20');
        // Encara no ha entrat en cap remesa.
        assert.equal(detall.remesaId, null);
        assert.deepEqual(detall.reintents, []);
    });

    it('inclou la remesa i els reintents del rebut', async () => {
        await service.createByCategories('LLICENCIA', {
            categoriaIds: [CATEGORIA],
            periodeFacturacio: PERIODE,
        });

        const pagament = await prisma.pagament.findFirst({ where: { usuariId: USUARI_1 } });
        assert.ok(pagament);

        const remesa = await prisma.remesa.create({
            data: {
                idMissatge: 'REM-TEST-000000000002',
                nom: 'Remesa del detall',
                dataCobrament: new Date('2026-12-20'),
                importTotal: 45.5,
                nombrePagaments: 1,
            },
        });
        await prisma.pagament.update({ where: { id: pagament.id }, data: { remesaId: remesa.id } });

        // Un reintent del rebut (una fila nova que apunta a l'original).
        const reintent = await prisma.pagament.create({
            data: {
                usuariId: USUARI_1,
                quotaConfigId: QUOTA,
                preu: 45.5,
                dataLimit: new Date('2026-12-15'),
                estat: 'PENDENT',
                concepte: 'Reintent - Quota «Llicència»',
                periodeFacturacio: PERIODE,
                numeroIntent: 2,
                pagamentReintentatId: pagament.id,
                idExtremAExtrem: 'PAG00000000000000000000000000000002',
            },
        });

        const detall = await service.getDetall(pagament.id);

        assert.equal(detall.remesaId, remesa.id);
        assert.equal(detall.remesaNom, 'Remesa del detall');
        assert.equal(detall.remesaIdMissatge, 'REM-TEST-000000000002');
        assert.equal(detall.remesaEstat, 'GENERADA');
        assert.equal(detall.reintents.length, 1);
        assert.equal(detall.reintents[0]?.id, reintent.id);
        assert.equal(detall.reintents[0]?.numeroIntent, 2);

        await prisma.pagament.delete({ where: { id: reintent.id } });
        await prisma.pagament.update({ where: { id: pagament.id }, data: { remesaId: null } });
        await prisma.remesa.delete({ where: { id: remesa.id } });
    });

    it('rebutja un pagament que no existeix', async () => {
        await assert.rejects(
            () => service.getDetall('00000000-0000-0000-0000-000000000000'),
            /El pagament no existeix/,
        );
    });
});
