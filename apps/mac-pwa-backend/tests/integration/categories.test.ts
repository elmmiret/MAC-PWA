// Proves d'integració de les categories (necessiten una base de dades de proves).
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
    creaQuota,
    creaUsuari,
    hiHaBaseDeDadesDeProves,
    neteja,
} from '../helpers/fixtures.js';

const { prisma } = await import('../../src/config/prisma.js');
const { AdminClaimsService } = await import('../../src/services/adminClaims.service.js');
const { CategoriaService } = await import('../../src/services/categoria.service.js');

// Es simula la llista d'administradors per no dependre de Firebase.
AdminClaimsService.prototype.getAdminUids = async () => new Set<string>();

const service = new CategoriaService();

// Categories de la prova. Els tipus són de l'enum TCategoria i cada fitxer de
// proves usa els seus, de manera que no es xoquen entre ells.
const CATEGORIA = 'cat-cat-test';
const CATEGORIA_2 = 'cat-cat-test-2';
const QUOTA = 'qc-cat-test';
const RANKING = 'rank-cat-test';
const PROVA = 'prova-cat-test';
const USUARIS = ['usr-cat-1', 'usr-cat-2'];

// Els tipus de categoria que crea el servei en aquestes proves. S'esborren
// pel tipus perquè el servei genera el seu propi id.
const TIPUS_CATEGORIES = [
    'SUB_8',
    'SUB_20',
    'SUB_23',
    'SENIOR',
    'MASTER',
    'G_A_S',
    'INDIVIDUAL',
    'NO_ATLETA',
];

async function netejaCategories() {
    await neteja(prisma, {
        usuaris: USUARIS,
        quotes: [QUOTA],
        categories: [CATEGORIA, CATEGORIA_2],
        tipusCategoria: TIPUS_CATEGORIES,
        proves: [PROVA],
    });
}

describe('Creació de categories', { skip: hiHaBaseDeDadesDeProves ? false : MOTIU_SALT }, () => {
    beforeEach(netejaCategories);
    after(netejaCategories);

    it('calcula els anys de naixement de les categories oficials', async () => {
        const categoria = await service.create({
            tipus: 'SUB_20',
            diesActivitat: ['DILLUNS', 'DIMECRES'],
        });

        const anyActual = new Date().getFullYear();
        assert.deepEqual(categoria.anyNaixement, [anyActual - 19, anyActual - 18]);
        // Els dies es desen en l'ordre canònic de la setmana.
        assert.deepEqual(categoria.diesActivitat, ['DILLUNS', 'DIMECRES']);
        assert.equal(categoria.numUsuarisNoAdmin, 0);
    });

    it('no calcula anys de naixement per a les categories no oficials', async () => {
        const categoria = await service.create({
            tipus: 'G_A_S',
            diesActivitat: [],
        });

        assert.deepEqual(categoria.anyNaixement, []);
    });

    it('rebutja un tipus que no és una categoria vàlida', async () => {
        await assert.rejects(
            () => service.create({ tipus: 'SUB_30', diesActivitat: [] }),
            /El tipus «SUB_30» no és una categoria vàlida\./,
        );
    });

    it('rebutja un tipus duplicat', async () => {
        await service.create({ tipus: 'INDIVIDUAL', diesActivitat: [] });

        await assert.rejects(
            () => service.create({ tipus: 'INDIVIDUAL', diesActivitat: [] }),
            /Ja existeix una categoria amb el tipus «INDIVIDUAL»\./,
        );
    });

    it('normalitza els dies d’activitat i rebutja els que no són dies de la setmana', async () => {
        // Accepta qualsevol capitalització, elimina duplicats i deixa l'ordre canònic.
        const categoria = await service.create({
            tipus: 'NO_ATLETA',
            diesActivitat: ['divendres', 'Dilluns', 'DIVENDRES', 'dimecres'],
        });

        assert.deepEqual(categoria.diesActivitat, ['DILLUNS', 'DIMECRES', 'DIVENDRES']);

        await assert.rejects(
            () => service.create({ tipus: 'SENIOR', diesActivitat: ['DILLUNS', 'DISSABTE'] }),
            /El valor «DISSABTE» no és un dia entre setmana\./,
        );
    });

    it('rebutja unes hores incoherents', async () => {
        await assert.rejects(
            () => service.create({
                tipus: 'MASTER',
                diesActivitat: [],
                horaEntrada: '18:00',
                horaSortida: '17:00',
            }),
            /L'hora d'entrada ha de ser anterior o igual a l'hora de sortida\./,
        );

        await assert.rejects(
            () => service.create({ tipus: 'MASTER', diesActivitat: [], horaEntrada: '25:00' }),
            /Hora invàlida: 25:00\./,
        );
    });
});

describe('Consulta de categories', { skip: hiHaBaseDeDadesDeProves ? false : MOTIU_SALT }, () => {
    beforeEach(async () => {
        await netejaCategories();
        await creaCategoria(prisma, { id: CATEGORIA, tipus: 'SUB_23' });
        await creaCategoria(prisma, { id: CATEGORIA_2, tipus: 'SUB_8' });
    });
    after(netejaCategories);

    it('retorna les categories en l’ordre lògic de l’enum', async () => {
        const categories = await service.getAll();

        // SUB_8 va abans que SUB_23, encara que l'ordre intern de l'enum de
        // PostgreSQL sigui un altre.
        const tipus = categories.map((categoria) => categoria.tipus);
        assert.ok(tipus.indexOf('SUB_8') < tipus.indexOf('SUB_23'));
    });

    it('retorna una categoria pel seu id o pel seu tipus', async () => {
        const perId = await service.getById(CATEGORIA);
        assert.equal(perId.tipus, 'SUB_23');

        const perTipus = await service.getByType('SUB_8');
        assert.equal(perTipus.id, CATEGORIA_2);
    });

    it('no trova una categoria que no existeix', async () => {
        await assert.rejects(
            () => service.getById('cat-inexistent'),
            /Categoria no trobada\./,
        );
        await assert.rejects(
            () => service.getByType('G_A_S'),
            /Categoria no trobada\./,
        );
    });

    it('retorna la categoria de l’usuari autenticat', async () => {
        await creaUsuari(prisma, {
            id: 'usr-cat-1',
            numeroSoci: '5001',
            firebaseUid: 'firebase-usr-cat-1',
            categoriaId: CATEGORIA,
        });

        const me = await service.getCurrentCategoria('firebase-usr-cat-1');
        assert.equal(me.tipus, 'SUB_23');

        await assert.rejects(
            () => service.getCurrentCategoria('firebase-inexistent'),
            /Categoria no trobada\./,
        );
    });
});

describe('Edició de categories', { skip: hiHaBaseDeDadesDeProves ? false : MOTIU_SALT }, () => {
    beforeEach(async () => {
        await netejaCategories();
        await creaCategoria(prisma, { id: CATEGORIA, tipus: 'SUB_23' });
    });
    after(netejaCategories);

    it('canvia els dies, les hores i els detalls', async () => {
        const actualitzada = await service.update(CATEGORIA, {
            diesActivitat: ['DIJOUS'],
            horaEntrada: '18:00',
            horaSortida: '20:00',
            detalls: 'Entrenament de paddle',
        });

        assert.deepEqual(actualitzada.diesActivitat, ['DIJOUS']);
        assert.equal(actualitzada.horaEntrada, '18:00:00');
        assert.equal(actualitzada.horaSortida, '20:00:00');
        assert.equal(actualitzada.detalls, 'Entrenament de paddle');
        // El tipus no es pot canviar: és la identitat de la categoria.
        assert.equal(actualitzada.tipus, 'SUB_23');
    });

    it('rebutja unes hores incoherents', async () => {
        await assert.rejects(
            () => service.update(CATEGORIA, { horaEntrada: '19:00', horaSortida: '18:00' }),
            /L'hora d'entrada ha de ser anterior o igual a l'hora de sortida\./,
        );
    });
});

describe('Assignació d’usuaris a categories', { skip: hiHaBaseDeDadesDeProves ? false : MOTIU_SALT }, () => {
    beforeEach(async () => {
        await netejaCategories();
        await creaCategoria(prisma, { id: CATEGORIA, tipus: 'SUB_23' });
        await creaUsuari(prisma, { id: 'usr-cat-1', numeroSoci: '5101' });
        await creaUsuari(prisma, { id: 'usr-cat-2', numeroSoci: '5102' });
    });
    after(netejaCategories);

    it('assigna i desassigna els usuaris', async () => {
        const assignada = await service.setUsers(CATEGORIA, { usuariIds: ['usr-cat-1'] });
        assert.deepEqual(assignada.usuaris, ['usr-cat-1']);
        assert.equal(assignada.numUsuarisNoAdmin, 1);

        const desassignada = await service.unsetUsers(CATEGORIA, { usuariIds: ['usr-cat-1'] });
        assert.deepEqual(desassignada.usuaris, []);
    });

    it('rebutja una llista d’usuaris buida o amb usuaris inexistents', async () => {
        await assert.rejects(
            () => service.setUsers(CATEGORIA, { usuariIds: [] }),
            /Cal indicar almenys un usuari\./,
        );

        await assert.rejects(
            () => service.setUsers(CATEGORIA, { usuariIds: ['usr-inexistent'] }),
            /Un o més usuaris no existeixen\./,
        );
    });

    it('compta només els usuaris que no són administradors', async () => {
        const original = AdminClaimsService.prototype.getAdminUids;
        AdminClaimsService.prototype.getAdminUids = async () => new Set<string>(['firebase-usr-cat-1']);

        try {
            await prisma.usuari.update({
                where: { id: 'usr-cat-1' },
                data: { firebaseUid: 'firebase-usr-cat-1', categoriaId: CATEGORIA },
            });
            await prisma.usuari.update({
                where: { id: 'usr-cat-2' },
                data: { categoriaId: CATEGORIA },
            });

            const categoria = await service.getById(CATEGORIA);
            // Els dos usuaris hi són, però l'administrador no compta.
            assert.equal(categoria.usuaris.length, 2);
            assert.equal(categoria.numUsuarisNoAdmin, 1);
        } finally {
            AdminClaimsService.prototype.getAdminUids = original;
        }
    });
});

describe('Esborrat de categories', { skip: hiHaBaseDeDadesDeProves ? false : MOTIU_SALT }, () => {
    beforeEach(async () => {
        await netejaCategories();
        await creaCategoria(prisma, { id: CATEGORIA, tipus: 'SUB_23' });
    });
    after(netejaCategories);

    it('elimina la categoria i deixa els seus usuaris sense categoria', async () => {
        await creaUsuari(prisma, { id: 'usr-cat-1', numeroSoci: '5201', categoriaId: CATEGORIA });

        await service.delete(CATEGORIA);

        assert.equal(await prisma.categoria.count({ where: { id: CATEGORIA } }), 0);
        // La clau forana és ON DELETE SET NULL: l'usuari es queda sense categoria.
        const usuari = await prisma.usuari.findUnique({ where: { id: 'usr-cat-1' } });
        assert.equal(usuari?.categoriaId, null);
    });

    it('no elimina una categoria que té quotes configurades', async () => {
        await creaQuota(prisma, { id: QUOTA, nom: 'Quota de bloqueig', categoriaId: CATEGORIA });

        await assert.rejects(
            () => service.delete(CATEGORIA),
            /perquè té 1 quota configurada\. Cal eliminar-los primer\./,
        );
    });

    it('no elimina una categoria que té rankings associats', async () => {
        // La prova i el ranking només són resistència: el que es comprova és la
        // regla de la categoria.
        const prova = await prisma.prova.create({
            data: { id: PROVA, nom: 'Prova de prova', tipus: 'CURSES_PISTA' },
        });
        await prisma.ranking.create({
            data: {
                id: RANKING,
                nom: 'Ranking de bloqueig',
                sexe: 'M',
                tipus: 'CURSES_PISTA',
                provaId: prova.id,
                categoriaId: CATEGORIA,
            },
        });

        await assert.rejects(
            () => service.delete(CATEGORIA),
            /perquè té 1 ranking associat\. Cal eliminar-los primer\./,
        );
    });
});

describe('Manteniment dels anys de naixement i de les categories', {
    skip: hiHaBaseDeDadesDeProves ? false : MOTIU_SALT,
}, () => {
    beforeEach(netejaCategories);
    after(netejaCategories);

    it('actualitza els anys de naixement de totes les categories oficials', async () => {
        // Es crea una categoria oficial amb els anys desfasats.
        await creaCategoria(prisma, { id: CATEGORIA, tipus: 'SUB_20', anyNaixement: [1990] });
        await creaCategoria(prisma, { id: CATEGORIA_2, tipus: 'G_A_S' });

        const resultat = await service.updateAnyNaixementOficials();

        assert.equal(resultat.updated, true);
        assert.equal(resultat.message, 'Categories oficials actualitzades correctament.');

        const anyActual = new Date().getFullYear();
        const oficial = await prisma.categoria.findUnique({ where: { id: CATEGORIA } });
        assert.deepEqual(oficial?.anyNaixement, [anyActual - 19, anyActual - 18]);

        // La categoria no oficial no s'ha tocat.
        const noOficial = await prisma.categoria.findUnique({ where: { id: CATEGORIA_2 } });
        assert.deepEqual(noOficial?.anyNaixement, []);
    });

    it('és idempotent: una segona crida no actualitza res', async () => {
        await creaCategoria(prisma, { id: CATEGORIA, tipus: 'SUB_20', anyNaixement: [1990] });

        await service.updateAnyNaixementOficials();
        const segona = await service.updateAnyNaixementOficials();

        assert.equal(segona.updated, false);
        assert.equal(segona.message, 'Les categories ja tenen els anys de naixement correctes.');
    });

    it('assigna les categories als usuaris segons l’edat', async () => {
        const anyActual = new Date().getFullYear();
        await creaCategoria(prisma, {
            id: CATEGORIA,
            tipus: 'SUB_20',
            anyNaixement: [anyActual - 19, anyActual - 18],
        });
        // Un usuari d'edat de SUB_20.
        await creaUsuari(prisma, {
            id: 'usr-cat-1',
            numeroSoci: '5301',
            dataNaixement: `${anyActual - 19}-05-04`,
        });
        // Un usuari d'edat de cap categoria.
        await creaUsuari(prisma, {
            id: 'usr-cat-2',
            numeroSoci: '5302',
            dataNaixement: '1950-05-04',
        });

        const resultat = await service.assignCategoriesToUsers();

        // Només canvia l'usuari que rep una categoria: l'altre ja estava sense
        // categoria i no en té cap corresponent per l'edat.
        assert.equal(resultat.updated, 1);
        const assignat = await prisma.usuari.findUnique({ where: { id: 'usr-cat-1' } });
        assert.equal(assignat?.categoriaId, CATEGORIA);
        // Sense categoria oficial corresponent, l'usuari es queda sense categoria.
        const senseCategoria = await prisma.usuari.findUnique({ where: { id: 'usr-cat-2' } });
        assert.equal(senseCategoria?.categoriaId, null);
    });

    it('no toca els usuaris d’una categoria no oficial', async () => {
        await creaCategoria(prisma, { id: CATEGORIA_2, tipus: 'G_A_S' });
        await creaUsuari(prisma, {
            id: 'usr-cat-1',
            numeroSoci: '5401',
            dataNaixement: '1950-05-04',
            categoriaId: CATEGORIA_2,
        });

        const resultat = await service.assignCategoriesToUsers();

        assert.equal(resultat.updated, 0);
        const usuari = await prisma.usuari.findUnique({ where: { id: 'usr-cat-1' } });
        assert.equal(usuari?.categoriaId, CATEGORIA_2);
    });
});
