import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { normalizeIban, validarIban } from '../../src/utils/sepa/iban.js';

describe('validarIban', () => {
    it('accepta un IBAN espanyol vàlid', () => {
        assert.equal(validarIban('ES9121000418450200051332'), true);
    });

    it('accepta un IBAN amb espais i en minúscules', () => {
        assert.equal(validarIban('es91 2100 0418 4502 0005 1332'), true);
    });

    it('accepta IBANs d’altres països (el format és ISO 13616)', () => {
        assert.equal(validarIban('GB82WEST12345698765432'), true);
        assert.equal(validarIban('DE89370400440532013000'), true);
    });

    it('rebutja un IBAN amb el checksum incorrecte', () => {
        assert.equal(validarIban('ES9121000418450200051333'), false);
    });

    it('rebutja un IBAN amb el format incorrecte', () => {
        assert.equal(validarIban('ES912100041845020005133'), false);
        assert.equal(validarIban('9121000418450200051332ES'), false);
        assert.equal(validarIban('IBAN1234567890'), false);
    });

    it('rebutja un IBAN buit', () => {
        assert.equal(validarIban(''), false);
        assert.equal(validarIban('    '), false);
    });
});

describe('normalizeIban', () => {
    it('elimina els espais i posa les majúscules', () => {
        assert.equal(normalizeIban(' es91 2100 0418 4502 0005 1332 '), 'ES9121000418450200051332');
    });

    it('deixa intacte un IBAN ja normalitzat', () => {
        assert.equal(normalizeIban('ES9121000418450200051332'), 'ES9121000418450200051332');
    });
});
