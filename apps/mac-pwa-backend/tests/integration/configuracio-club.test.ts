// Proves d'integració de la configuració SEPA del club (necessiten una base de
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
import { after, before, describe, it } from 'node:test';

import { IBAN_INVALID, IBAN_VALID, MOTIU_SALT, hiHaBaseDeDadesDeProves, neteja } from '../helpers/fixtures.js';

const { prisma } = await import('../../src/config/prisma.js');
const { ConfiguracioClubService } = await import('../../src/services/configuracioClub.service.js');

const service = new ConfiguracioClubService();

// La configuració del club és una fila única: s'esborra abans i després.
const CONFIGURACIO = {
    nomPresentador: 'Martorell Atlètic Club',
    idPresentador: 'ES-MAC-PADEL',
    nomCreditor: 'Martorell Atlètic Club',
    paisCreditor: 'ES',
    adrecaCreditor: 'Carrer de la Creu 1',
    ibanCreditor: IBAN_VALID,
    bicCreditor: 'CAIXESBBXXX',
    idCreditorSepa: 'ES18ZZZ',
    nomCreditorFinal: 'Martorell Atlètic Club',
    idCreditorFinal: 'ES-MAC-PADEL',
    apuntamentAgrupat: false,
};

async function netejaClub() {
    await neteja(prisma, { configuracioClub: true });
}

describe('Configuració SEPA del club', { skip: hiHaBaseDeDadesDeProves ? false : MOTIU_SALT }, () => {
    before(netejaClub);
    after(netejaClub);

    it('retorna null quan encara no s’ha configurat', async () => {
        assert.equal(await service.get(), null);
    });

    it('crea la configuració i la normalitza', async () => {
        const configuracio = await service.update({
            ...CONFIGURACIO,
            // L'IBAN pot arribar amb espais i minúscules.
            ibanCreditor: 'es91 2100 0418 4502 0005 1332',
            paisCreditor: 'es',
        });

        assert.equal(configuracio.ibanCreditor, IBAN_VALID);
        // El país es desa en majúscules.
        assert.equal(configuracio.paisCreditor, 'ES');
        assert.equal(configuracio.apuntamentAgrupat, false);
        assert.equal(configuracio.nomPresentador, 'Martorell Atlètic Club');

        // La configuració és una fila única: la segona lectura la retorna.
        const llegida = await service.get();
        assert.equal(llegida?.ibanCreditor, IBAN_VALID);
    });

    it('actualitza la configuració existent en lloc de crear-ne una de nova', async () => {
        await service.update(CONFIGURACIO);
        await service.update({ ...CONFIGURACIO, bicCreditor: 'BICICESCXXX', apuntamentAgrupat: true });

        assert.equal(await prisma.configuracioClub.count(), 1);
        const configuracio = await service.get();
        assert.equal(configuracio?.bicCreditor, 'BICICESCXXX');
        assert.equal(configuracio?.apuntamentAgrupat, true);
    });

    it('rebutja els camps obligatoris', async () => {
        await assert.rejects(
            () => service.update({ ...CONFIGURACIO, nomPresentador: '  ' }),
            /El nom del presentador és obligatori\./,
        );

        await assert.rejects(
            () => service.update({ ...CONFIGURACIO, idPresentador: '' }),
            /L’identificador del presentador és obligatori\./,
        );

        await assert.rejects(
            () => service.update({ ...CONFIGURACIO, bicCreditor: '' }),
            /El BIC del creditor és obligatori\./,
        );

        await assert.rejects(
            () => service.update({ ...CONFIGURACIO, ibanCreditor: '  ' }),
            /Cal indicar l’IBAN del creditor\./,
        );
    });

    it('rebutja un país que no sigui un codi ISO de dues lletres', async () => {
        await assert.rejects(
            () => service.update({ ...CONFIGURACIO, paisCreditor: 'E1' }),
            /El país del creditor ha de ser un codi ISO de dues lletres \(p\. ex\. «ES»\)\./,
        );
    });

    it('rebutja un IBAN invàlid o massa llarg', async () => {
        await assert.rejects(
            () => service.update({ ...CONFIGURACIO, ibanCreditor: IBAN_INVALID }),
            /L’IBAN del creditor no és vàlid\./,
        );

        await assert.rejects(
            () => service.update({ ...CONFIGURACIO, ibanCreditor: 'ES'.padEnd(35, '1') }),
            /L’IBAN del creditor no pot tenir més de 34 caràcters\./,
        );
    });

    it('desa el logotip del club i el retorna a tothom', async () => {
        const logotip = 'https://firebasestorage.googleapis.com/v0/b/bucket/o/club%2Flogotip.png?alt=media';

        const configuracio = await service.update({ ...CONFIGURACIO, logotip });

        assert.equal(configuracio.logotip, logotip);
        assert.equal(await service.getLogotip(), logotip);
    });

    it('no toca el logotip si no s\'envia i el pot treure', async () => {
        const logotip = 'https://firebasestorage.googleapis.com/v0/b/bucket/o/club%2Flogotip.png?alt=media';

        await service.update({ ...CONFIGURACIO, logotip });

        // Sense logotip al body, el logotip es queda.
        const senseCanvi = await service.update({ ...CONFIGURACIO });
        assert.equal(senseCanvi.logotip, logotip);

        // Amb el logotip buit, s'esborra.
        const senseLogotip = await service.update({ ...CONFIGURACIO, logotip: null });
        assert.equal(senseLogotip.logotip, null);
        assert.equal(await service.getLogotip(), null);
    });

    it('rebutja un logotip que no sigui una URL', async () => {
        await assert.rejects(
            () => service.update({ ...CONFIGURACIO, logotip: 'no és una url' }),
            /El logotip ha de ser una URL/,
        );
    });

    it('rebutja els textos que superen la longitud màxima', async () => {
        await assert.rejects(
            () => service.update({ ...CONFIGURACIO, nomPresentador: 'x'.repeat(71) }),
            /El nom del presentador no pot tenir més de 70 caràcters\./,
        );

        await assert.rejects(
            () => service.update({ ...CONFIGURACIO, idPresentador: 'x'.repeat(36) }),
            /L’identificador del presentador no pot tenir més de 35 caràcters\./,
        );

        await assert.rejects(
            () => service.update({ ...CONFIGURACIO, bicCreditor: 'x'.repeat(12) }),
            /El BIC del creditor no pot tenir més de 11 caràcters\./,
        );
    });
});
