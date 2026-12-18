import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { formatAmount, formatCents, sumCents, toCents } from '../../src/utils/sepa/amount.js';

describe('toCents', () => {
    it('converteix els euros en cèntims enters', () => {
        assert.equal(toCents(45.5), 4550);
        assert.equal(toCents(45.1), 4510);
        assert.equal(toCents(0.01), 1);
    });

    it('arrodoneix a l.enter més proper', () => {
        assert.equal(toCents(0.145), 15);
        assert.equal(toCents(1.005), 101);
    });

    it('rebutja un valor que no és un número', () => {
        assert.throws(() => toCents(Number.NaN), /no és un número vàlid/);
    });
});

describe('formatCents i formatAmount', () => {
    it('formaten sempre amb dos decimals', () => {
        assert.equal(formatCents(4510), '45.10');
        assert.equal(formatAmount(45.1), '45.10');
        assert.equal(formatAmount(45), '45.00');
        assert.equal(formatAmount(0.5), '0.50');
    });

    it('usa el punt com a separador decimal', () => {
        assert.equal(formatAmount(1234.56), '1234.56');
    });
});

describe('sumCents', () => {
    it('suma en cèntims enters (sense errors de coma flotant)', () => {
        // 0.1 + 0.2 en coma flotant és 0.30000000000000004.
        assert.equal(sumCents([0.1, 0.2]), 30);
        assert.equal(sumCents([45.5, 45.5, 45.5]), 13650);
    });

    it('suma zero si no hi ha imports', () => {
        assert.equal(sumCents([]), 0);
    });
});
