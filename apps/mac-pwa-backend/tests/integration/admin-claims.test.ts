// Proves d'integració de la cache d'administradors (necessiten una base de
// dades de proves perquè el servei importa el client de Prisma).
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
import { after, beforeEach, describe, it, mock } from 'node:test';

import { MOTIU_SALT, hiHaBaseDeDadesDeProves } from '../helpers/fixtures.js';

const { firebaseAdmin } = await import('../../src/config/firebase.js');
const { AdminClaimsService, adminClaimsService } = await import('../../src/services/adminClaims.service.js');

// Les pàgines que retorna Firebase en cada crida. La cua es consumeix en
//'ordre, de manera que cada prova pot simular la paginació de Firebase.
let pagines: { users: { uid: string; customClaims?: Record<string, unknown> }[]; pageToken?: string }[] = [];

const listUsers = mock.method(firebaseAdmin.auth(), 'listUsers', async () => {
    return pagines.shift() ?? { users: [] };
});

const service = adminClaimsService;

describe('Cache d’administradors', { skip: hiHaBaseDeDadesDeProves ? false : MOTIU_SALT }, () => {
    beforeEach(() => {
        pagines = [];
        // La cache és compartida per tots els serveis: es buida abans de cada
        // prova perquè el resultat no depengui de l'ordre.
        service.invalidate();
        listUsers.mock.resetCalls();
    });

    after(() => {
        service.invalidate();
    });

    it('retorna els UIDs que tenen el claim d’administrador', async () => {
        pagines = [
            {
                users: [
                    { uid: 'uid-admin-1', customClaims: { admin: true } },
                    { uid: 'uid-normal' },
                    // El claim ha de ser exactament `true`.
                    { uid: 'uid-false', customClaims: { admin: false } },
                    { uid: 'uid-altres-claims', customClaims: { altre: 'valor' } },
                ],
            },
        ];

        const uids = await service.getAdminUids();

        assert.equal(uids.size, 1);
        assert.ok(uids.has('uid-admin-1'));
    });

    it('guarda el resultat en memòria i no torna a preguntar a Firebase', async () => {
        pagines = [{ users: [{ uid: 'uid-admin-1', customClaims: { admin: true } }] }];

        const primera = await service.getAdminUids();
        const segona = await service.getAdminUids();

        assert.equal(primera, segona);
        // Només s'ha enumerat els usuaris de Firebase una vegada.
        assert.equal(listUsers.mock.callCount(), 1);
    });

    it('torna a preguntar a Firebase després d’invalidate', async () => {
        pagines = [{ users: [{ uid: 'uid-admin-1', customClaims: { admin: true } }] }];
        await service.getAdminUids();

        service.invalidate();

        pagines = [{ users: [{ uid: 'uid-admin-2', customClaims: { admin: true } }] }];
        const uids = await service.getAdminUids();

        assert.ok(uids.has('uid-admin-2'));
        assert.ok(!uids.has('uid-admin-1'));
        assert.equal(listUsers.mock.callCount(), 2);
    });

    it('no duplica les consultes quan arriben en paral·lel', async () => {
        pagines = [{ users: [{ uid: 'uid-admin-1', customClaims: { admin: true } }] }];

        const [a, b, c] = await Promise.all([
            service.getAdminUids(),
            service.getAdminUids(),
            service.getAdminUids(),
        ]);

        assert.equal(a, b);
        assert.equal(b, c);
        // Les tres crides comparteixen la mateixa consulta a Firebase.
        assert.equal(listUsers.mock.callCount(), 1);
    });

    it('enumera totes les pàgines d’usuaris de Firebase', async () => {
        pagines = [
            {
                users: [{ uid: 'uid-admin-1', customClaims: { admin: true } }],
                pageToken: 'pàgina-2',
            },
            {
                users: [{ uid: 'uid-admin-2', customClaims: { admin: true } }],
                pageToken: 'pàgina-3',
            },
            {
                users: [{ uid: 'uid-normal' }],
            },
        ];

        const uids = await service.getAdminUids();

        assert.equal(uids.size, 2);
        assert.ok(uids.has('uid-admin-1'));
        assert.ok(uids.has('uid-admin-2'));
        // Tres pàgines: la tercera no en retorna cap més.
        assert.equal(listUsers.mock.callCount(), 3);
    });

    it('la instància nova comparteix la mateixa cache', async () => {
        pagines = [{ users: [{ uid: 'uid-admin-1', customClaims: { admin: true } }] }];

        await service.getAdminUids();
        // Una altra instància no torna a preguntar a Firebase: la cache és del
        // mòdul, no de la instància.
        const altra = new AdminClaimsService();
        const uids = await altra.getAdminUids();

        assert.equal(uids.size, 1);
        assert.equal(listUsers.mock.callCount(), 1);
    });
});
