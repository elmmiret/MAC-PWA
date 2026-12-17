import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { validarNif } from '../../src/utils/sepa/nif.js';

describe('validarNif', () => {
    it('accepta un DNI vàlid', () => {
        assert.equal(validarNif('12345678Z'), true);
        assert.equal(validarNif('00000000T'), true);
    });

    it('accepta un NIE vàlid', () => {
        assert.equal(validarNif('X1234567L'), true);
        assert.equal(validarNif('Y1234567X'), true);
        assert.equal(validarNif('Z1234567R'), true);
    });

    it('rebutja un DNI amb la lletra de control incorrecta', () => {
        assert.equal(validarNif('12345678A'), false);
    });

    it('rebutja un NIE amb la lletra de control incorrecta', () => {
        assert.equal(validarNif('X1234567A'), false);
    });

    it('rebutja un NIF amb el format incorrecte', () => {
        assert.equal(validarNif('12345678'), false);
        assert.equal(validarNif('ABCDEFG'), false);
        assert.equal(validarNif(''), false);
    });

    it('ignora els espais i les majúscules', () => {
        assert.equal(validarNif(' 12345678z '), true);
    });
});
