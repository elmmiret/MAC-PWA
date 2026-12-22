// Proves d'integració de la promoció a administrador (necessiten una base de
// dades de proves).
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
import { after, before, describe, it, mock } from 'node:test';

const urlTest = process.env.TEST_DATABASE_URL;
const reason = 'Cal definir TEST_DATABASE_URL per executar les proves d’integració.';

// La base de dades de proves s'ha d'utilitzar abans de carregar el client de
// Prisma (les importacions ESM s'evaluen abans del codi del mòdul).
if (urlTest) {
    process.env.DATABASE_URL = urlTest;
}

const { prisma } = await import('../../src/config/prisma.js');
const { firebaseAdmin } = await import('../../src/config/firebase.js');
const { AuthService } = await import('../../src/services/auth.service.js');
const { AdminClaimsService } = await import('../../src/services/adminClaims.service.js');

const CATEGORIA = 'cat-admin';
const QUOTA = 'qc-admin';
const USUARI_NET = 'usr-admin-net';
const USUARI_AMB_PAGAMENT = 'usr-admin-pagament';
const USUARI_AMB_CATEGORIA = 'usr-admin-categoria';
const USUARIS = [USUARI_NET, USUARI_AMB_PAGAMENT, USUARI_AMB_CATEGORIA];

const service = new AuthService();

// El claim es posa al compte de Firebase: es simula per no dependre'n.
const setCustomUserClaims = mock.method(firebaseAdmin.auth(), 'setCustomUserClaims', async () => undefined);

// Es detecta si la cache d'administradors s'ha invalidat.
let invalidacions = 0;
mock.method(AdminClaimsService.prototype, 'invalidate', function (this: unknown) {
    invalidacions += 1;
});

async function neteja() {
    await prisma.pagament.deleteMany({ where: { usuariId: { in: USUARIS } } });
    await prisma.usuari.deleteMany({ where: { id: { in: USUARIS } } });
    await prisma.quotaConfig.deleteMany({ where: { id: QUOTA } });
    await prisma.categoria.deleteMany({ where: { id: CATEGORIA } });
}

async function prepara() {
    await neteja();

    await prisma.categoria.create({
        data: { id: CATEGORIA, tipus: 'SUB_20', anyNaixement: [], diesActivitat: [] },
    });

    await prisma.quotaConfig.create({
        data: {
            id: QUOTA,
            tipus: 'LLICENCIA',
            nom: 'Llicència de prova (admin)',
            preuBase: 45.5,
            temporadesAplicada: [],
            activa: true,
            categoriaId: CATEGORIA,
        },
    });

    for (const [index, id] of USUARIS.entries()) {
        await prisma.usuari.create({
            data: {
                id,
                numeroSoci: `7${index}`,
                emailPrincipal: `${id}@exemple.com`,
                dataNaixement: new Date('1990-05-04'),
                firebaseUid: `firebase-${id}`,
                nom: `Usuari ${index}`,
                cognom1: 'De',
                cognom2: 'Prova',
            },
        });
    }

    // Aquest usuari té un rebut: un administrador no cobra rebuts.
    await prisma.pagament.create({
        data: {
            usuariId: USUARI_AMB_PAGAMENT,
            quotaConfigId: QUOTA,
            preu: 45.5,
            dataLimit: new Date('2026-12-01'),
            estat: 'PENDENT',
            concepte: 'Quota «Llicència» · SUB_20 · 2026-12',
            periodeFacturacio: '2026-12',
            numeroIntent: 1,
            idExtremAExtrem: 'PAG00000000000000000000000000000001',
        },
    });

    // I aquest altre té categoria: un administrador no apareix a les llistes.
    await prisma.usuari.update({
        where: { id: USUARI_AMB_CATEGORIA },
        data: { categoriaId: CATEGORIA },
    });
}

describe('Promoció a administrador', { skip: urlTest ? false : reason }, () => {
    before(prepara);
    after(neteja);

    it('rebutja un firebaseUid que no correspon a cap usuari', async () => {
        await assert.rejects(
            () => service.setAdmin({ firebaseUid: 'firebase-inexistent' }),
            /No s'ha trobat cap usuari amb aquest identificador de Firebase\./,
        );
        assert.equal(setCustomUserClaims.mock.callCount(), 0);
    });

    it('rebutja un usuari amb pagaments', async () => {
        await assert.rejects(
            () => service.setAdmin({ firebaseUid: `firebase-${USUARI_AMB_PAGAMENT}` }),
            /Un usuari amb pagaments no es pot convertir en administrador\./,
        );
        assert.equal(setCustomUserClaims.mock.callCount(), 0);
    });

    it('rebutja un usuari amb categoria', async () => {
        await assert.rejects(
            () => service.setAdmin({ firebaseUid: `firebase-${USUARI_AMB_CATEGORIA}` }),
            /Un usuari amb categoria no es pot convertir en administrador\./,
        );
        assert.equal(setCustomUserClaims.mock.callCount(), 0);
    });

    it('promou un usuari sense pagaments ni categoria i invalida la cache', async () => {
        const invalidadesAbans = invalidacions;

        await service.setAdmin({ firebaseUid: `firebase-${USUARI_NET}` });

        assert.equal(setCustomUserClaims.mock.callCount(), 1);
        assert.equal(setCustomUserClaims.mock.calls[0]?.arguments[0], `firebase-${USUARI_NET}`);
        assert.deepEqual(setCustomUserClaims.mock.calls[0]?.arguments[1], { admin: true });

        // La cache dels administradors s'ha d'invalidate perquè les llistes
        // filtrin el nou administrador immediatament.
        assert.equal(invalidacions, invalidadesAbans + 1);
    });
});
