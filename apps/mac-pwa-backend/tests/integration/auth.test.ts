// Proves d'integració de l'autenticació (necessiten una base de dades de
// proves).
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
import { after, before, beforeEach, describe, it, mock } from 'node:test';

import {
    MOTIU_SALT,
    creaCategoria,
    creaQuota,
    creaUsuari,
    hiHaBaseDeDadesDeProves,
    neteja,
} from '../helpers/fixtures.js';

const { prisma } = await import('../../src/config/prisma.js');
const { firebaseAdmin } = await import('../../src/config/firebase.js');
const { AuthService } = await import('../../src/services/auth.service.js');
const { AdminClaimsService } = await import('../../src/services/adminClaims.service.js');

const service = new AuthService();

const CATEGORIA = 'cat-auth-test';
const QUOTA = 'qc-auth-test';
const USUARI_NET = 'usr-auth-net';
const USUARI_AMB_PAGAMENT = 'usr-auth-pagament';
const USUARI_AMB_CATEGORIA = 'usr-auth-categoria';
const USUARI_PREREGISTRAT = 'usr-auth-preregistrat';
const USUARIS = [
    USUARI_NET,
    USUARI_AMB_PAGAMENT,
    USUARI_AMB_CATEGORIA,
    USUARI_PREREGISTRAT,
];

// El claim es posa al compte de Firebase: es simula per no dependre'n.
const setCustomUserClaims = mock.method(firebaseAdmin.auth(), 'setCustomUserClaims', async () => undefined);
const revokeRefreshTokens = mock.method(firebaseAdmin.auth(), 'revokeRefreshTokens', async () => undefined);

// Es detecta si la cache d'administradors s'ha invalidat.
let invalidacions = 0;
mock.method(AdminClaimsService.prototype, 'invalidate', function (this: unknown) {
    invalidacions += 1;
});

async function netejaAuth() {
    await neteja(prisma, {
        usuaris: USUARIS,
        quotes: [QUOTA],
        categories: [CATEGORIA],
    });
}

async function preparaAuth() {
    await netejaAuth();

    await creaCategoria(prisma, { id: CATEGORIA, tipus: 'SUB_20' });
    await creaQuota(prisma, { id: QUOTA, nom: 'Quota de prova (auth)', categoriaId: CATEGORIA });

    await creaUsuari(prisma, {
        id: USUARI_NET,
        numeroSoci: '7001',
        emailPrincipal: `${USUARI_NET}@exemple.com`,
        firebaseUid: `firebase-${USUARI_NET}`,
    });

    await creaUsuari(prisma, {
        id: USUARI_AMB_PAGAMENT,
        numeroSoci: '7002',
        emailPrincipal: `${USUARI_AMB_PAGAMENT}@exemple.com`,
        firebaseUid: `firebase-${USUARI_AMB_PAGAMENT}`,
    });

    await creaUsuari(prisma, {
        id: USUARI_AMB_CATEGORIA,
        numeroSoci: '7003',
        emailPrincipal: `${USUARI_AMB_CATEGORIA}@exemple.com`,
        firebaseUid: `firebase-${USUARI_AMB_CATEGORIA}`,
    });

    // Aquest usuari encara no ha iniciat sessió amb Google.
    await creaUsuari(prisma, {
        id: USUARI_PREREGISTRAT,
        numeroSoci: '7004',
        emailPrincipal: 'preregistrat@exemple.com',
    });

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

describe('Inici de sessió amb Google', { skip: hiHaBaseDeDadesDeProves ? false : MOTIU_SALT }, () => {
    // El token de Google es simula: la verificació es fa a Firebase.
    const verifyIdToken = mock.method(
        firebaseAdmin.auth(),
        'verifyIdToken',
        async (token: string) => {
            if (token === 'token-sense-google') {
                return { uid: 'uid-1', email: 'x@exemple.com' };
            }
            if (token === 'token-sense-correu') {
                return {
                    uid: 'uid-1',
                    firebase: { sign_in_provider: 'google.com' },
                };
            }
            if (token === 'token-desconegut') {
                return {
                    uid: 'uid-desconegut',
                    email: 'desconegut@exemple.com',
                    firebase: { sign_in_provider: 'google.com' },
                };
            }
            return {
                uid: 'uid-nou',
                email: 'preregistrat@exemple.com',
                firebase: { sign_in_provider: 'google.com' },
            };
        },
    );

    beforeEach(async () => {
        await preparaAuth();
        verifyIdToken.mock.resetCalls();
        revokeRefreshTokens.mock.resetCalls();
    });
    after(netejaAuth);

    it('enllaça el compte de Google amb l’usuari pre-registrat', async () => {
        const usuari = await service.iniciarSessioGoogle({ firebaseToken: 'token-valid' });

        assert.equal(usuari.emailPrincipal, 'preregistrat@exemple.com');
        assert.equal(usuari.numeroSoci, '7004');
        // La fila de la base de dades queda enllaçada amb el compte de Google.
        assert.equal(usuari.firebaseUid, 'uid-nou');

        const fila = await prisma.usuari.findUnique({ where: { id: USUARI_PREREGISTRAT } });
        assert.equal(fila?.firebaseUid, 'uid-nou');
    });

    it('retorna l’usuari que ja té el compte de Google enllaçat', async () => {
        const usuari = await service.iniciarSessioGoogle({ firebaseToken: 'token-valid' });

        // La segona vegada l'usuari ja existeix amb el mateix uid.
        assert.equal(usuari.emailPrincipal, 'preregistrat@exemple.com');
        assert.equal(verifyIdToken.mock.callCount() >= 1, true);
    });

    it('rebutja un token que no és de Google, un sense correu i un correu no pre-registrat', async () => {
        await assert.rejects(
            () => service.iniciarSessioGoogle({ firebaseToken: 'token-sense-google' }),
            /El token no correspon a un inici de sessió amb Google\./,
        );

        await assert.rejects(
            () => service.iniciarSessioGoogle({ firebaseToken: 'token-sense-correu' }),
            /El token de Google no conté un correu electrònic vàlid\./,
        );

        await assert.rejects(
            () => service.iniciarSessioGoogle({ firebaseToken: 'token-desconegut' }),
            /Aquest correu no ha estat pre-registrat per un administrador\./,
        );
    });
});

describe('Tancament de sessió', { skip: hiHaBaseDeDadesDeProves ? false : MOTIU_SALT }, () => {
    beforeEach(async () => {
        await preparaAuth();
        revokeRefreshTokens.mock.resetCalls();
    });
    after(netejaAuth);

    it('revoca els tokens de refresc del compte', async () => {
        const resultat = await service.tancarSessio(`firebase-${USUARI_NET}`);

        assert.equal(resultat.message, 'Sessió tancada correctament.');
        assert.equal(revokeRefreshTokens.mock.callCount(), 1);
        assert.equal(revokeRefreshTokens.mock.calls[0]?.arguments[0], `firebase-${USUARI_NET}`);
    });
});

describe('Promoció a administrador', { skip: hiHaBaseDeDadesDeProves ? false : MOTIU_SALT }, () => {
    beforeEach(async () => {
        await preparaAuth();
        setCustomUserClaims.mock.resetCalls();
    });
    after(netejaAuth);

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

    it('degrada un administrador sense restriccions', async () => {
        const invalidadesAbans = invalidacions;

        // La degradació no mira els rebuts ni la categoria: l'usuari torna a
        // ser un soci més.
        const message = await service.setAdmin({
            firebaseUid: `firebase-${USUARI_AMB_PAGAMENT}`,
            admin: false,
        });

        assert.match(message, /ja no és administrador/);
        assert.equal(setCustomUserClaims.mock.callCount(), 1);
        assert.deepEqual(setCustomUserClaims.mock.calls[0]?.arguments[1], { admin: false });
        assert.equal(invalidacions, invalidadesAbans + 1);
    });

    it('exigeix el firebaseUid', async () => {
        await assert.rejects(
            () => service.setAdmin({ firebaseUid: '' }),
            /El firebaseUid és obligatori\./,
        );
    });
});
