// Proves d'integració del flux SEPA complet, de principi a fi.
//
// Recorre el camí que fa l'administrador: configura el creditor, genera els
// rebuts, crea la remesa, descarrega el XML, envia la remesa, la concilia,
// reintenta un rebut retornat i cancel·la una remesa.
//
// Per executar-les cal una base de dades buida amb l'esquema actual:
//
//   createdb mac_pwa_test
//   TEST_DATABASE_URL='postgresql://admin_mac:Password123!@localhost:5433/mac_pwa_test?schema=public' \
//     npm run test:integration
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

const urlTest = process.env.TEST_DATABASE_URL;
const reason = 'Cal definir TEST_DATABASE_URL per executar les proves d’integració.';

if (urlTest) {
    process.env.DATABASE_URL = urlTest;
}

const { prisma } = await import('../../src/config/prisma.js');
const { AdminClaimsService } = await import('../../src/services/adminClaims.service.js');
const { ConfiguracioClubService } = await import('../../src/services/configuracioClub.service.js');
const { PagamentService } = await import('../../src/services/pagament.service.js');
const { RemesaService } = await import('../../src/services/remesa.service.js');

AdminClaimsService.prototype.getAdminUids = async () => new Set<string>();

const CATEGORIA = 'cat-flux-test';
const QUOTA = 'qc-flux-test';
const USUARI = 'usr-flux-1';
const PERIODE = '2026-12';
const IBAN = 'ES9121000418450200051332';
const NIF = '12345678Z';
const NOM_REMESA = 'Remesa del flux SEPA';

const pagamentService = new PagamentService();
const remesaService = new RemesaService();
const clubService = new ConfiguracioClubService();

async function neteja() {
    await prisma.pagament.deleteMany({ where: { usuariId: USUARI } });
    await prisma.remesa.deleteMany({ where: { nom: NOM_REMESA } });
    await prisma.usuari.deleteMany({ where: { id: USUARI } });
    await prisma.quotaConfig.deleteMany({ where: { id: QUOTA } });
    await prisma.categoria.deleteMany({ where: { id: CATEGORIA } });
    await prisma.configuracioClub.deleteMany();
}

async function prepara() {
    await neteja();

    await prisma.categoria.create({
        data: { id: CATEGORIA, tipus: 'SENIOR', anyNaixement: [], diesActivitat: [] },
    });

    await prisma.quotaConfig.create({
        data: {
            id: QUOTA,
            tipus: 'LLICENCIA',
            nom: 'Llicència del flux SEPA',
            preuBase: 45.5,
            temporadesAplicada: [],
            activa: true,
            categoriaId: CATEGORIA,
        },
    });

    await prisma.usuari.create({
        data: {
            id: USUARI,
            numeroSoci: '500',
            emailPrincipal: 'flux@exemple.com',
            dataNaixement: new Date('1990-05-04'),
            iban: IBAN,
            nomTitularCompte: 'Titular del Flux',
            nifTitularCompte: NIF,
            idMandat: '587-9',
            dataSignaturaMandat: new Date('2026-01-15'),
            firebaseUid: `firebase-${USUARI}`,
            nom: 'Flux',
            cognom1: 'Complet',
            cognom2: 'SEPA',
            categoriaId: CATEGORIA,
        },
    });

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

describe('Flux SEPA complet', { skip: urlTest ? false : reason }, () => {
    before(prepara);
    after(neteja);

    it('recorre tot el camí de l’administrador', async () => {
        // 1) Es generen els rebuts del període.
        const generats = await pagamentService.createByCategories('LLICENCIA', {
            categoriaIds: [CATEGORIA],
            periodeFacturacio: PERIODE,
        });
        assert.equal(generats.creats, 1);

        // 2) La previsualització diu què hi entra i quant suma.
        const preview = await remesaService.preview({ periodeFacturacio: PERIODE });
        assert.equal(preview.nombrePagaments, 1);
        assert.equal(preview.importTotal, 45.5);
        assert.equal(preview.pagamentsExclusos.length, 0);

        // 3) Es crea la remesa: els rebuts passen a EN_REMESA.
        const remesa = await remesaService.create({
            nom: NOM_REMESA,
            dataCobrament: '2026-12-01',
            periodeFacturacio: PERIODE,
        });
        assert.equal(remesa.estat, 'GENERADA');
        assert.equal(remesa.nombrePagaments, 1);

        const rebutEnRemesa = await prisma.pagament.findFirst({ where: { usuariId: USUARI } });
        assert.equal(rebutEnRemesa?.estat, 'EN_REMESA');
        assert.equal(rebutEnRemesa?.remesaId, remesa.id);

        // 4) El fitxer XML és el que s'envia al banc.
        const { xml, idMissatge } = await remesaService.getXml(remesa.id);
        assert.equal(idMissatge, remesa.idMissatge);
        assert.ok(xml.includes(`<MsgId>${remesa.idMissatge}</MsgId>`));
        assert.ok(xml.includes('<NbOfTxs>1</NbOfTxs>'));
        assert.ok(xml.includes('<CtrlSum>45.50</CtrlSum>'));
        assert.ok(xml.includes(`<IBAN>${IBAN}</IBAN>`));
        assert.ok(xml.includes(`<MndtId>587-9</MndtId>`));

        // 5) L'administrador puja el fitxer al banc i marca la remesa com a enviada.
        const enviada = await remesaService.marcarEnviada(remesa.id);
        assert.equal(enviada.estat, 'ENVIADA');
        assert.ok(enviada.enviatEl);

        // 6) El banc liquida la remesa: el rebut queda pagat.
        const conciliada = await remesaService.conciliar(remesa.id, { pagamentsRetornats: [] });
        assert.equal(conciliada.remesa.estat, 'CONCILIADA');
        assert.equal(conciliada.pagats, 1);

        const pagat = await prisma.pagament.findFirst({ where: { usuariId: USUARI } });
        assert.equal(pagat?.estat, 'PAGAT');
        assert.ok(pagat?.dataPagament);

        // 7) Setmanes després el banc retorna el rebut (devolució tardana).
        const retornat = await pagamentService.marcarRetornat(pagat!.id, { motiu: 'AM04 - Saldo insuficient' });
        assert.equal(retornat.estat, 'RETORNAT');
        // La remesa es conserva: la traçabilitat comptable no es perde.
        assert.equal(retornat.remesaId, remesa.id);
        assert.equal(retornat.dataPagament, null);

        // 8) Es reintenta el cobrament: un rebut nou, amb intent incrementat.
        const reintent = await pagamentService.reintentar(pagat!.id, { metodePagament: 'SEPA' });
        assert.equal(reintent.numeroIntent, 2);
        assert.equal(reintent.estat, 'PENDENT');
        assert.equal(reintent.remesaId, null);
        assert.notEqual(reintent.idExtremAExtrem, pagat?.idExtremAExtrem);

        // 9) El reintent entra en una remesa nova.
        const remesa2 = await remesaService.create({
            nom: NOM_REMESA,
            dataCobrament: '2027-01-05',
            periodeFacturacio: PERIODE,
        });
        assert.equal(remesa2.nombrePagaments, 1);

        // 10) Si el banc rebutja el fitxer, la remesa s'anul·la i el rebut torna
        //     a ser pendent (es pot facturar en una altra remesa).
        const anulada = await remesaService.anular(remesa2.id);
        assert.equal(anulada.estat, 'ANULLADA');

        const rebutAlliberat = await prisma.pagament.findFirst({
            where: { usuariId: USUARI, numeroIntent: 2 },
        });
        assert.equal(rebutAlliberat?.estat, 'PENDENT');
        assert.equal(rebutAlliberat?.remesaId, null);
    });
});
