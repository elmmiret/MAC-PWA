// Proves d'integració de les quotes configurades (necessiten una base de dades
// de proves).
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
    MOTIU_SALT,
    creaCategoria,
    creaPagament,
    creaQuota,
    creaUsuari,
    hiHaBaseDeDadesDeProves,
    neteja,
} from '../helpers/fixtures.js';

const { prisma } = await import('../../src/config/prisma.js');
const { QuotaConfigService } = await import('../../src/services/quotaConfig.service.js');
const { QuotaConfigsWithPaymentsError } = await import('../../src/repositories/quotaConfig.repository.js');

const service = new QuotaConfigService();

const CATEGORIA = 'cat-quota-test';
const CATEGORIA_2 = 'cat-quota-test-2';
const QUOTA = 'qc-quota-test';
const QUOTA_2 = 'qc-quota-test-2';
const QUOTA_3 = 'qc-quota-test-3';
const USUARI = 'usr-quota-1';

async function netejaQuotes() {
    await neteja(prisma, {
        usuaris: [USUARI],
        quotes: [QUOTA, QUOTA_2, QUOTA_3],
        categories: [CATEGORIA, CATEGORIA_2],
    });
}

async function preparaQuotes() {
    await netejaQuotes();

    await creaCategoria(prisma, { id: CATEGORIA, tipus: 'SUB_20' });
    await creaCategoria(prisma, { id: CATEGORIA_2, tipus: 'SUB_8' });
}

describe('Creació de quotes configurades', { skip: hiHaBaseDeDadesDeProves ? false : MOTIU_SALT }, () => {
    beforeEach(preparaQuotes);
    after(netejaQuotes);

    it('crea la quota inactiva i sense temporades', async () => {
        const quota = await service.create({
            nom: 'Llicència de prova',
            tipus: 'LLICENCIA',
            preuBase: 45.5,
            categoriaId: CATEGORIA,
        });

        assert.equal(quota.nom, 'Llicència de prova');
        assert.equal(quota.preuBase, 45.5);
        assert.equal(quota.activa, false);
        assert.deepEqual(quota.temporadesAplicada, []);
        assert.equal(quota.categoria, CATEGORIA);
        assert.equal(quota.categoriaTipus, 'SUB_20');
        assert.equal(quota.numPagaments, 0);
    });

    it('rebutja els camps obligatoris i un preu negatiu', async () => {
        await assert.rejects(
            () => service.create({ nom: '', tipus: 'LLICENCIA', preuBase: 10, categoriaId: CATEGORIA }),
            /nom, tipus, preuBase i categoriaId són obligatoris\./,
        );

        await assert.rejects(
            () => service.create({ nom: 'X', tipus: 'LLICENCIA', preuBase: -1, categoriaId: CATEGORIA }),
            /preuBase ha de ser un número positiu o zero\./,
        );

        await assert.rejects(
            () => service.create({ nom: 'X', tipus: 'LLICENCIA', preuBase: 10, categoriaId: 'cat-inexistent' }),
            /La categoria no existeix\./,
        );
    });

    it('rebutja un tipus de quota invàlid i un nom duplicat', async () => {
        await assert.rejects(
            () => service.create({
                nom: 'Quota tipus invàlid',
                tipus: 'BITCOIN' as never,
                preuBase: 10,
                categoriaId: CATEGORIA,
            }),
            /Tipus de quota invàlid: BITCOIN\./,
        );

        await service.create({
            nom: 'Quota duplicada',
            tipus: 'LLICENCIA',
            preuBase: 10,
            categoriaId: CATEGORIA,
        });

        await assert.rejects(
            () => service.create({
                nom: 'Quota duplicada',
                tipus: 'LLICENCIA',
                preuBase: 10,
                categoriaId: CATEGORIA,
            }),
            /Ja existeix una quota amb el nom «Quota duplicada»\./,
        );
    });
});

describe('Edició de quotes configurades', { skip: hiHaBaseDeDadesDeProves ? false : MOTIU_SALT }, () => {
    beforeEach(async () => {
        await preparaQuotes();
        await creaQuota(prisma, { id: QUOTA, nom: 'Quota de prova', categoriaId: CATEGORIA });
    });
    after(netejaQuotes);

    it('canvia el nom i la seqüència de pagament', async () => {
        const actualitzada = await service.update(QUOTA, { nom: 'Quota renomenada', tipusSequenciaDefecte: 'OOFF' });

        assert.equal(actualitzada.nom, 'Quota renomenada');
        assert.equal(actualitzada.tipusSequenciaDefecte, 'OOFF');
    });

    it('rebutja un nom buit, una seqüència invàlida o cap camp', async () => {
        await assert.rejects(
            () => service.update(QUOTA, { nom: '  ' }),
            /El nom no pot estar buit\./,
        );

        await assert.rejects(
            () => service.update(QUOTA, { tipusSequenciaDefecte: 'XXXX' as never }),
            /Seqüència de pagament invàlida: XXXX\./,
        );

        await assert.rejects(
            () => service.update(QUOTA, {}),
            /No s'ha indicat cap camp per editar\./,
        );
    });

    it('tradueix els errors de la base de dades', async () => {
        // Nom duplicat.
        await creaQuota(prisma, { id: QUOTA_2, nom: 'Quota germana', categoriaId: CATEGORIA });
        await assert.rejects(
            () => service.update(QUOTA, { nom: 'Quota germana' }),
            /Ja existeix una quota amb el nom «Quota germana»\./,
        );

        // Quota inexistent.
        await assert.rejects(
            () => service.update('qc-inexistent', { nom: 'Qualsevol' }),
            /QuotaConfig no trobada\./,
        );
    });
});

describe('Temporades de les quotes configurades', { skip: hiHaBaseDeDadesDeProves ? false : MOTIU_SALT }, () => {
    const ANY = new Date().getFullYear();

    beforeEach(async () => {
        await preparaQuotes();
        await creaQuota(prisma, { id: QUOTA, nom: 'Quota de prova', categoriaId: CATEGORIA });
    });
    after(netejaQuotes);

    it('afegeix una temporada vàlida', async () => {
        const quota = await service.addTemporades(QUOTA, { temporadesAplicada: [`${ANY - 1}-${ANY}`] });

        assert.deepEqual(quota.temporadesAplicada, [`${ANY - 1}-${ANY}`]);
    });

    it('rebutja un format de temporada invàlid', async () => {
        await assert.rejects(
            () => service.addTemporades(QUOTA, { temporadesAplicada: ['2026/2027'] }),
            /Temporada invàlida: 2026\/2027\. Format esperat: YYYY-YYYY\./,
        );

        // La temporada ha de tenir exactament un any de diferència.
        await assert.rejects(
            () => service.addTemporades(QUOTA, { temporadesAplicada: [`${ANY - 2}-${ANY}`] }),
            /ha de tenir exactament un any de diferència\./,
        );

        // No es poden acceptar temporades futures.
        await assert.rejects(
            () => service.addTemporades(QUOTA, { temporadesAplicada: [`${ANY + 2}-${ANY + 3}`] }),
            /és massa futura\./,
        );

        // Ni repetir-ne dins de la mateixa petició.
        await assert.rejects(
            () => service.addTemporades(QUOTA, {
                temporadesAplicada: [`${ANY - 1}-${ANY}`, `${ANY - 1}-${ANY}`],
            }),
            /No es poden repetir temporades\./,
        );

        // Ni repetir-ne una que ja hi ha.
        await service.addTemporades(QUOTA, { temporadesAplicada: [`${ANY - 1}-${ANY}`] });
        await assert.rejects(
            () => service.addTemporades(QUOTA, { temporadesAplicada: [`${ANY - 1}-${ANY}`] }),
            /Una temporada ja existeix a la QuotaConfig\./,
        );
    });

    it('exigeix com a mínim una temporada', async () => {
        await assert.rejects(
            () => service.addTemporades(QUOTA, { temporadesAplicada: [] }),
            /Cal indicar almenys una temporada\./,
        );
    });

    it('elimina les temporades i informa de les que no existien', async () => {
        await service.addTemporades(QUOTA, { temporadesAplicada: [`${ANY - 1}-${ANY}`] });

        const resultat = await service.removeTemporades(QUOTA, {
            temporadesAplicada: [`${ANY - 1}-${ANY}`, `${ANY - 2}-${ANY - 1}`],
        });

        assert.deepEqual(resultat.removed, [`${ANY - 1}-${ANY}`]);
        // La temporada que no hi era no és un error: s'informa.
        assert.deepEqual(resultat.notFound, [`${ANY - 2}-${ANY - 1}`]);
        assert.deepEqual(resultat.quotaConfig.temporadesAplicada, []);
    });
});

describe('Activació i esborrat de quotes configuradas', {
    skip: hiHaBaseDeDadesDeProves ? false : MOTIU_SALT,
}, () => {
    beforeEach(preparaQuotes);
    after(netejaQuotes);

    it('activar una quota desactiva la germana del mateix tipus i categoria', async () => {
        await creaQuota(prisma, { id: QUOTA, nom: 'Quota activa', categoriaId: CATEGORIA });
        await creaQuota(prisma, { id: QUOTA_2, nom: 'Quota germana', categoriaId: CATEGORIA });

        const resultat = await service.activate(QUOTA);

        assert.equal(resultat.quotaConfig.activa, true);
        assert.equal(resultat.deactivated.length, 1);
        assert.equal(resultat.deactivated[0]?.id, QUOTA_2);
        assert.equal(resultat.deactivated[0]?.activa, false);

        // Una quota d'un altre tipus no s'ha de desactivar.
        await creaQuota(prisma, {
            id: QUOTA_3,
            nom: 'Quota d’activitat',
            tipus: 'ACTIVITAT',
            categoriaId: CATEGORIA,
            activa: true,
        });
        await service.activate(QUOTA);
        const altra = await prisma.quotaConfig.findUnique({ where: { id: 'qc-quota-test-3' } });
        assert.equal(altra?.activa, true);
    });

    it('desactiva una quota', async () => {
        await creaQuota(prisma, { id: QUOTA, nom: 'Quota activa', categoriaId: CATEGORIA, activa: true });

        const quota = await service.deactivate(QUOTA);
        assert.equal(quota.activa, false);
    });

    it('elimina les quotes indicades', async () => {
        await creaQuota(prisma, { id: QUOTA, nom: 'Quota a esborrar', categoriaId: CATEGORIA });

        await service.deleteMany({ ids: [QUOTA] });

        assert.equal(await prisma.quotaConfig.count({ where: { id: QUOTA } }), 0);
    });

    it('no elimina una quota que té rebuts associats', async () => {
        await creaQuota(prisma, { id: QUOTA, nom: 'Quota amb rebuts', categoriaId: CATEGORIA });
        await creaUsuari(prisma, { id: USUARI, numeroSoci: '6001' });
        await creaPagament(prisma, { id: 'pag-quota-1', usuariId: USUARI, quotaConfigId: QUOTA });

        await assert.rejects(
            () => service.deleteMany({ ids: [QUOTA] }),
            (error: unknown) => {
                assert.ok(error instanceof QuotaConfigsWithPaymentsError);
                assert.deepEqual(error.quotaConfigIds, [QUOTA]);
                return true;
            },
        );

        // La quota segueix existint.
        assert.equal(await prisma.quotaConfig.count({ where: { id: QUOTA } }), 1);
    });

    it('exigeix com a mínim un id per esborrar', async () => {
        await assert.rejects(
            () => service.deleteMany({ ids: [] }),
            /Cal indicar almenys un id\./,
        );
    });
});

describe('Consulta i llistat paginat de quotes configuradas', {
    skip: hiHaBaseDeDadesDeProves ? false : MOTIU_SALT,
}, () => {
    const ANY = new Date().getFullYear();

    beforeEach(async () => {
        await preparaQuotes();

        await creaQuota(prisma, {
            id: QUOTA,
            nom: 'Llicència A',
            categoriaId: CATEGORIA,
            activa: true,
            preuBase: 50,
            temporadesAplicada: [`${ANY - 1}-${ANY}`],
        });
        await creaQuota(prisma, {
            id: QUOTA_2,
            nom: 'Llicència B',
            categoriaId: CATEGORIA,
            activa: false,
            preuBase: 20,
        });
        await creaQuota(prisma, {
            id: QUOTA_3,
            nom: 'Activitat A',
            tipus: 'ACTIVITAT',
            categoriaId: CATEGORIA_2,
            activa: true,
            preuBase: 80,
        });
    });
    after(netejaQuotes);

    it('retorna la quota pel seu id, nom o tipus', async () => {
        const perId = await service.getById(QUOTA);
        assert.equal(perId.nom, 'Llicència A');

        const perNom = await service.getByName('Llicència B');
        assert.equal(perNom.id, QUOTA_2);

        const perTipus = await service.getByType('ACTIVITAT');
        assert.equal(perTipus.length, 1);
        assert.equal(perTipus[0]?.nom, 'Activitat A');

        await assert.rejects(
            () => service.getById('qc-inexistent'),
            /QuotaConfig no trobada\./,
        );
    });

    it('llista les quotes de manera paginada, sense repeticions', async () => {
        const primera = await service.obtenirQuotaConfigsPaginats({ limit: 2, filters: {} });

        assert.equal(primera.data.length, 2);
        assert.equal(primera.total, 3);
        assert.ok(primera.nextCursor);

        const segona = await service.obtenirQuotaConfigsPaginats({
            limit: 2,
            cursor: primera.nextCursor ?? undefined,
            filters: {},
        });

        assert.equal(segona.data.length, 1);
        assert.equal(segona.nextCursor, null);

        const noms = [...primera.data, ...segona.data].map((quota) => quota.nom);
        assert.equal(new Set(noms).size, 3);
    });

    it('filtra per estat, nom, tipus, temporada i preu mínim', async () => {
        const actives = await service.obtenirQuotaConfigsPaginats({ limit: 10, filters: { activa: 'actives' } });
        assert.equal(actives.total, 2);

        const inactives = await service.obtenirQuotaConfigsPaginats({ limit: 10, filters: { activa: 'inactives' } });
        assert.equal(inactives.total, 1);

        // La cerca al nom és parcial.
        const perNom = await service.obtenirQuotaConfigsPaginats({ limit: 10, filters: { nom: 'Llicència' } });
        assert.equal(perNom.total, 2);

        const perTipus = await service.obtenirQuotaConfigsPaginats({ limit: 10, filters: { tipus: 'ACTIVITAT' } });
        assert.equal(perTipus.total, 1);

        const perTemporada = await service.obtenirQuotaConfigsPaginats({
            limit: 10,
            filters: { temporada: `${ANY - 1}-${ANY}` },
        });
        assert.equal(perTemporada.total, 1);

        const perPreu = await service.obtenirQuotaConfigsPaginats({ limit: 10, filters: { preuMinim: 50 } });
        assert.equal(perPreu.total, 2);
    });

    it('rebutja un cursor que no existeix', async () => {
        await assert.rejects(
            () => service.obtenirQuotaConfigsPaginats({ limit: 10, cursor: 'Quota inexistent', filters: {} }),
            /cursor ja no és vàlid/i,
        );
    });
});
