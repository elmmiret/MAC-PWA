import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
    PERIODE_FACTURACIO_EXAMPLE,
    isValidPeriodeFacturacio,
    normalizePeriodeFacturacio,
    validatePeriodeFacturacio,
} from '../../src/utils/periodes.js';

describe('Període de facturació', () => {
    it('accepta el format AAAA-MM', () => {
        assert.equal(isValidPeriodeFacturacio('2026-12'), true);
        assert.equal(isValidPeriodeFacturacio('2026-01'), true);
        assert.equal(isValidPeriodeFacturacio('2026-09'), true);
        assert.equal(validatePeriodeFacturacio('2026-12'), '2026-12');
    });

    it('retalla els espais sobrants', () => {
        assert.equal(normalizePeriodeFacturacio('  2026-12  '), '2026-12');
        assert.equal(validatePeriodeFacturacio(' 2026-12 '), '2026-12');
    });

    it('rebutja els mesos que no existeixen', () => {
        assert.equal(isValidPeriodeFacturacio('2026-00'), false);
        assert.equal(isValidPeriodeFacturacio('2026-13'), false);
        assert.equal(isValidPeriodeFacturacio('2026-1'), false);
        assert.equal(isValidPeriodeFacturacio('2026-012'), false);
    });

    it('rebutja els formats que no són AAAA-MM', () => {
        assert.equal(isValidPeriodeFacturacio('2026'), false);
        assert.equal(isValidPeriodeFacturacio('2026/2027'), false);
        assert.equal(isValidPeriodeFacturacio('desembre 2026'), false);
        assert.equal(isValidPeriodeFacturacio('12-2026'), false);
    });

    it('exigeix el període', () => {
        assert.throws(() => validatePeriodeFacturacio(''), /Cal indicar el període de facturació\./);
        assert.throws(() => validatePeriodeFacturacio(undefined), /Cal indicar el període de facturació\./);
    });

    it('explica el format correcte quan el període no és vàlid', () => {
        assert.throws(
            () => validatePeriodeFacturacio('2026/2027'),
            new RegExp(`format AAAA-MM.*«${PERIODE_FACTURACIO_EXAMPLE}»`),
        );
    });
});
