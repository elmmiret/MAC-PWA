// Proves d'integració dels AtletaRanking (necessiten una base de dades de proves).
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
    creaUsuari,
    hiHaBaseDeDadesDeProves,
    neteja,
} from '../helpers/fixtures.js';

const { prisma } = await import('../../src/config/prisma.js');
const { AtletaRankingService } = await import('../../src/services/atletaRanking.service.js');

const service = new AtletaRankingService();

const CATEGORIA = 'cat-ar-test';
const CATEGORIA_INFERIOR = 'cat-ar-test-inf';
const CATEGORIA_SUPERIOR = 'cat-ar-test-sup';
const CATEGORIA_NO_COMPETITIVA = 'cat-ar-test-nc';
const PROVA = 'prova-ar-test';
const PROVA_SALTS = 'prova-ar-test-salts';
const RANKING = 'rank-ar-test';
const RANKING_SALTS = 'rank-ar-test-salts';

// Els usuaris: dos del mateix sexe i categoria, un de sexe diferent, un de
// categoria superior, un de categoria inferior i un sense categoria.
const ATLETA = 'usr-ar-test';
const ATLETA_ALTRE = 'usr-ar-test-2';
const ATLETA_ALTRE_SEXE = 'usr-ar-test-f';
const ATLETA_SUPERIOR = 'usr-ar-test-sup';
const ATLETA_INFERIOR = 'usr-ar-test-inf';
const ATLETA_SENSE_CATEGORIA = 'usr-ar-test-sc';

const USUARIS = [
    ATLETA,
    ATLETA_ALTRE,
    ATLETA_ALTRE_SEXE,
    ATLETA_SUPERIOR,
    ATLETA_INFERIOR,
    ATLETA_SENSE_CATEGORIA,
];

async function netejaAtletes() {
    await neteja(prisma, {
        usuaris: USUARIS,
        categories: [CATEGORIA, CATEGORIA_INFERIOR, CATEGORIA_SUPERIOR, CATEGORIA_NO_COMPETITIVA],
        proves: [PROVA, PROVA_SALTS],
    });
}

describe('AtletaRanking', { skip: hiHaBaseDeDadesDeProves ? false : MOTIU_SALT }, () => {
    beforeEach(netejaAtletes);
    after(netejaAtletes);

    async function prepara() {
        await creaCategoria(prisma, { id: CATEGORIA, tipus: 'SUB_20' });
        await creaCategoria(prisma, { id: CATEGORIA_INFERIOR, tipus: 'SUB_16' });
        await creaCategoria(prisma, { id: CATEGORIA_SUPERIOR, tipus: 'SENIOR' });
        await creaCategoria(prisma, { id: CATEGORIA_NO_COMPETITIVA, tipus: 'G_A_S' });
        await creaProva(prisma, { id: PROVA, nom: 'Prova de cursa', tipus: 'CURSES_PISTA' });
        await creaProva(prisma, { id: PROVA_SALTS, nom: 'Prova de salt', tipus: 'SALTS' });
        await creaUsuari(prisma, { id: ATLETA, nom: 'Atleta', cognom1: 'Prova', sexe: 'M', categoriaId: CATEGORIA });
        await creaUsuari(prisma, { id: ATLETA_ALTRE, nom: 'Atleta', cognom1: 'Altre', sexe: 'M', categoriaId: CATEGORIA });
        await creaUsuari(prisma, {
            id: ATLETA_ALTRE_SEXE,
            nom: 'Atleta',
            cognom1: 'Altra',
            sexe: 'F',
            categoriaId: CATEGORIA,
        });
        await creaUsuari(prisma, {
            id: ATLETA_SUPERIOR,
            nom: 'Atleta',
            cognom1: 'Major',
            sexe: 'M',
            categoriaId: CATEGORIA_SUPERIOR,
        });
        await creaUsuari(prisma, {
            id: ATLETA_INFERIOR,
            nom: 'Atleta',
            cognom1: 'Jove',
            sexe: 'M',
            categoriaId: CATEGORIA_INFERIOR,
        });
        await creaUsuari(prisma, { id: ATLETA_SENSE_CATEGORIA, nom: 'Atleta', cognom1: 'Sense', sexe: 'M' });
    }

    async function creaRankingDeCursa() {
        return creaRanking(prisma, {
            id: RANKING,
            nom: 'Cursa 100 m',
            sexe: 'M',
            provaId: PROVA,
            categoriaId: CATEGORIA,
        });
    }

    it('tradueix la marca segons el tipus del ranking', async () => {
        await prepara();
        await creaRankingDeCursa();

        const atleta = await service.create({
            usuariId: ATLETA,
            rankingId: RANKING,
            localitatMarca: 'Girona',
            dataMarca: '2025-06-15',
            marca: `1'23"45`,
        });

        assert.equal(atleta.marca, 8345);
        assert.equal(atleta.marcaFormatada, `1'23"45`);
    });

    it('tradueix la marca d\'un salt en centímetres', async () => {
        await prepara();
        await creaRanking(prisma, {
            id: RANKING_SALTS,
            nom: 'Salt en alçada',
            sexe: 'M',
            provaId: PROVA_SALTS,
            categoriaId: CATEGORIA,
        });

        const atleta = await service.create({
            usuariId: ATLETA,
            rankingId: RANKING_SALTS,
            localitatMarca: 'Girona',
            dataMarca: '2025-06-15',
            marca: '2,35',
        });

        assert.equal(atleta.marca, 235);
        assert.equal(atleta.marcaFormatada, '2,35');
    });

    it('rebutja una marca amb un format invàlid', async () => {
        await prepara();
        await creaRankingDeCursa();

        await assert.rejects(
            () => service.create({
                usuariId: ATLETA,
                rankingId: RANKING,
                localitatMarca: 'Girona',
                dataMarca: '2025-06-15',
                marca: 'abc',
            }),
            /La marca no té un format vàlid/,
        );
    });

    it('rebutja una data posterior a avui', async () => {
        await prepara();
        await creaRankingDeCursa();

        await assert.rejects(
            () => service.create({
                usuariId: ATLETA,
                rankingId: RANKING,
                localitatMarca: 'Girona',
                dataMarca: '2099-01-01',
                marca: `1'23"45`,
            }),
            /no pot ser posterior a avui/,
        );
    });

    it('rebutja un usuari d\'un sexe diferent del ranking', async () => {
        await prepara();
        await creaRankingDeCursa();

        await assert.rejects(
            () => service.create({
                usuariId: ATLETA_ALTRE_SEXE,
                rankingId: RANKING,
                localitatMarca: 'Girona',
                dataMarca: '2025-06-15',
                marca: `1'23"45`,
            }),
            /El sexe de l'usuari no coincideix/,
        );
    });

    it('rebutja un usuari sense categoria o d\'una categoria no competitiva', async () => {
        await prepara();
        await creaRankingDeCursa();

        await assert.rejects(
            () => service.create({
                usuariId: ATLETA_SENSE_CATEGORIA,
                rankingId: RANKING,
                localitatMarca: 'Girona',
                dataMarca: '2025-06-15',
                marca: `1'23"45`,
            }),
            /L'usuari no té cap categoria assignada/,
        );
    });

    it('rebutja un usuari d\'una categoria inferior a la del ranking', async () => {
        await prepara();
        await creaRanking(prisma, {
            id: RANKING,
            nom: 'Cursa 100 m',
            sexe: 'M',
            provaId: PROVA,
            categoriaId: CATEGORIA_SUPERIOR,
        });
        // L'atleta és de SUB_16 i el ranking és de SENIOR: no pot.
        await assert.rejects(
            () => service.create({
                usuariId: ATLETA_INFERIOR,
                rankingId: RANKING,
                localitatMarca: 'Girona',
                dataMarca: '2025-06-15',
                marca: `1'23"45`,
            }),
            /no pot participar en un ranking d'una categoria superior/,
        );
    });

    it('accepta un usuari d\'una categoria superior a la del ranking', async () => {
        await prepara();
        // El ranking és de SUB_20 i l'atleta és de SENIOR: pot, perquè va fer
        // la marca fa anys.
        await creaRanking(prisma, {
            id: RANKING,
            nom: 'Cursa 100 m',
            sexe: 'M',
            provaId: PROVA,
            categoriaId: CATEGORIA,
        });

        const atleta = await service.create({
            usuariId: ATLETA_SUPERIOR,
            rankingId: RANKING,
            localitatMarca: 'Girona',
            dataMarca: '2025-06-15',
            marca: `1'23"45`,
        });

        assert.equal(atleta.usuariId, ATLETA_SUPERIOR);
    });

    it('no permet el mateix usuari dues vegades al mateix ranking', async () => {
        await prepara();
        await creaRankingDeCursa();

        await service.create({
            usuariId: ATLETA,
            rankingId: RANKING,
            localitatMarca: 'Girona',
            dataMarca: '2025-06-15',
            marca: `1'23"45`,
        });

        await assert.rejects(
            () => service.create({
                usuariId: ATLETA,
                rankingId: RANKING,
                localitatMarca: 'Girona',
                dataMarca: '2025-07-15',
                marca: `1'20"00`,
            }),
            /ja està inscrit en aquest ranking/,
        );
    });

    it('ordena els atletes pel millor resultat segons el tipus', async () => {
        await prepara();
        await creaRankingDeCursa();

        await service.create({
            usuariId: ATLETA,
            rankingId: RANKING,
            localitatMarca: 'Girona',
            dataMarca: '2025-06-15',
            marca: `1'25"00`,
        });
        await service.create({
            usuariId: ATLETA_ALTRE,
            rankingId: RANKING,
            localitatMarca: 'Girona',
            dataMarca: '2025-06-15',
            marca: `1'20"00`,
        });

        const atletes = await service.getByRankingId(RANKING);

        // A les curses el millor temps és el més petit: 1'20"00 abans de 1'25"00.
        assert.deepEqual(atletes.map((a) => a.marca), [8000, 8500]);
    });

    it('ordena els atletes del tipus distància amb el millor resultat primer', async () => {
        await prepara();
        await creaRanking(prisma, {
            id: RANKING_SALTS,
            nom: 'Salt en alçada',
            sexe: 'M',
            provaId: PROVA_SALTS,
            categoriaId: CATEGORIA,
        });

        await service.create({
            usuariId: ATLETA,
            rankingId: RANKING_SALTS,
            localitatMarca: 'Girona',
            dataMarca: '2025-06-15',
            marca: '1,80',
        });
        await service.create({
            usuariId: ATLETA_ALTRE,
            rankingId: RANKING_SALTS,
            localitatMarca: 'Girona',
            dataMarca: '2025-06-15',
            marca: '2,35',
        });

        const atletes = await service.getByRankingId(RANKING_SALTS);

        // A la resta el millor resultat és el més gran: 2,35 abans de 1,80.
        assert.deepEqual(atletes.map((a) => a.marca), [235, 180]);
    });

    it('actualitza la localitat, la data i la marca', async () => {
        await prepara();
        await creaRankingDeCursa();

        const atleta = await service.create({
            usuariId: ATLETA,
            rankingId: RANKING,
            localitatMarca: 'Girona',
            dataMarca: '2025-06-15',
            marca: `1'23"45`,
        });

        const actualitzat = await service.update(atleta.id, {
            localitatMarca: 'Sabadell',
            dataMarca: '2025-07-01',
            marca: `1'20"00`,
        });

        assert.equal(actualitzat.localitatMarca, 'Sabadell');
        assert.equal(actualitzat.marca, 8000);
        assert.equal(actualitzat.marcaFormatada, `1'20"00`);
    });

    it('rebutja una actualització amb una data posterior a avui', async () => {
        await prepara();
        await creaRankingDeCursa();

        const atleta = await service.create({
            usuariId: ATLETA,
            rankingId: RANKING,
            localitatMarca: 'Girona',
            dataMarca: '2025-06-15',
            marca: `1'23"45`,
        });

        await assert.rejects(
            () => service.update(atleta.id, { dataMarca: '2099-01-01' }),
            /no pot ser posterior a avui/,
        );
    });

    it('esborra l\'atleta del ranking', async () => {
        await prepara();
        await creaRankingDeCursa();

        const atleta = await service.create({
            usuariId: ATLETA,
            rankingId: RANKING,
            localitatMarca: 'Girona',
            dataMarca: '2025-06-15',
            marca: `1'23"45`,
        });

        await service.delete(atleta.id);

        const atletes = await prisma.atletaRanking.count({ where: { rankingId: RANKING } });
        assert.equal(atletes, 0);
    });
});

describe("Llistat paginat d'atletes", { skip: hiHaBaseDeDadesDeProves ? false : MOTIU_SALT }, () => {
    beforeEach(netejaAtletes);
    after(netejaAtletes);

    async function prepara() {
        await creaCategoria(prisma, { id: CATEGORIA, tipus: 'SUB_20' });
        await creaCategoria(prisma, { id: CATEGORIA_INFERIOR, tipus: 'SUB_16' });
        await creaCategoria(prisma, { id: CATEGORIA_SUPERIOR, tipus: 'SENIOR' });
        await creaCategoria(prisma, { id: CATEGORIA_NO_COMPETITIVA, tipus: 'G_A_S' });
        await creaProva(prisma, { id: PROVA, nom: 'Prova de cursa', tipus: 'CURSES_PISTA' });
        await creaProva(prisma, { id: PROVA_SALTS, nom: 'Prova de salt', tipus: 'SALTS' });
        await creaUsuari(prisma, { id: ATLETA, nom: 'Pere', cognom1: 'Puig', cognom2: 'Soler', sexe: 'M', categoriaId: CATEGORIA });
        await creaUsuari(prisma, { id: ATLETA_ALTRE, nom: 'Joan', cognom1: 'Puig', sexe: 'M', categoriaId: CATEGORIA });
        await creaUsuari(prisma, { id: ATLETA_ALTRE_SEXE, nom: 'Anna', cognom1: 'Riba', sexe: 'F', categoriaId: CATEGORIA });
        await creaUsuari(prisma, { id: ATLETA_SUPERIOR, nom: 'Marta', cognom1: 'Sala', sexe: 'M', categoriaId: CATEGORIA_SUPERIOR });
        await creaUsuari(prisma, { id: ATLETA_INFERIOR, nom: 'Oriol', cognom1: 'Vila', sexe: 'M', categoriaId: CATEGORIA_INFERIOR });
        await creaUsuari(prisma, { id: ATLETA_SENSE_CATEGORIA, nom: 'Sense', cognom1: 'Categoria', sexe: 'M' });
    }

    async function creaAtletes(rankingId: string) {
        await creaRanking(prisma, { id: rankingId, nom: `Ranking ${rankingId}`, provaId: PROVA, categoriaId: CATEGORIA });
        await service.create({
            usuariId: ATLETA,
            rankingId,
            localitatMarca: 'Girona',
            dataMarca: '2025-06-15',
            marca: `1'25"00`,
        });
        await service.create({
            usuariId: ATLETA_ALTRE,
            rankingId,
            localitatMarca: 'Sabadell',
            dataMarca: '2025-07-15',
            marca: `1'20"00`,
        });
    }

    it('retorna els atletes del ranking ordenats pel millor resultat', async () => {
        await prepara();
        await creaAtletes(RANKING);

        const pagina = await service.obtenirAtletaRankingsPaginats({
            limit: 10,
            filters: { rankingId: RANKING },
            isAdmin: true,
        });

        assert.equal(pagina.total, 2);
        // A les curses el millor temps és el més petit.
        assert.deepEqual(pagina.data.map((a) => a.marca), [8000, 8500]);
        assert.equal(pagina.data[0]?.numeroSoci, 'usr-ar-test-2');
        assert.equal(pagina.data[0]?.nom, 'Joan');
    });

    it("filtra pel nom de l'atleta, la localitat i el rang de dates", async () => {
        await prepara();
        await creaAtletes(RANKING);

        const perNom = await service.obtenirAtletaRankingsPaginats({
            limit: 10,
            filters: { rankingId: RANKING, cerca: 'Puig' },
            isAdmin: true,
        });
        assert.equal(perNom.total, 2);

        const perUnaParaula = await service.obtenirAtletaRankingsPaginats({
            limit: 10,
            filters: { rankingId: RANKING, cerca: 'Puig Soler' },
            isAdmin: true,
        });
        assert.equal(perUnaParaula.total, 1);
        assert.equal(perUnaParaula.data[0]?.nom, 'Pere');

        const perLocalitat = await service.obtenirAtletaRankingsPaginats({
            limit: 10,
            filters: { rankingId: RANKING, localitat: 'Sabadell' },
            isAdmin: true,
        });
        assert.equal(perLocalitat.total, 1);

        const perDates = await service.obtenirAtletaRankingsPaginats({
            limit: 10,
            filters: { rankingId: RANKING, dataMarcaInici: '2025-07-01', dataMarcaFi: '2025-07-31' },
            isAdmin: true,
        });
        assert.equal(perDates.total, 1);
        assert.equal(perDates.data[0]?.nom, 'Joan');
    });

    it('no envia el número de soci als usuaris que no són administradors', async () => {
        await prepara();
        await creaAtletes(RANKING);

        const pagina = await service.obtenirAtletaRankingsPaginats({
            limit: 10,
            filters: { rankingId: RANKING },
        });

        assert.equal(pagina.total, 2);
        // Sense ser administrador, l'atleta només es veu pel nom complet.
        assert.equal(pagina.data[0]?.numeroSoci, null);
        assert.equal(pagina.data[0]?.nom, 'Joan');
    });

    it('continua la llista amb el cursor', async () => {
        await prepara();
        await creaAtletes(RANKING);

        const primera = await service.obtenirAtletaRankingsPaginats({
            limit: 1,
            filters: { rankingId: RANKING },
            isAdmin: true,
        });
        assert.equal(primera.data.length, 1);
        assert.ok(primera.nextCursor);

        const segona = await service.obtenirAtletaRankingsPaginats({
            limit: 1,
            cursor: primera.nextCursor ?? undefined,
            filters: { rankingId: RANKING },
            isAdmin: true,
        });

        assert.equal(segona.data.length, 1);
        assert.equal(segona.data[0]?.marca, 8500);
        assert.equal(segona.nextCursor, null);
    });

    it('rebutja un cursor invàlid i un ranking inexistent', async () => {
        await prepara();
        await creaAtletes(RANKING);

        await assert.rejects(
            () => service.obtenirAtletaRankingsPaginats({
                limit: 1,
                cursor: 'no-es-un-cursor',
                filters: { rankingId: RANKING },
                isAdmin: true,
            }),
            /cursor/i,
        );
        await assert.rejects(
            () => service.obtenirAtletaRankingsPaginats({ limit: 10, filters: {} }),
            /Cal indicar el ranking/,
        );
    });
});
