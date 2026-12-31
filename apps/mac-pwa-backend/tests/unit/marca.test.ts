// Proves del nucli de les marques (funcions pures: no cal base de dades).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
    direccioOrden,
    formatEsperat,
    formatMarca,
    parseMarca,
    unitatMarca,
} from '../../src/utils/ranking/marca.js';

describe('Nucli de les marques', () => {
    describe('Temps (curses)', () => {
        it('tradueix un temps amb minuts, segons i centèsimes a centisegundos', () => {
            assert.equal(parseMarca('CURSES_PISTA', `1'23"45`), 8345);
            assert.equal(parseMarca('CURSES_FORA_PISTA', `1'23"45`), 8345);
        });

        it('accepta el dos punts com a separador de minuts i el punt com a separador de centèsimes', () => {
            assert.equal(parseMarca('CURSES_PISTA', '1:23.45'), 8345);
            assert.equal(parseMarca('CURSES_PISTA', '1:23,45'), 8345);
        });

        it('accepta un temps sense minuts', () => {
            assert.equal(parseMarca('CURSES_PISTA', `23"45`), 2345);
            assert.equal(parseMarca('CURSES_PISTA', '23.45'), 2345);
            assert.equal(parseMarca('CURSES_PISTA', '23'), 2300);
            assert.equal(parseMarca('CURSES_PISTA', `1'23`), 8300);
        });

        it('rebutja uns segons o centèsimes fora de rang', () => {
            assert.throws(() => parseMarca('CURSES_PISTA', `1'60"00`), /segons/);
            assert.throws(() => parseMarca('CURSES_PISTA', `1'23"100`), /centèsimes/);
        });

        it('rebutja un format invàlid', () => {
            assert.throws(() => parseMarca('CURSES_PISTA', 'abc'), /format vàlid/);
            assert.throws(() => parseMarca('CURSES_PISTA', ''), /obligatòria/);
        });
    });

    describe('Distàncies (salts i llançaments)', () => {
        it('tradueix els metres amb centímetres a centímetres', () => {
            assert.equal(parseMarca('SALTS', '2,35'), 235);
            assert.equal(parseMarca('LLANÇAMENTS', '2.35'), 235);
            assert.equal(parseMarca('SALTS', '2,3'), 230);
            assert.equal(parseMarca('SALTS', '2'), 200);
        });

        it('accepta la unitat al final', () => {
            assert.equal(parseMarca('SALTS', '2,35 m'), 235);
            assert.equal(parseMarca('LLANÇAMENTS', '2,35 metres'), 235);
        });

        it('rebutja un format invàlid', () => {
            assert.throws(() => parseMarca('SALTS', 'abc'), /format vàlid/);
            assert.throws(() => parseMarca('SALTS', '2,345'), /format vàlid/);
        });
    });

    describe('Punts (combinades)', () => {
        it('tradueix els punts', () => {
            assert.equal(parseMarca('COMBINADES', '3500'), 3500);
            assert.equal(parseMarca('COMBINADES', '0'), 0);
            assert.equal(parseMarca('COMBINADES', '3500 p'), 3500);
        });

        it('rebutja un format invàlid', () => {
            assert.throws(() => parseMarca('COMBINADES', '35,5'), /format vàlid/);
            assert.throws(() => parseMarca('COMBINADES', '-5'), /format vàlid/);
        });
    });

    describe('Format de la marca', () => {
        it('escriu el temps amb minuts, segons i centèsimes', () => {
            assert.equal(formatMarca('CURSES_PISTA', 8345), `1'23"45`);
            assert.equal(formatMarca('CURSES_PISTA', 2345), `23"45`);
            assert.equal(formatMarca('CURSES_PISTA', 6000), `1'00"00`);
        });

        it('escriu la distància en metres amb centímetres', () => {
            assert.equal(formatMarca('SALTS', 235), '2,35');
            assert.equal(formatMarca('LLANÇAMENTS', 200), '2,00');
        });

        it('escriu els punts', () => {
            assert.equal(formatMarca('COMBINADES', 3500), '3500');
        });

        it('és el pas enrere del que el parseja', () => {
            for (const tipus of ['CURSES_PISTA', 'SALTS', 'COMBINADES'] as const) {
                const marca = parseMarca(tipus, formatEsperat(tipus));
                assert.equal(formatMarca(tipus, marca), formatEsperat(tipus));
            }
        });
    });

    describe('Direcció de l\'ordenació', () => {
        it('a les curses el millor temps és el més petit', () => {
            assert.equal(direccioOrden('CURSES_PISTA'), 'asc');
            assert.equal(direccioOrden('CURSES_FORA_PISTA'), 'asc');
        });

        it('a la resta el millor resultat és el més gran', () => {
            assert.equal(direccioOrden('SALTS'), 'desc');
            assert.equal(direccioOrden('LLANÇAMENTS'), 'desc');
            assert.equal(direccioOrden('COMBINADES'), 'desc');
        });
    });

    it('informa de la unitat i del format esperat', () => {
        assert.equal(unitatMarca('CURSES_PISTA'), '');
        assert.equal(unitatMarca('SALTS'), 'm');
        assert.equal(unitatMarca('COMBINADES'), 'p');
        assert.equal(formatEsperat('CURSES_PISTA'), `1'23"45`);
        assert.equal(formatEsperat('SALTS'), '2,35');
        assert.equal(formatEsperat('COMBINADES'), '3500');
    });
});
