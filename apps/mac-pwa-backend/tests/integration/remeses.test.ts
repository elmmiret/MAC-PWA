// Proves d'integració de les remeses SEPA (necessiten una base de dades de proves).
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

const urlTest = process.env.TEST_DATABASE_URL;
const reason = 'Cal definir TEST_DATABASE_URL per executar les proves d’integració.';

// La base de dades de proves s'ha d'utilitzar abans de carregar el client de
// Prisma (les importacions ESM s'evaluen abans del codi del mòdul).
if (urlTest) {
    process.env.DATABASE_URL = urlTest;
}

const { prisma } = await import('../../src/config/prisma.js');
const { RemesaService } = await import('../../src/services/remesa.service.js');
const { PagamentService } = await import('../../src/services/pagament.service.js');
const { ConfiguracioClubService } = await import('../../src/services/configuracioClub.service.js');

const CATEGORIA = 'cat-rem-test';
const QUOTA = 'qc-rem-test';

// Usuari amb les dades bancàries completes: pot entrar a la remesa.
const USUARI_1 = 'usr-rem-1';
// Usuari sense DNI/NIE del titular del compte.
const USUARI_2 = 'usr-rem-2';
// Usuari sense IBAN.
const USUARI_3 = 'usr-rem-3';
const USUARIS = [USUARI_1, USUARI_2, USUARI_3];

const IBAN = 'ES9121000418450200051332';
const DNI = '12345678Z';
const NOM_REMESA = 'Remesa SEPA de prova';

const service = new RemesaService();
const clubService = new ConfiguracioClubService();

async function neteja() {
    // Els pagaments primer: són els que estan lligats a les remeses.
    await prisma.pagament.deleteMany({ where: { usuariId: { in: USUARIS } } });
    await prisma.remesa.deleteMany({ where: { nom: NOM_REMESA } });
    await prisma.usuari.deleteMany({ where: { id: { in: USUARIS } } });
    await prisma.quotaConfig.deleteMany({ where: { id: QUOTA } });
    await prisma.categoria.deleteMany({ where: { id: CATEGORIA } });
    await prisma.configuracioClub.deleteMany();
}

async function prepara() {
    await neteja();

    await prisma.categoria.create({
        data: { id: CATEGORIA, tipus: 'SUB_23', anyNaixement: [], diesActivitat: [] },
    });

    await prisma.quotaConfig.create({
        data: {
            id: QUOTA,
            tipus: 'LLICENCIA',
            nom: 'Llicència de prova (remesa)',
            preuBase: 45.5,
            temporadesAplicada: [],
            activa: true,
            categoriaId: CATEGORIA,
        },
    });

    const dades = [
        { id: USUARI_1, iban: IBAN, dni: DNI },
        { id: USUARI_2, iban: IBAN, dni: null },
        { id: USUARI_3, iban: null, dni: DNI },
    ];

    for (const [index, usuari] of dades.entries()) {
        await prisma.usuari.create({
            data: {
                id: usuari.id,
                numeroSoci: `9${index}`,
                emailPrincipal: `${usuari.id}@exemple.com`,
                dataNaixement: new Date('1990-05-04'),
                iban: usuari.iban,
                nomTitularCompte: 'Titular de Prova',
                dniTitularCompte: usuari.dni,
                idMandat: `587-${index + 1}`,
                dataSignaturaMandat: new Date('2026-01-15'),
                firebaseUid: `firebase-${usuari.id}`,
                nom: `Usuari ${index}`,
                cognom1: 'De',
                cognom2: 'Prova',
                categoriaId: CATEGORIA,
            },
        });
    }

    // Els rebuts pendents de SEPA (un per usuari).
    for (const [index, usuari] of dades.entries()) {
        await prisma.pagament.create({
            data: {
                id: `pag-rem-${index + 1}`,
                usuariId: usuari.id,
                quotaConfigId: QUOTA,
                preu: 45.5,
                dataLimit: new Date('2027-02-01'),
                concepte: 'Quota «Llicència» · SUB_23 · 2026-12',
                periodeFacturacio: '2026-12',
                metodePagament: 'SEPA',
                tipusSequencia: 'RCUR',
                idExtremAExtrem: `PAG${String(index + 1).padStart(32, '0')}`,
            },
        });
    }

    // La configuració SEPA del club (el creditor).
    await clubService.update({
        nomPresentador: 'Martorell Atletic Club',
        idPresentador: 'ES-MAC-PADEL',
        nomCreditor: 'Martorell Atletic Club',
        paisCreditor: 'ES',
        adrecaCreditor: 'Carrer de la Creu 1',
        ibanCreditor: IBAN,
        bicCreditor: 'CAIXESBBXXX',
        idCreditorSepa: 'ES18ZZZ',
        nomCreditorFinal: 'Martorell Atletic Club',
        idCreditorFinal: 'ES-MAC-PADEL',
        apuntamentAgrupat: false,
    });
}

// Deixa els rebuts en PENDENT i esborra les remeses de la prova, de manera que
// cada prova parteixi del mateix estat.
async function resetRemesa() {
    await prisma.pagament.updateMany({
        where: { usuariId: { in: USUARIS } },
        data: {
            estat: 'PENDENT',
            remesaId: null,
            retornatEl: null,
            motiuRetorn: null,
            dataPagament: null,
        },
    });
    await prisma.remesa.deleteMany({ where: { nom: NOM_REMESA } });
}

describe('Remeses SEPA', { skip: urlTest ? false : reason }, () => {
    before(prepara);
    beforeEach(resetRemesa);
    after(neteja);

    it('la previsualització separa els rebuts vàlids dels que queden fora', async () => {
        const preview = await service.preview({});

        // Només l'usuari amb les dades bancàries completes hi entra.
        assert.equal(preview.nombrePagaments, 1);
        assert.equal(preview.pagamentsValids.length, 1);
        assert.equal(preview.pagamentsValids[0]?.id, 'pag-rem-1');
        assert.equal(preview.importTotal, 45.5);

        // Els altres dos queden fora, cada un amb el seu motiu.
        assert.equal(preview.pagamentsExclusos.length, 2);

        const senseDni = preview.pagamentsExclusos.find((pagament) => pagament.id === 'pag-rem-2');
        assert.ok(senseDni);
        assert.deepEqual(senseDni.motius, ['Falta el DNI/NIE del titular del compte.']);

        const senseIban = preview.pagamentsExclusos.find((pagament) => pagament.id === 'pag-rem-3');
        assert.ok(senseIban);
        assert.deepEqual(senseIban.motius, ['Falta l’IBAN del titular del compte.']);
    });

    it('crea la remesa i mou els rebuts dins d’una transacció', async () => {
        const remesa = await service.create({
            nom: NOM_REMESA,
            dataCobrament: '2026-12-01',
        });

        assert.equal(remesa.nombrePagaments, 1);
        assert.equal(remesa.importTotal, 45.5);
        assert.equal(remesa.estat, 'GENERADA');
        assert.equal(remesa.dataCobrament, '2026-12-01');
        // El MsgId: «REM» + la marca de temps + 12 caràcters (35 com a màxim).
        assert.ok(remesa.idMissatge.startsWith('REM'));
        assert.ok(remesa.idMissatge.length <= 35);

        // El rebut entra a la remesa i passa a EN_REMESA.
        const pagament = await prisma.pagament.findUnique({ where: { id: 'pag-rem-1' } });
        assert.equal(pagament?.estat, 'EN_REMESA');
        assert.equal(pagament?.remesaId, remesa.id);

        // Els rebuts exclosos no s'han tocat.
        const exclos = await prisma.pagament.findUnique({ where: { id: 'pag-rem-2' } });
        assert.equal(exclos?.estat, 'PENDENT');
        assert.equal(exclos?.remesaId, null);
    });

    it('no crea una remesa sense rebuts elegibles', async () => {
        await assert.rejects(
            service.create({
                nom: NOM_REMESA,
                dataCobrament: '2026-12-01',
                pagamentIds: ['pag-rem-2', 'pag-rem-3'],
            }),
            /No hi ha cap rebut elegible/,
        );
    });

    it('no crea una remesa sense la configuració SEPA del club', async () => {
        await prisma.configuracioClub.deleteMany();

        await assert.rejects(
            service.create({
                nom: NOM_REMESA,
                dataCobrament: '2026-12-01',
            }),
            /configurar les dades SEPA del club/,
        );

        // Es torna a deixar la configuració per a les proves següents.
        await prepara();
    });

    it('genera el fitxer XML amb l’estructura del club', async () => {
        const remesa = await service.create({
            nom: NOM_REMESA,
            dataCobrament: '2026-12-01',
        });

        const { xml } = await service.getXml(remesa.id);

        assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
        assert.ok(xml.includes('xmlns="urn:iso:std:iso:20022:tech:xsd:pain.008.001.02"'));
        assert.ok(xml.includes(`<MsgId>${remesa.idMissatge}</MsgId>`));
        assert.ok(xml.includes('<NbOfTxs>1</NbOfTxs>'));
        assert.ok(xml.includes('<CtrlSum>45.50</CtrlSum>'));
        assert.ok(xml.includes('<ReqdColltnDt>2026-12-01</ReqdColltnDt>'));
        assert.ok(xml.includes('<SeqTp>RCUR</SeqTp>'));
        // El deutor i el creditor.
        assert.ok(xml.includes(`<IBAN>${IBAN}</IBAN>`));
        assert.ok(xml.includes(`<Id>${DNI}</Id>`));
        assert.ok(xml.includes('<MndtId>587-1</MndtId>'));
        assert.ok(xml.includes('<DtOfSgntr>2026-01-15</DtOfSgntr>'));
        assert.ok(xml.includes('<RmtInf>'));
        // L'import del rebut, sempre amb dos decimals.
        assert.ok(xml.includes('<InstdAmt Ccy="EUR">45.50</InstdAmt>'));
    });

    it('marca la remesa com a enviada i la concilia', async () => {
        const remesa = await service.create({
            nom: NOM_REMESA,
            dataCobrament: '2026-12-01',
        });

        const enviada = await service.marcarEnviada(remesa.id);
        assert.equal(enviada.estat, 'ENVIADA');
        assert.ok(enviada.enviatEl);

        // El rebut segueix en EN_REMESA fins que es concilia.
        const abans = await prisma.pagament.findUnique({ where: { id: 'pag-rem-1' } });
        assert.equal(abans?.estat, 'EN_REMESA');

        const conciliada = await service.conciliar(remesa.id, {
            pagamentsRetornats: [{ pagamentId: 'pag-rem-1', motiu: 'AM04 - Saldo insuficient' }],
        });

        assert.equal(conciliada.remesa.estat, 'CONCILIADA');
        assert.ok(conciliada.remesa.conciliatEl);
        assert.equal(conciliada.retornats, 1);

        const pagament = await prisma.pagament.findUnique({ where: { id: 'pag-rem-1' } });
        assert.equal(pagament?.estat, 'RETORNAT');
        assert.equal(pagament?.motiuRetorn, 'AM04 - Saldo insuficient');
        assert.ok(pagament?.retornatEl);
        assert.equal(pagament?.dataPagament, null);
        // El rebut conserva la remesa: la traçabilitat comptable.
        assert.equal(pagament?.remesaId, remesa.id);
    });

    it('el detall mostra l’estat de cada rebut, fins i tot després de la conciliació', async () => {
        const remesa = await service.create({
            nom: NOM_REMESA,
            dataCobrament: '2026-12-01',
        });

        await service.marcarEnviada(remesa.id);

        // Es concilia sense cap retorn: el rebut queda pagat.
        await service.conciliar(remesa.id, { pagamentsRetornats: [] });

        // Els rebuts de la remesa es consulten a la llista paginada de
        // pagaments filtrada per remesa (el detall de la remesa ja no els porta).
        const pagamentService = new PagamentService();
        const conciliada = await pagamentService.obtenirPagamentsPaginats({
            limit: 50,
            filters: { remesaId: remesa.id },
        });
        const pagat = conciliada.data.find((pagament) => pagament.id === 'pag-rem-1');

        assert.equal(pagat?.estat, 'PAGAT');
        assert.equal(pagat?.motiuRetorn, null);

        // Un rebut pagat d'una remesa conciliada es pot marcar com a retornat
        // des de la pàgina de pagaments: conserva la remesa (traçabilitat).
        const marcat = await pagamentService.marcarRetornat('pag-rem-1', { motiu: 'AM04 - Saldo insuficient' });

        assert.equal(marcat.estat, 'RETORNAT');
        assert.equal(marcat.remesaId, remesa.id);
        assert.equal(marcat.dataPagament, null);

        // I el detall de la remesa en reflecteix el canvi.
        const detall = await pagamentService.obtenirPagamentsPaginats({
            limit: 50,
            filters: { remesaId: remesa.id },
        });
        const retornat = detall.data.find((pagament) => pagament.id === 'pag-rem-1');

        assert.equal(retornat?.estat, 'RETORNAT');
        assert.equal(retornat?.motiuRetorn, 'AM04 - Saldo insuficient');
        assert.ok(retornat?.retornatEl);
    });

    it('anul·la la remesa i allibera els rebuts', async () => {
        const remesa = await service.create({
            nom: NOM_REMESA,
            dataCobrament: '2026-12-01',
        });

        const anulada = await service.anular(remesa.id);
        assert.equal(anulada.estat, 'ANULLADA');

        // El rebut torna a ser pendent i es deslliga de la remesa.
        const pagament = await prisma.pagament.findUnique({ where: { id: 'pag-rem-1' } });
        assert.equal(pagament?.estat, 'PENDENT');
        assert.equal(pagament?.remesaId, null);

        // La remesa es conserva (amb el seu historial) però ja no té rebuts: el
        // seu XML es buit i no es pot tornar a generar.
        const remesaAnulada = await service.getById(remesa.id);
        assert.equal(remesaAnulada.estat, 'ANULLADA');

        // I ja no té cap rebut associat.
        const senseRebuts = await new PagamentService().obtenirPagamentsPaginats({
            limit: 50,
            filters: { remesaId: remesa.id },
        });
        assert.equal(senseRebuts.total, 0);

        await assert.rejects(
            service.getXml(remesa.id),
            /No es pot generar el fitxer XML d’una remesa anul·lada/,
        );
    });

    it('llista les remeses de manera paginada', async () => {
        // La previsualització i la creació esborren les remeses de la prova:
        // en cal una per poder llistar-la.
        await service.create({
            nom: NOM_REMESA,
            dataCobrament: '2026-12-01',
        });

        const paginat = await service.obtenirPaginats({ limit: 10, filters: {} });

        assert.ok(paginat.total >= 1);
        assert.ok(paginat.data.length >= 1);
        assert.equal(paginat.nextCursor, null);

        // El filtre pel nom de la remesa.
        const filtrat = await service.obtenirPaginats({ limit: 10, filters: { cerca: NOM_REMESA } });
        assert.ok(filtrat.total >= 1);

        // Un filtre que no correspon a cap remesa.
        const buit = await service.obtenirPaginats({ limit: 10, filters: { cerca: 'remesa-inexistent' } });
        assert.equal(buit.total, 0);
        assert.equal(buit.data.length, 0);
    });
});
