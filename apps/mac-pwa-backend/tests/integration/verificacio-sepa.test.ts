// Proves de conformitat amb l'especificació SEPA (la llista de verificació de
// la secció 7 de Documentació.txt convertida en asercions executables).
//
// Cada prova comprova un punt de la checklist: els identificadors de 35
// caràcters, el `remesa_id` nul, la devolució tardana, les etiquetes exactes
// del fitxer XML del club i la idempotència de la generació.
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';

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
const { buildEndToEndId, buildMsgId, buildMndtId, buildPmtInfId } = await import('../../src/utils/sepa/identifiers.js');
const { validarIban } = await import('../../src/utils/sepa/iban.js');
const { validarNif } = await import('../../src/utils/sepa/nif.js');
const { netejarTextSepa } = await import('../../src/utils/sepa/text.js');
const { sumCents, toCents } = await import('../../src/utils/sepa/amount.js');

AdminClaimsService.prototype.getAdminUids = async () => new Set<string>();

const CATEGORIA = 'cat-verif-test';
const QUOTA = 'qc-verif-test';
const USUARI = 'usr-verif-1';
const PERIODE = '2026-12';
const IBAN = 'ES9121000418450200051332';
const DNI = '12345678Z';
const NOM_REMESA = 'Remesa de verificació';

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
        data: { id: CATEGORIA, tipus: 'G_A_S', anyNaixement: [], diesActivitat: [] },
    });

    await prisma.quotaConfig.create({
        data: {
            id: QUOTA,
            tipus: 'LLICENCIA',
            nom: 'Llicència de verificació',
            preuBase: 45.5,
            temporadesAplicada: [],
            activa: true,
            categoriaId: CATEGORIA,
        },
    });

    await prisma.usuari.create({
        data: {
            id: USUARI,
            numeroSoci: '600',
            emailPrincipal: 'verificacio@exemple.com',
            dataNaixement: new Date('1990-05-04'),
            iban: IBAN,
            nomTitularCompte: 'Titular de Verificació',
            dniTitularCompte: DNI,
            idMandat: '587-1',
            dataSignaturaMandat: new Date('2026-01-15'),
            firebaseUid: `firebase-${USUARI}`,
            nom: 'Verificació',
            cognom1: 'Del',
            cognom2: 'Sistema',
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

// Deixa un sol rebut nou en PENDENT i esborra les remeses de la prova, de
// manera que cada prova parteixi del mateix estat.
async function reset() {
    await prisma.pagament.deleteMany({ where: { usuariId: USUARI } });
    await prisma.remesa.deleteMany({ where: { nom: NOM_REMESA } });

    await prisma.pagament.create({
        data: {
            id: 'pag-verif-1',
            usuariId: USUARI,
            quotaConfigId: QUOTA,
            preu: 45.5,
            dataLimit: new Date('2027-02-01'),
            concepte: 'Quota «Llicència» · G_A_S · 2026-12',
            periodeFacturacio: PERIODE,
            estat: 'PENDENT',
            idExtremAExtrem: 'PAG' + 'D'.repeat(32),
        },
    });
}

describe('Conformitat amb l’especificació SEPA', { skip: urlTest ? false : reason }, () => {
    before(prepara);
    beforeEach(reset);
    after(neteja);

    it('els identificadors SEPA derivats d’UUID no passen de 35 caràcters', () => {
        const uuid = '3f6a1c2e-9b8d-4a7c-8e5f-1d2b3c4d5e6f';

        const msgId = buildMsgId(uuid, new Date('2026-12-17T10:30:00Z'));
        const pmtInfId = buildPmtInfId(msgId, 'RCUR');
        const mndtId = buildMndtId(uuid);
        const endToEndId = buildEndToEndId(uuid);

        for (const [identificador, valor] of [
            ['MsgId', msgId],
            ['PmtInfId', pmtInfId],
            ['MndtId', mndtId],
            ['EndToEndId', endToEndId],
        ] as const) {
            assert.ok(valor.length > 0, `${identificador} és buit`);
            assert.ok(valor.length <= 35, `${identificador} fa ${valor.length} caràcters`);
        }

        // Els prefixes del projecte.
        assert.ok(msgId.startsWith('REM'));
        assert.ok(endToEndId.startsWith('PAG'));
        assert.ok(mndtId.startsWith('MND-'));
        assert.equal(endToEndId.length, 35);
    });

    it('valida l’IBAN, el DNI/NIE i neteja el text SEPA', () => {
        assert.equal(validarIban(IBAN), true);
        assert.equal(validarIban('ES9121000418450200051333'), false);
        assert.equal(validarNif(DNI), true);
        assert.equal(validarNif('12345678A'), false);

        // Els accents i la ela geminada es netegen; el text es retalla.
        assert.equal(netejarTextSepa('l·lïcència àèíóú ç', 70), 'llicencia aeiou c');
        assert.equal(netejarTextSepa('L·l', 70), 'L l');
        assert.ok(netejarTextSepa('Una frase llarguíssima', 10).length <= 10);
    });

    it('calcula el CtrlSum en cèntims enters, sense errors de coma flotant', () => {
        const imports = [0.1, 0.2, 45.5];
        // 10 + 20 + 4550 = 4580 cèntims: la suma en cèntims és exacta.
        assert.equal(sumCents(imports), 4580);
        assert.equal(toCents(45.5), 4550);
        // La suma en coma flotant pot perdre els cèntims.
        assert.equal(sumCents([0.1, 0.2]) / 100, 0.3);
    });

    it('la generació és idempotent i el intent és sempre max + 1', async () => {
        // Es comença sense cap rebut del període.
        await prisma.pagament.deleteMany({ where: { usuariId: USUARI } });

        const primera = await pagamentService.createByCategories('LLICENCIA', {
            categoriaIds: [CATEGORIA],
            periodeFacturacio: PERIODE,
        });
        assert.equal(primera.creats, 1);
        assert.equal(primera.omesosJaExistents, 0);

        // La mateixa generació no crea res.
        const segona = await pagamentService.createByCategories('LLICENCIA', {
            categoriaIds: [CATEGORIA],
            periodeFacturacio: PERIODE,
        });
        assert.equal(segona.creats, 0);
        assert.equal(segona.omesosJaExistents, 1);

        // Un rebut anul·lat no bloqueja el cobrament, però el rebut nou és un
        // intent nou (l'índex únic ho exigeix).
        const rebut = await prisma.pagament.findFirst({ where: { usuariId: USUARI } });
        assert.ok(rebut);
        await prisma.pagament.update({ where: { id: rebut.id }, data: { estat: 'ANULLAT' } });

        const tercera = await pagamentService.createByCategories('LLICENCIA', {
            categoriaIds: [CATEGORIA],
            periodeFacturacio: PERIODE,
        });
        assert.equal(tercera.creats, 1);

        const rebuts = await prisma.pagament.findMany({
            where: { usuariId: USUARI },
            orderBy: { numeroIntent: 'asc' },
        });
        assert.deepEqual(rebuts.map((r) => r.numeroIntent), [1, 2]);
    });

    it('el fitxer XML té exactament les etiquetes del fitxer del club', async () => {
        const remesa = await remesaService.create({
            nom: NOM_REMESA,
            dataCobrament: '2026-12-01',
            periodeFacturacio: PERIODE,
        });

        const { xml } = await remesaService.getXml(remesa.id);

        // L'estructura exacta del club.
        assert.ok(xml.includes('<InitgPty>'));
        assert.ok(xml.includes('<BtchBookg>false</BtchBookg>'));
        assert.ok(xml.includes('<PstlAdr>'));
        assert.ok(xml.includes('<UltmtCdtr>'));
        assert.ok(xml.includes('<DbtrAgt>'));
        assert.ok(xml.includes('<FinInstnId/>'));
        assert.ok(xml.includes('<Dbtr>'));
        assert.ok(xml.includes('<Issr>NIF</Issr>'));
        assert.ok(xml.includes('<CstmrDrctDbtInitn>'));
        assert.ok(xml.includes('<SvcLvl>'));
        assert.ok(xml.includes('<LclInstrm>'));
        assert.ok(xml.includes('<Cd>SEPA</Cd>'));
        assert.ok(xml.includes('<Cd>CORE</Cd>'));
        assert.ok(xml.includes('<PmtMtd>DD</PmtMtd>'));

        // Els imports sempre amb dos decimals.
        assert.ok(xml.includes('<CtrlSum>45.50</CtrlSum>'));
        assert.ok(xml.includes('<InstdAmt Ccy="EUR">45.50</InstdAmt>'));
    });

    it('un rebut d’una remesa no es pot incloure en una altra (doble inclusió)', async () => {
        const remesa = await remesaService.create({
            nom: NOM_REMESA,
            dataCobrament: '2026-12-01',
            periodeFacturacio: PERIODE,
        });

        const rebut = await prisma.pagament.findFirst({ where: { usuariId: USUARI, remesaId: remesa.id } });
        assert.ok(rebut);

        // Sense ids, la previsualització només proposa els rebuts PENDENT: el
        // d’aquesta remesa ja no s’hi troba.
        const preview = await remesaService.preview({ periodeFacturacio: PERIODE });
        assert.equal(preview.nombrePagaments, 0);
        assert.equal(preview.pagamentsExclusos.length, 0);

        // Amb l'id, la previsualització explica per què no hi entra.
        const ambId = await remesaService.preview({ pagamentIds: [rebut.id] });
        assert.equal(ambId.nombrePagaments, 0);
        assert.ok(ambId.pagamentsExclusos[0]?.motius.includes('El rebut ja pertany a una remesa.'));

        // I no es pot tornar a crear una remesa amb el mateix rebut.
        await assert.rejects(
            remesaService.create({
                nom: NOM_REMESA,
                dataCobrament: '2026-12-01',
                pagamentIds: [rebut.id],
            }),
            /No hi ha cap rebut elegible/,
        );
    });

    it('anul·lar una remesa torna el rebut a PENDENT i es deixa el remesa_id', async () => {
        const remesa = await remesaService.create({
            nom: NOM_REMESA,
            dataCobrament: '2026-12-01',
            periodeFacturacio: PERIODE,
        });

        const rebut = await prisma.pagament.findFirst({ where: { usuariId: USUARI, remesaId: remesa.id } });
        assert.ok(rebut);

        await remesaService.anular(remesa.id);

        const alliberat = await prisma.pagament.findUnique({ where: { id: rebut.id } });
        assert.equal(alliberat?.estat, 'PENDENT');
        assert.equal(alliberat?.remesaId, null);
    });

    it('marcar un pagament com a RETORNAT no esborra el seu remesa_id', async () => {
        const remesa = await remesaService.create({
            nom: NOM_REMESA,
            dataCobrament: '2026-12-01',
            periodeFacturacio: PERIODE,
        });

        const rebut = await prisma.pagament.findFirst({ where: { usuariId: USUARI, remesaId: remesa.id } });
        assert.ok(rebut);

        // El banc liquida la remesa.
        await remesaService.marcarEnviada(remesa.id);
        await remesaService.conciliar(remesa.id, { pagamentsRetornats: [] });

        const pagat = await prisma.pagament.findUnique({ where: { id: rebut.id } });
        assert.equal(pagat?.estat, 'PAGAT');

        // Setmanes després el banc el retorna: la remesa es conserva.
        const retornat = await pagamentService.marcarRetornat(rebut.id, { motiu: 'AM04' });
        assert.equal(retornat.estat, 'RETORNAT');
        assert.equal(retornat.remesaId, remesa.id);
        assert.equal(retornat.dataPagament, null);

        // I el reintent crea un rebut nou (intent incrementat, remesa nova).
        const reintent = await pagamentService.reintentar(rebut.id, { metodePagament: 'SEPA' });
        assert.equal(reintent.numeroIntent, 2);
        assert.equal(reintent.remesaId, null);
        assert.notEqual(reintent.idExtremAExtrem, pagat?.idExtremAExtrem);
    });
});
