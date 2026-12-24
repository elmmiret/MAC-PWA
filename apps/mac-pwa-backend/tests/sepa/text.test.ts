import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { netejarTextSepa } from '../../src/utils/sepa/text.js';

describe('netejarTextSepa', () => {
    it('elimina els accents', () => {
        assert.equal(netejarTextSepa('Quota Llicència', 70), 'Quota Llicencia');
        assert.equal(netejarTextSepa('Àngel', 70), 'Angel');
        assert.equal(netejarTextSepa('Núñez', 70), 'Nunez');
    });

    it('elimina la cedilla i la diéresis', () => {
        assert.equal(netejarTextSepa('García', 70), 'Garcia');
        assert.equal(netejarTextSepa('Müller', 70), 'Muller');
    });

    it('substitueix l’ela geminada', () => {
        assert.equal(netejarTextSepa('Paral·lel', 70), 'Parallel');
    });

    it('substitueix el punt medi per un espai', () => {
        assert.equal(netejarTextSepa('Camp · Mar', 70), 'Camp Mar');
    });

    it('elimina els caràcters que el fitxer no admet', () => {
        assert.equal(netejarTextSepa('Quota «Llicència»', 70), 'Quota Llicencia');
        assert.equal(netejarTextSepa('100% & més', 70), '100 mes');
    });

    it('manté els caràcters admesos', () => {
        assert.equal(netejarTextSepa("A/B-C (D) 1,2:3?4'5+6", 70), "A/B-C (D) 1,2:3?4'5+6");
    });

    it('col·lapsa els espais i retalla', () => {
        assert.equal(netejarTextSepa('Quota    de    desembre', 70), 'Quota de desembre');
        assert.equal(netejarTextSepa('  espais  ', 70), 'espais');
    });

    it('limita la longitud màxima', () => {
        assert.equal(netejarTextSepa('abcdefghij', 4), 'abcd');
    });

    it('retalla sense deixar espais al final', () => {
        assert.equal(netejarTextSepa('abc def', 4), 'abc');
    });

    it('retorna una cadena buida si no hi ha text', () => {
        assert.equal(netejarTextSepa('', 70), '');
    });
});
