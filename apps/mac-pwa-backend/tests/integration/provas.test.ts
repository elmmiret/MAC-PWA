// Proves d'integració de les proves (necessiten una base de dades de proves).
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
import { after, beforeEach, describe, it } from 'node:test';

import {
    MOTIU_SALT,
    creaCategoria,
    creaProva,
    creaRanking,
    hiHaBaseDeDadesDeProves,
    neteja,
} from '../helpers/fixtures.js';

const { prisma } = await import('../../src/config/prisma.js');
const { ProvaService } = await import('../../src/services/prova.service.js');

const service = new ProvaService();

const CATEGORIA = 'cat-prova-test';
const PROVA = 'prova-prova-test';
const PROVA_2 = 'prova-prova-test-2';

async function netejaProves() {
    await neteja(prisma, {
        categories: [CATEGORIA],
        proves: [PROVA, PROVA_2],
        nomsProva: ['Salt en alçada'],
    });
}

describe('Proves', { skip: hiHaBaseDeDadesDeProves ? false : MOTIU_SALT }, () => {
    beforeEach(netejaProves);
    after(netejaProves);

    it('crea la prova amb el tipus indicat', async () => {
        const prova = await service.create({ nom: 'Salt en alçada', tipus: 'SALTS' });

        assert.equal(prova.nom, 'Salt en alçada');
        assert.equal(prova.tipus, 'SALTS');
    });

    it('rebutja un tipus invàlid i un nom buit', async () => {
        await assert.rejects(() => service.create({ nom: 'Prova', tipus: 'FUTBOL' }), /Tipus de prova invàlid/);
        await assert.rejects(() => service.create({ nom: '  ', tipus: 'SALTS' }), /El nom de la prova és obligatori/);
    });

    it('rebutja una prova amb un nom que ja existeix', async () => {
        await creaProva(prisma, { id: PROVA, nom: 'Prova de cursa', tipus: 'CURSES_PISTA' });

        await assert.rejects(
            () => service.create({ nom: 'Prova de cursa', tipus: 'SALTS' }),
            /Ja existeix una prova amb el nom «Prova de cursa»\./,
        );
    });

    it('no esborra una prova que té rankings associats', async () => {
        await creaCategoria(prisma, { id: CATEGORIA, tipus: 'SUB_20' });
        await creaProva(prisma, { id: PROVA, nom: 'Prova de cursa', tipus: 'CURSES_PISTA' });
        await creaRanking(prisma, { id: 'rank-prova-test', nom: 'Cursa', provaId: PROVA, categoriaId: CATEGORIA });

        await assert.rejects(
            () => service.deleteMany({ ids: [PROVA] }),
            /No es pot eliminar la prova «Prova de cursa» perquè té 1 ranking\(s\) associats/,
        );
    });

    it('esborra les proves que no tenen rankings', async () => {
        await creaProva(prisma, { id: PROVA, nom: 'Prova de cursa', tipus: 'CURSES_PISTA' });

        await service.deleteMany({ ids: [PROVA] });

        const proves = await prisma.prova.count({ where: { id: PROVA } });
        assert.equal(proves, 0);
    });
});

describe('Llistat paginat de proves', { skip: hiHaBaseDeDadesDeProves ? false : MOTIU_SALT }, () => {
    beforeEach(netejaProves);
    after(netejaProves);

    async function prepara() {
        await creaProva(prisma, { id: PROVA, nom: 'A cursa 100 m', tipus: 'CURSES_PISTA' });
        await creaProva(prisma, { id: PROVA_2, nom: 'B salt en alçada', tipus: 'SALTS' });
    }

    it('retorna la pàgina de proves amb el total', async () => {
        await prepara();

        const pagina = await service.obtenirProvasPaginats({ limit: 1, filters: {} });

        assert.equal(pagina.total, 2);
        assert.equal(pagina.data.length, 1);
        assert.equal(pagina.data[0]?.nom, 'A cursa 100 m');
        assert.ok(pagina.nextCursor);
    });

    it('filtra pel nom i el tipus', async () => {
        await prepara();

        const perNom = await service.obtenirProvasPaginats({ limit: 10, filters: { nom: 'salt' } });
        assert.equal(perNom.total, 1);
        assert.equal(perNom.data[0]?.nom, 'B salt en alçada');

        const perTipus = await service.obtenirProvasPaginats({ limit: 10, filters: { tipus: 'CURSES_PISTA' } });
        assert.equal(perTipus.total, 1);
    });

    it('continua la llista amb el cursor', async () => {
        await prepara();

        const primera = await service.obtenirProvasPaginats({ limit: 1, filters: {} });
        const segona = await service.obtenirProvasPaginats({
            limit: 1,
            cursor: primera.nextCursor ?? undefined,
            filters: {},
        });

        assert.equal(segona.data.length, 1);
        assert.equal(segona.data[0]?.nom, 'B salt en alçada');
        assert.equal(segona.nextCursor, null);
    });

    it('rebutja un cursor que ja no forma part del filtre', async () => {
        await prepara();

        await assert.rejects(
            () => service.obtenirProvasPaginats({ limit: 1, cursor: 'no-existeix', filters: {} }),
            /cursor/i,
        );
    });
});
