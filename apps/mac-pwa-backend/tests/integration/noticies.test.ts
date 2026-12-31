// Proves d'integració de les notícies (necessiten una base de dades de proves).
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
    creaNoticia,
    hiHaBaseDeDadesDeProves,
    neteja,
} from '../helpers/fixtures.js';

const { prisma } = await import('../../src/config/prisma.js');
const { NoticiaService } = await import('../../src/services/noticia.service.js');

const service = new NoticiaService();

const NOTICIA = 'noticia-noticia-test';
const NOTICIA_2 = 'noticia-noticia-test-2';
const NOTICIA_3 = 'noticia-noticia-test-3';

async function netejaNoticies() {
    await neteja(prisma, {
        noticies: [NOTICIA, NOTICIA_2, NOTICIA_3],
        prefixTitolNoticia: 'Notícia de prova',
    });

    // Les notícies que crea el propi servei tenen un id autogenerat i el seu
    // títol pot ser qualsevol: es neteja el que quedi perquè no contamini el
    // recompte de les altres proves.
    await prisma.noticia.deleteMany({});
}

describe('Notícies', { skip: hiHaBaseDeDadesDeProves ? false : MOTIU_SALT }, () => {
    beforeEach(netejaNoticies);
    after(netejaNoticies);

    it('crea la notícia amb el títol, el text i les imatges', async () => {
        const noticia = await service.create({
            titol: 'Notícia de prova: nou horari',
            text: 'Els entrenaments es fan a partir de les 18 h.',
            portada: 'https://firebasestorage.googleapis.com/v0/b/bucket/o/noticies%2Fportada.jpg?alt=media',
            imatges: ['https://firebasestorage.googleapis.com/v0/b/bucket/o/noticies%2F1.jpg?alt=media'],
        });

        assert.equal(noticia.titol, 'Notícia de prova: nou horari');
        assert.equal(noticia.text, 'Els entrenaments es fan a partir de les 18 h.');
        assert.ok(noticia.portada);
        assert.equal(noticia.imatges.length, 1);
    });

    it('rebutja un títol o un text buits', async () => {
        await assert.rejects(
            () => service.create({ titol: '  ', text: 'Text' }),
            /El títol és obligatori/,
        );
        await assert.rejects(
            () => service.create({ titol: 'Títol', text: '' }),
            /El text és obligatori/,
        );
    });

    it('rebutja més de cinc imatges', async () => {
        const imatges = Array.from({ length: 6 }, (_, index) => `https://exemple.cat/${index}.jpg`);

        await assert.rejects(
            () => service.create({ titol: 'Títol', text: 'Text', imatges }),
            /com a molt 5 imatges/,
        );
    });

    it('rebutja una portada que no és una URL', async () => {
        await assert.rejects(
            () => service.create({ titol: 'Títol', text: 'Text', portada: 'no és una url' }),
            /La portada no és una URL vàlida/,
        );
    });

    it('actualitza només els camps enviats', async () => {
        await creaNoticia(prisma, {
            id: NOTICIA,
            titol: 'Títol antic',
            text: 'Text antic',
            portada: 'https://exemple.cat/portada.jpg',
            imatges: ['https://exemple.cat/1.jpg'],
        });

        const noticia = await service.update(NOTICIA, { titol: 'Títol nou' });

        assert.equal(noticia.titol, 'Títol nou');
        assert.equal(noticia.text, 'Text antic');
        assert.equal(noticia.imatges.length, 1);
    });

    it('esborra la notícia i les seves imatges', async () => {
        await creaNoticia(prisma, { id: NOTICIA, titol: 'Notícia de prova' });

        await service.delete(NOTICIA);

        const restant = await prisma.noticia.findUnique({ where: { id: NOTICIA } });
        assert.equal(restant, null);
    });

    it('no esborra una notícia que no existeix', async () => {
        await assert.rejects(
            () => service.delete('noticia-inexistent'),
            /La notícia no existeix/,
        );
    });

    it('llista les notícies de la més recent a la més antiga', async () => {
        await creaNoticia(prisma, {
            id: NOTICIA,
            titol: 'Notícia de prova antiga',
            createdAt: '2026-01-10T08:00:00.000Z',
        });
        await creaNoticia(prisma, {
            id: NOTICIA_2,
            titol: 'Notícia de prova recent',
            createdAt: '2026-03-10T08:00:00.000Z',
        });

        const { data, total, nextCursor } = await service.obtenirNoticiesPaginats({ limit: 10, filters: {} });

        assert.equal(total, 2);
        assert.equal(data[0]?.titol, 'Notícia de prova recent');
        assert.equal(data[1]?.titol, 'Notícia de prova antiga');
        assert.equal(nextCursor, null);
    });

    it('filtra les notícies pel rang de dates', async () => {
        await creaNoticia(prisma, {
            id: NOTICIA,
            titol: 'Notícia de prova gener',
            createdAt: '2026-01-10T08:00:00.000Z',
        });
        await creaNoticia(prisma, {
            id: NOTICIA_2,
            titol: 'Notícia de prova març',
            createdAt: '2026-03-10T08:00:00.000Z',
        });

        const { data, total } = await service.obtenirNoticiesPaginats({
            limit: 10,
            filters: { dataInici: '2026-03-01', dataFi: '2026-03-31' },
        });

        assert.equal(total, 1);
        assert.equal(data[0]?.titol, 'Notícia de prova març');
    });

    it('rebutja un rang de dates invertit', async () => {
        const { parseNoticiesFilters } = await import('../../src/services/noticiaFilters.service.js');

        assert.throws(
            () => parseNoticiesFilters({ dataInici: '2026-03-31', dataFi: '2026-03-01' }),
            /no pot ser posterior al fi/,
        );
        assert.throws(
            () => parseNoticiesFilters({ dataFi: '2026-13-01' }),
            /no és una data vàlida/,
        );
    });

    it('pàgina les notícies amb cursor', async () => {
        await creaNoticia(prisma, {
            id: NOTICIA,
            titol: 'Notícia de prova 1',
            createdAt: '2026-01-01T08:00:00.000Z',
        });
        await creaNoticia(prisma, {
            id: NOTICIA_2,
            titol: 'Notícia de prova 2',
            createdAt: '2026-01-02T08:00:00.000Z',
        });
        await creaNoticia(prisma, {
            id: NOTICIA_3,
            titol: 'Notícia de prova 3',
            createdAt: '2026-01-03T08:00:00.000Z',
        });

        const primera = await service.obtenirNoticiesPaginats({ limit: 2, filters: {} });

        assert.equal(primera.data.length, 2);
        assert.equal(primera.total, 3);
        assert.ok(primera.nextCursor);

        const segona = await service.obtenirNoticiesPaginats({
            limit: 2,
            cursor: primera.nextCursor ?? undefined,
            filters: {},
        });

        assert.equal(segona.data.length, 1);
        assert.equal(segona.data[0]?.titol, 'Notícia de prova 1');
        assert.equal(segona.nextCursor, null);
    });

    it('rebutja un cursor que ja no forma part del filtre', async () => {
        await creaNoticia(prisma, {
            id: NOTICIA,
            titol: 'Notícia de prova gener',
            createdAt: '2026-01-10T08:00:00.000Z',
        });
        await creaNoticia(prisma, {
            id: NOTICIA_2,
            titol: 'Notícia de prova gener 2',
            createdAt: '2026-01-20T08:00:00.000Z',
        });
        await creaNoticia(prisma, {
            id: NOTICIA_3,
            titol: 'Notícia de prova març',
            createdAt: '2026-03-10T08:00:00.000Z',
        });

        // El cursor apunta a una notícia de gener, que no és dins el rang de març.
        const gener = await service.obtenirNoticiesPaginats({
            limit: 1,
            filters: { dataInici: '2026-01-01', dataFi: '2026-01-31' },
        });

        assert.ok(gener.nextCursor);

        await assert.rejects(
            () => service.obtenirNoticiesPaginats({
                limit: 1,
                cursor: gener.nextCursor ?? undefined,
                filters: { dataInici: '2026-03-01', dataFi: '2026-03-31' },
            }),
            /cursor/i,
        );
    });
});
