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
import { after, before, beforeEach, describe, it } from 'node:test';

import {
    IBAN_VALID,
    MOTIU_SALT,
    creaCategoria,
    creaQuota,
    creaUsuari,
    hiHaBaseDeDadesDeProves,
    neteja as netejaRegistres,
} from '../helpers/fixtures.js';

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
    await netejaRegistres(prisma, {
        usuaris: USUARIS,
        quotes: [QUOTA],
        categories: [CATEGORIA],
        prefixIdMissatge: 'REM-TEST',
    });
}

async function prepara() {
    await neteja();

    await creaCategoria(prisma, { id: CATEGORIA, tipus: 'SUB_20' });

    await creaQuota(prisma, {
        id: QUOTA,
        nom: 'Llicència de prova',
        categoriaId: CATEGORIA,
    });

    for (const [index, id] of USUARIS.entries()) {
        await creaUsuari(prisma, {
            id,
            numeroSoci: `8${index}`,
            firebaseUid: `firebase-${id}`,
            nom: `Usuari ${index}`,
            cognom1: 'De',
            cognom2: 'Prova',
            // Els usuaris han de ser de la categoria perquè la generació
            // els trobi.
            categoriaId: CATEGORIA,
            iban: IBAN_VALID,
        });
    }
}

describe('Generació de pagaments', { skip: hiHaBaseDeDadesDeProves ? false : MOTIU_SALT }, () => {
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

describe('Edició, retorn i reintent', { skip: hiHaBaseDeDadesDeProves ? false : MOTIU_SALT }, () => {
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

describe('Detall del pagament', { skip: hiHaBaseDeDadesDeProves ? false : MOTIU_SALT }, () => {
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

describe('Previsualització de la generació', { skip: hiHaBaseDeDadesDeProves ? false : MOTIU_SALT }, () => {
    beforeEach(prepara);
    after(neteja);

    it('resumeix quants rebuts es crearan per categoria', async () => {
        const preview = await service.previewByCategories('LLICENCIA', {
            categoriaIds: [CATEGORIA],
            periodeFacturacio: PERIODE,
        });

        assert.equal(preview.tipus, 'LLICENCIA');
        assert.equal(preview.combinacionsFaltants.length, 0);
        assert.equal(preview.resum.length, 1);
        assert.equal(preview.resum[0]?.categoriaId, CATEGORIA);
        assert.equal(preview.resum[0]?.categoriaTipus, 'SUB_20');
        assert.equal(preview.resum[0]?.quotaConfigNom, 'Llicència de prova');
        assert.equal(preview.resum[0]?.preuBase, 45.5);
        // Els dos usuaris de la categoria.
        assert.equal(preview.resum[0]?.numUsuaris, 2);
        assert.equal(preview.resum[0]?.numUsuarisJaExistents, 0);
    });

    it('informa de les categories que no tenen quota activa', async () => {
        await prisma.quotaConfig.update({ where: { id: QUOTA }, data: { activa: false } });

        const preview = await service.previewByCategories('LLICENCIA', {
            categoriaIds: [CATEGORIA],
            periodeFacturacio: PERIODE,
        });

        assert.equal(preview.resum.length, 0);
        assert.equal(preview.combinacionsFaltants.length, 1);
        assert.equal(preview.combinacionsFaltants[0]?.categoriaId, CATEGORIA);
        assert.equal(preview.combinacionsFaltants[0]?.tipus, 'LLICENCIA');

        await prisma.quotaConfig.update({ where: { id: QUOTA }, data: { activa: true } });
    });

    it('compta els usuaris que ja tenen un rebut del mateix període', async () => {
        await service.createByCategories('LLICENCIA', {
            categoriaIds: [CATEGORIA],
            periodeFacturacio: PERIODE,
        });

        const preview = await service.previewByCategories('LLICENCIA', {
            categoriaIds: [CATEGORIA],
            periodeFacturacio: PERIODE,
        });

        assert.equal(preview.resum[0]?.numUsuaris, 2);
        assert.equal(preview.resum[0]?.numUsuarisJaExistents, 2);
    });

    it('rebutja una categoria buida, inexistent o un tipus invàlid', async () => {
        await assert.rejects(
            () => service.previewByCategories('LLICENCIA', { categoriaIds: [], periodeFacturacio: PERIODE }),
            /Cal indicar almenys una categoria\./,
        );

        await assert.rejects(
            () => service.previewByCategories('LLICENCIA', {
                categoriaIds: ['cat-inexistent'],
                periodeFacturacio: PERIODE,
            }),
            /Categoria\/s no trobada\/s: cat-inexistent\./,
        );

        await assert.rejects(
            () => service.previewByCategories('BITCOIN', {
                categoriaIds: [CATEGORIA],
                periodeFacturacio: PERIODE,
            }),
            /Tipus de quota invàlid: BITCOIN\./,
        );
    });
});

describe('Accions massives sobre els pagaments', { skip: hiHaBaseDeDadesDeProves ? false : MOTIU_SALT }, () => {
    beforeEach(prepara);
    after(neteja);

    it('marca com a pagats els rebuts seleccionats i hi posa la data', async () => {
        await service.createByCategories('LLICENCIA', {
            categoriaIds: [CATEGORIA],
            periodeFacturacio: PERIODE,
        });

        const pagaments = await prisma.pagament.findMany({ where: { usuariId: { in: USUARIS } } });
        const actualitzats = await service.markPaid({ ids: pagaments.map((pagament) => pagament.id) });

        assert.equal(actualitzats, 2);
        for (const pagament of await prisma.pagament.findMany({ where: { usuariId: { in: USUARIS } } })) {
            assert.equal(pagament.estat, 'PAGAT');
            assert.ok(pagament.dataPagament);
        }
    });

    it('marca com a cancel·lats els rebuts seleccionats sense data de pagament', async () => {
        await service.createByCategories('LLICENCIA', {
            categoriaIds: [CATEGORIA],
            periodeFacturacio: PERIODE,
        });

        const pagaments = await prisma.pagament.findMany({ where: { usuariId: { in: USUARIS } } });
        const actualitzats = await service.markCanceled({ ids: pagaments.map((pagament) => pagament.id) });

        assert.equal(actualitzats, 2);
        for (const pagament of await prisma.pagament.findMany({ where: { usuariId: { in: USUARIS } } })) {
            assert.equal(pagament.estat, 'ANULLAT');
            assert.equal(pagament.dataPagament, null);
        }
    });

    it('no canvia res si algun dels rebuts no està pendent', async () => {
        await service.createByCategories('LLICENCIA', {
            categoriaIds: [CATEGORIA],
            periodeFacturacio: PERIODE,
        });

        const pagaments = await prisma.pagament.findMany({ where: { usuariId: { in: USUARIS } } });
        const [primer, segon] = pagaments;
        assert.ok(primer);
        assert.ok(segon);

        // Un dels rebuts ja està pagat.
        await prisma.pagament.update({
            where: { id: primer.id },
            data: { estat: 'PAGAT' },
        });

        await assert.rejects(
            () => service.markPaid({ ids: pagaments.map((pagament) => pagament.id) }),
            /Tots els pagaments han d'estar en estat PENDENT: 1 no ho estan\./,
        );

        // L'altre rebut no s'ha canviat: l'operació és tot o res.
        const altre = await prisma.pagament.findUnique({ where: { id: segon.id } });
        assert.equal(altre?.estat, 'PENDENT');
    });

    it('informa dels rebuts que no existeixen', async () => {
        await assert.rejects(
            () => service.markPaid({ ids: ['pag-inexistent'] }),
            /Aquests pagaments no existeixen: pag-inexistent\./,
        );
    });

    it('resol la selecció amb els filtres de la llista', async () => {
        await service.createByCategories('LLICENCIA', {
            categoriaIds: [CATEGORIA],
            periodeFacturacio: PERIODE,
        });

        // Els filtres de la llista apliquen a tots els rebuts que els compleixen.
        const actualitzats = await service.markPaid({ filtres: { periodeFacturacio: PERIODE } });
        assert.equal(actualitzats, 2);

        // Un filtre que no correspon a cap rebut no en canvia cap.
        const cap = await service.markCanceled({ filtres: { periodeFacturacio: '2020-01' } });
        assert.equal(cap, 0);
    });

    it('exigeix una selecció i no deixa esborrar tota la taula', async () => {
        await assert.rejects(
            () => service.markPaid({}),
            /Cal indicar almenys un pagament\./,
        );

        await assert.rejects(
            () => service.deleteMany({}),
            /Cal indicar almenys un pagament\./,
        );

        // sense filtres, no es pot esborrar la llista sencera.
        await assert.rejects(
            () => service.deleteMany({ filtres: {} }),
            /Cal filtrar la llista per poder eliminar els pagaments\./,
        );
    });

    it('esborra els rebuts seleccionats', async () => {
        await service.createByCategories('LLICENCIA', {
            categoriaIds: [CATEGORIA],
            periodeFacturacio: PERIODE,
        });

        const pagaments = await prisma.pagament.findMany({ where: { usuariId: { in: USUARIS } } });
        const resultat = await service.deleteMany({ ids: [pagaments[0]?.id ?? ''] });

        assert.equal(resultat.deleted, 1);
        assert.equal(resultat.ambRemesa, 0);
    });
});

describe('Llista paginada de pagaments', { skip: hiHaBaseDeDadesDeProves ? false : MOTIU_SALT }, () => {
    beforeEach(prepara);
    after(neteja);

    it('retorna la pàgina, el total i el cursor, sense repeticions', async () => {
        await service.createByCategories('LLICENCIA', {
            categoriaIds: [CATEGORIA],
            periodeFacturacio: PERIODE,
        });

        const primera = await service.obtenirPagamentsPaginats({ limit: 1, filters: {} });

        assert.equal(primera.data.length, 1);
        assert.equal(primera.total, 2);
        assert.ok(primera.nextCursor);

        const segona = await service.obtenirPagamentsPaginats({
            limit: 1,
            cursor: primera.nextCursor ?? undefined,
            filters: {},
        });

        assert.equal(segona.data.length, 1);
        assert.equal(segona.nextCursor, null);
        assert.notEqual(primera.data[0]?.id, segona.data[0]?.id);
    });

    it('filtra per estat, tipus de quota, mètode i període', async () => {
        await service.createByCategories('LLICENCIA', {
            categoriaIds: [CATEGORIA],
            periodeFacturacio: PERIODE,
        });

        const perPeriode = await service.obtenirPagamentsPaginats({
            limit: 10,
            filters: { periodeFacturacio: PERIODE },
        });
        assert.equal(perPeriode.total, 2);

        const perTipus = await service.obtenirPagamentsPaginats({
            limit: 10,
            filters: { tipus: 'LLICENCIA' },
        });
        assert.equal(perTipus.total, 2);

        const perMetode = await service.obtenirPagamentsPaginats({
            limit: 10,
            filters: { metodePagament: 'SEPA' },
        });
        assert.equal(perMetode.total, 2);

        // Cap rebut no està pagat encara.
        const perEstat = await service.obtenirPagamentsPaginats({
            limit: 10,
            filters: { estat: 'PENDENT' },
        });
        assert.equal(perEstat.total, 2);

        const perEstatBuit = await service.obtenirPagamentsPaginats({
            limit: 10,
            filters: { estat: 'PAGAT' },
        });
        assert.equal(perEstatBuit.total, 0);
    });

    it('filtra pel número de soci i per la referència SEPA', async () => {
        await service.createByCategories('LLICENCIA', {
            categoriaIds: [CATEGORIA],
            periodeFacturacio: PERIODE,
        });

        // El número de soci és exacte: «8» no correspon al «80» ni al «81».
        const perNumero = await service.obtenirPagamentsPaginats({
            limit: 10,
            filters: { numeroSoci: '80' },
        });
        assert.equal(perNumero.total, 1);

        const perNumeroInexistent = await service.obtenirPagamentsPaginats({
            limit: 10,
            filters: { numeroSoci: '8' },
        });
        assert.equal(perNumeroInexistent.total, 0);

        // La referència SEPA és la del rebut.
        const pagament = await prisma.pagament.findFirst({ where: { usuariId: USUARI_1 } });
        const perReferencia = await service.obtenirPagamentsPaginats({
            limit: 10,
            filters: { referencia: pagament?.idExtremAExtrem ?? '' },
        });
        assert.equal(perReferencia.total, 1);
        assert.equal(perReferencia.data[0]?.id, pagament?.id);
    });

    it('rebutja un cursor que no existeix', async () => {
        await assert.rejects(
            () => service.obtenirPagamentsPaginats({ limit: 10, cursor: 'cursor-inventat', filters: {} }),
            /cursor ja no és vàlid/i,
        );
    });
});

describe('Els meus pagaments (llista paginada)', { skip: hiHaBaseDeDadesDeProves ? false : MOTIU_SALT }, () => {
    beforeEach(prepara);
    after(neteja);

    it('retorna només els rebuts de l’usuari i pagina amb cursor', async () => {
        await service.createByCategories('LLICENCIA', {
            categoriaIds: [CATEGORIA],
            periodeFacturacio: PERIODE,
        });

        // L'usuari 1 només ha de veure els seus rebuts, encara que n'hi hagi
        // d'un altre usuari al club.
        const primera = await service.obtenirMePagamentsPaginats({
            limit: 1,
            filters: {},
            firebaseUid: 'firebase-usr-int-1',
        });

        assert.equal(primera.data.length, 1);
        assert.equal(primera.total, 1);
        assert.equal(primera.nextCursor, null);

        // L'altre usuari té el seu propi rebut.
        const altre = await service.obtenirMePagamentsPaginats({
            limit: 10,
            filters: {},
            firebaseUid: 'firebase-usr-int-2',
        });
        assert.equal(altre.total, 1);
        assert.notEqual(altre.data[0]?.id, primera.data[0]?.id);
    });

    it('aplica els filtres als rebuts de l’usuari', async () => {
        await service.createByCategories('LLICENCIA', {
            categoriaIds: [CATEGORIA],
            periodeFacturacio: PERIODE,
        });

        const perPeriode = await service.obtenirMePagamentsPaginats({
            limit: 10,
            filters: { periodeFacturacio: PERIODE },
            firebaseUid: 'firebase-usr-int-1',
        });
        assert.equal(perPeriode.total, 1);

        const perPeriodeInexistent = await service.obtenirMePagamentsPaginats({
            limit: 10,
            filters: { periodeFacturacio: '2020-01' },
            firebaseUid: 'firebase-usr-int-1',
        });
        assert.equal(perPeriodeInexistent.total, 0);

        const perEstat = await service.obtenirMePagamentsPaginats({
            limit: 10,
            filters: { estat: 'PAGAT' },
            firebaseUid: 'firebase-usr-int-1',
        });
        assert.equal(perEstat.total, 0);
    });

    it('rebutja un cursor que no existeix', async () => {
        await assert.rejects(
            () => service.obtenirMePagamentsPaginats({
                limit: 10,
                cursor: 'cursor-inventat',
                filters: {},
                firebaseUid: 'firebase-usr-int-1',
            }),
            /cursor ja no és vàlid/i,
        );
    });
});
