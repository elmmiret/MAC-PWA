// Proves d'integració dels rankings (necessiten una base de dades de proves).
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
    creaAtletaRanking,
    creaCategoria,
    creaProva,
    creaRanking,
    creaUsuari,
    hiHaBaseDeDadesDeProves,
    neteja,
} from '../helpers/fixtures.js';

const { prisma } = await import('../../src/config/prisma.js');
const { RankingService } = await import('../../src/services/ranking.service.js');

const service = new RankingService();

// Dades de la prova. Els ids són propis d'aquest fitxer perquè no es xoquin
// amb els dels altres.
const CATEGORIA = 'cat-rank-test';
const CATEGORIA_NO_COMPETITIVA = 'cat-rank-test-nc';
const PROVA = 'prova-rank-test';
const PROVA_SALTS = 'prova-rank-test-salts';
const RANKING = 'rank-rank-test';
const USUARI = 'usr-rank-test';

async function netejaRankings() {
    await neteja(prisma, {
        usuaris: [USUARI],
        categories: [CATEGORIA, CATEGORIA_NO_COMPETITIVA],
        proves: [PROVA, PROVA_SALTS],
    });
}

describe('Rankings', { skip: hiHaBaseDeDadesDeProves ? false : MOTIU_SALT }, () => {
    beforeEach(netejaRankings);
    after(netejaRankings);

    async function prepara() {
        await creaCategoria(prisma, { id: CATEGORIA, tipus: 'SUB_20' });
        await creaCategoria(prisma, { id: CATEGORIA_NO_COMPETITIVA, tipus: 'G_A_S' });
        await creaProva(prisma, { id: PROVA, nom: 'Prova de cursa', tipus: 'CURSES_PISTA' });
        await creaProva(prisma, { id: PROVA_SALTS, nom: 'Prova de salt', tipus: 'SALTS' });
        await creaUsuari(prisma, { id: USUARI, nom: 'Atleta', cognom1: 'Prova', sexe: 'M', categoriaId: CATEGORIA });
    }

    it('hereta el tipus de la prova i informa de la categoria i de la prova', async () => {
        await prepara();

        const ranking = await service.create({
            nom: 'Cursa 100 m',
            sexe: 'M',
            categoriaId: CATEGORIA,
            provaId: PROVA,
        });

        assert.equal(ranking.tipus, 'CURSES_PISTA');
        assert.equal(ranking.categoriaTipus, 'SUB_20');
        assert.equal(ranking.provaNom, 'Prova de cursa');
    });

    it('copia el tipus de la prova quan és un salt', async () => {
        await prepara();

        const ranking = await service.create({
            nom: 'Salt en alçada',
            sexe: 'M',
            categoriaId: CATEGORIA,
            provaId: PROVA_SALTS,
        });

        assert.equal(ranking.tipus, 'SALTS');
    });

    it('no permet dos rankings del mateix tipus, categoria i sexe', async () => {
        await prepara();

        await service.create({ nom: 'Cursa 100 m', sexe: 'M', categoriaId: CATEGORIA, provaId: PROVA });

        await assert.rejects(
            () => service.create({ nom: 'Cursa 200 m', sexe: 'M', categoriaId: CATEGORIA, provaId: PROVA }),
            /Ja existeix un ranking per a aquesta combinació/,
        );
    });

    it('permet un ranking per sexe per a la mateixa prova i categoria', async () => {
        await prepara();

        await service.create({ nom: 'Cursa 100 m M', sexe: 'M', categoriaId: CATEGORIA, provaId: PROVA });
        const femení = await service.create({
            nom: 'Cursa 100 m F',
            sexe: 'F',
            categoriaId: CATEGORIA,
            provaId: PROVA,
        });

        assert.equal(femení.sexe, 'F');
    });

    it('rebutja una categoria no competitiva', async () => {
        await prepara();

        await assert.rejects(
            () => service.create({
                nom: 'Ranking sense competició',
                sexe: 'M',
                categoriaId: CATEGORIA_NO_COMPETITIVA,
                provaId: PROVA,
            }),
            /Només les categories competitives poden tenir rankings/,
        );
    });

    it('rebutja una prova o una categoria inexistents', async () => {
        await prepara();

        await assert.rejects(
            () => service.create({ nom: ' sense prova', sexe: 'M', categoriaId: CATEGORIA, provaId: 'no-existeix' }),
            /La prova no existeix/,
        );
        await assert.rejects(
            () => service.create({ nom: ' sense categoria', sexe: 'M', categoriaId: 'no-existeix', provaId: PROVA }),
            /La categoria no existeix/,
        );
    });

    it('rebutja un sexe invàlid i un nom buit', async () => {
        await prepara();

        await assert.rejects(
            () => service.create({ nom: 'Ranking', sexe: 'X', categoriaId: CATEGORIA, provaId: PROVA }),
            /Sexe invàlid/,
        );
        await assert.rejects(
            () => service.create({ nom: '  ', sexe: 'M', categoriaId: CATEGORIA, provaId: PROVA }),
            /El nom del ranking és obligatori/,
        );
    });

    it('actualitza el nom del ranking', async () => {
        await prepara();

        const creat = await service.create({
            nom: 'Cursa 100 m',
            sexe: 'M',
            categoriaId: CATEGORIA,
            provaId: PROVA,
        });

        const actualitzat = await service.update(creat.id, { nom: 'Cursa 100 m revisió' });

        assert.equal(actualitzat.nom, 'Cursa 100 m revisió');
        // El tipus no canvia en editar el nom.
        assert.equal(actualitzat.tipus, 'CURSES_PISTA');
    });

    it('esborra el ranking i els seus atletes', async () => {
        await prepara();

        const ranking = await service.create({
            nom: 'Cursa 100 m',
            sexe: 'M',
            categoriaId: CATEGORIA,
            provaId: PROVA,
        });
        await creaAtletaRanking(prisma, { id: 'ar-rank-test', usuariId: USUARI, rankingId: ranking.id });

        await service.delete(ranking.id);

        const atletes = await prisma.atletaRanking.count({ where: { rankingId: ranking.id } });
        assert.equal(atletes, 0);
    });

    it('no esborra un ranking inexistent', async () => {
        await assert.rejects(() => service.delete('no-existeix'), /Ranking no trobat/);
    });
});

describe('Llistat paginat de rankings', { skip: hiHaBaseDeDadesDeProves ? false : MOTIU_SALT }, () => {
    beforeEach(netejaRankings);
    after(netejaRankings);

    async function preparaVarios() {
        await creaCategoria(prisma, { id: CATEGORIA, tipus: 'SUB_20' });
        await creaCategoria(prisma, { id: CATEGORIA_NO_COMPETITIVA, tipus: 'G_A_S' });
        await creaProva(prisma, { id: PROVA, nom: 'Prova de cursa', tipus: 'CURSES_PISTA' });
        await creaProva(prisma, { id: PROVA_SALTS, nom: 'Prova de salt', tipus: 'SALTS' });

        await creaRanking(prisma, { id: RANKING, nom: 'A cursa 100 m', provaId: PROVA, categoriaId: CATEGORIA });
        await creaRanking(prisma, {
            id: `${RANKING}-2`,
            nom: 'B cursa 200 m',
            provaId: PROVA,
            categoriaId: CATEGORIA,
            sexe: 'F',
        });
        await creaRanking(prisma, {
            id: `${RANKING}-3`,
            nom: 'C salt en alçada',
            provaId: PROVA_SALTS,
            categoriaId: CATEGORIA,
        });
    }

    it('retorna la pàgina de rankings amb el total', async () => {
        await preparaVarios();

        const pagina = await service.obtenirRankingsPaginats({ limit: 2, filters: {} });

        assert.equal(pagina.total, 3);
        assert.equal(pagina.data.length, 2);
        assert.deepEqual(pagina.data.map((r) => r.nom), ['A cursa 100 m', 'B cursa 200 m']);
        assert.ok(pagina.nextCursor);
    });

    it('filtra pel nom, el sexe i el tipus', async () => {
        await preparaVarios();

        const perNom = await service.obtenirRankingsPaginats({ limit: 10, filters: { nom: 'salt' } });
        assert.equal(perNom.total, 1);
        assert.equal(perNom.data[0]?.nom, 'C salt en alçada');

        const perSexe = await service.obtenirRankingsPaginats({ limit: 10, filters: { sexe: 'F' } });
        assert.equal(perSexe.total, 1);

        const perTipus = await service.obtenirRankingsPaginats({ limit: 10, filters: { tipus: 'SALTS' } });
        assert.equal(perTipus.total, 1);
    });

    it('continua la llista amb el cursor', async () => {
        await preparaVarios();

        const primera = await service.obtenirRankingsPaginats({ limit: 2, filters: {} });
        const segona = await service.obtenirRankingsPaginats({
            limit: 2,
            cursor: primera.nextCursor ?? undefined,
            filters: {},
        });

        assert.equal(segona.data.length, 1);
        assert.equal(segona.data[0]?.nom, 'C salt en alçada');
        assert.equal(segona.nextCursor, null);
    });

    it('rebutja un cursor que ja no forma part del filtre', async () => {
        await preparaVarios();

        await assert.rejects(
            () => service.obtenirRankingsPaginats({ limit: 2, cursor: 'no-existeix', filters: {} }),
            /cursor/i,
        );
    });

    it('compta els atletes de cada ranking', async () => {
        await preparaVarios();
        await creaUsuari(prisma, { id: USUARI, nom: 'Atleta', cognom1: 'Prova', sexe: 'M', categoriaId: CATEGORIA });
        await creaAtletaRanking(prisma, { id: 'ar-rank-pag', usuariId: USUARI, rankingId: RANKING });

        const pagina = await service.obtenirRankingsPaginats({ limit: 10, filters: {} });

        const ambAtletes = pagina.data.find((r) => r.id === RANKING);
        assert.equal(ambAtletes?.numAtletes, 1);
    });
});
