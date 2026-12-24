import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { MAX_SEPA_ID_LENGTH } from '../../src/config/sepa.js';
import {
    assertSepaId,
    base62FromUuid,
    buildEndToEndId,
    buildMndtId,
    buildMsgId,
    buildPmtInfId,
    compactUuid,
} from '../../src/utils/sepa/identifiers.js';

// UUID de prova (36 caràcters).
const UUID = '3f2504e0-4f89-11d3-9a0c-0305e82c3301';

describe('compactUuid', () => {
    it('elimina els guions i posa les majúscules', () => {
        assert.equal(compactUuid(UUID), '3F2504E04F8911D39A0C0305E82C3301');
    });

    it('té 32 caràcters', () => {
        assert.equal(compactUuid(UUID).length, 32);
    });
});

describe('base62FromUuid', () => {
    it('codifica els 128 bits en 22 caràcters', () => {
        assert.equal(base62FromUuid(UUID).length, 22);
    });

    it('és determinista', () => {
        assert.equal(base62FromUuid(UUID), base62FromUuid(UUID));
    });

    it('dóna valors diferents per UUID diferents', () => {
        assert.notEqual(base62FromUuid(UUID), base62FromUuid('00000000-0000-0000-0000-000000000000'));
    });

    it('rebutja un UUID amb un format invàlid', () => {
        assert.throws(() => base62FromUuid('no-es-un-uuid'), /format vàlid/);
    });
});

describe('assertSepaId', () => {
    it('accepta un identificador de 35 caràcters', () => {
        assert.equal(assertSepaId('A'.repeat(35), 'EndToEndId').length, 35);
    });

    it('rebutja un identificador buit', () => {
        assert.throws(() => assertSepaId('', 'EndToEndId'), /entre 1 i 35 caràcters/);
    });

    it('rebutja un identificador de més de 35 caràcters', () => {
        assert.throws(() => assertSepaId('A'.repeat(36), 'EndToEndId'), /entre 1 i 35 caràcters/);
    });
});

describe('buildEndToEndId', () => {
    it('té 35 caràcters exactes', () => {
        const id = buildEndToEndId(UUID);
        assert.equal(id.length, 35);
        assert.equal(id.length, MAX_SEPA_ID_LENGTH);
        assert.ok(id.startsWith('PAG'));
    });

    it('és únic per pagament', () => {
        assert.notEqual(buildEndToEndId(UUID), buildEndToEndId('00000000-0000-0000-0000-000000000000'));
    });

    it('rebutja un id que no és un UUID', () => {
        assert.throws(() => buildEndToEndId('12345'), /format d'UUID vàlid/);
    });
});

describe('buildMsgId', () => {
    it('té 29 caràcters i comença per REM', () => {
        const id = buildMsgId(UUID, new Date('2026-12-16T12:30:00Z'));
        assert.equal(id.length, 29);
        assert.ok(id.startsWith('REM'));
        assert.ok(id.includes('20261216'));
    });

    it('usa la zona horària de l’aplicació (Europe/Madrid)', () => {
        // La mateixa hora local és un dia diferent segons la zona horària.
        const id = buildMsgId(UUID, new Date('2026-12-16T23:30:00Z'));
        assert.ok(id.includes('20261217'), id);
    });

    it('rebutja un id que no és un UUID', () => {
        assert.throws(() => buildMsgId('12345', new Date()), /format d'UUID vàlid/);
    });
});

describe('buildPmtInfId', () => {
    it('concatena el MsgId i la seqüència', () => {
        const msgId = buildMsgId(UUID, new Date('2026-12-16T12:30:00Z'));
        const pmtInfId = buildPmtInfId(msgId, 'RCUR');
        assert.equal(pmtInfId, `${msgId}-RCUR`);
        assert.equal(pmtInfId.length, 34);
    });

    it('no passa de 35 caràcters', () => {
        const msgId = buildMsgId(UUID, new Date('2026-12-16T12:30:00Z'));
        assert.ok(buildPmtInfId(msgId, 'RCUR').length <= MAX_SEPA_ID_LENGTH);
    });
});

describe('buildMndtId', () => {
    it('té 26 caràcters', () => {
        assert.equal(buildMndtId(UUID).length, 26);
    });

    it('comença per MND-', () => {
        assert.ok(buildMndtId(UUID).startsWith('MND-'));
    });
});
