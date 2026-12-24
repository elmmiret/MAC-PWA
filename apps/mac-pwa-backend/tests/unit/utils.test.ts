// Proves unitàries de les utilitats del backend (no toquen la base de dades:
// són funcions pures).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
    MAX_SEARCH_LENGTH,
    assertBoolean,
    assertDateOnly,
    assertNonNegativeNumber,
    assertSeason,
    assertUuid,
    escapeLike,
} from '../../src/utils/filters.js';
import {
    DEFAULT_PAGE_SIZE,
    MAX_PAGE_SIZE,
    buildPaginatedResult,
    decodeTimestampCursor,
    encodeTimestampCursor,
    parseCursorQuery,
    parseLimitQuery,
} from '../../src/utils/pagination.js';
import { MAJORITAT_EDAT, calculateAge, isMinor } from '../../src/utils/age.js';
import { normalitzarText } from '../../src/utils/text.js';
import {
    formatDateInAppTimeZone,
    getDayRange,
    isValidDateOnly,
    todayInAppTimeZone,
} from '../../src/utils/zoned-date.js';

describe('Validació de filtres', () => {
    it('accepta un UUID vàlid i rebutja un de mal format', () => {
        const uuid = '3f2b1c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d';

        assert.equal(assertUuid(uuid, 'categoria'), uuid);
        assert.throws(() => assertUuid('no-es-un-uuid', 'categoria'), /L'identificador de categoria no és vàlid\./);
    });

    it('accepta només «true» i «false» com a filtre booleà', () => {
        assert.equal(assertBoolean('true', 'entrenador'), true);
        assert.equal(assertBoolean('false', 'entrenador'), false);
        assert.throws(
            () => assertBoolean('sí', 'entrenador'),
            /El filtre entrenador només admet els valors 'true' o 'false'\./,
        );
    });

    it('accepta només dates reals en format AAAA-MM-DD', () => {
        assert.equal(assertDateOnly('2026-02-28', 'L\'inici'), '2026-02-28');
        // El 30 de febrer no existeix.
        assert.throws(
            () => assertDateOnly('2026-02-30', 'L\'inici'),
            /L'inici no és una data vàlida \(format AAAA-MM-DD\)\./,
        );
    });

    it('accepta només nombres iguals o superiors a zero', () => {
        assert.equal(assertNonNegativeNumber('0', 'preu'), 0);
        assert.equal(assertNonNegativeNumber('12.5', 'preu'), 12.5);
        assert.throws(
            () => assertNonNegativeNumber('-1', 'preu'),
            /El valor de preu ha de ser un nombre igual o superior a zero\./,
        );
        assert.throws(
            () => assertNonNegativeNumber('abc', 'preu'),
            /El valor de preu ha de ser un nombre igual o superior a zero\./,
        );
    });

    it('exigeix que la temporada tingui exactament un any de diferència', () => {
        assert.equal(assertSeason('2025-2026'), '2025-2026');
        assert.throws(() => assertSeason('2025-2027'), /ha de tenir exactament un any de diferència\./);
        assert.throws(() => assertSeason('2025'), /Format esperat: AAAA-AAAA\./);
    });

    it('escapa els comodins de SQL perquè es tractin com a text literal', () => {
        assert.equal(escapeLike('100%'), '100\\%');
        assert.equal(escapeLike('a_b'), 'a\\_b');
        assert.equal(escapeLike('a\\b'), 'a\\\\b');
        // El text sense comodins no canvia.
        assert.equal(escapeLike('Pere'), 'Pere');
        assert.equal(MAX_SEARCH_LENGTH, 100);
    });
});

describe('Paginació', () => {
    it('usa la mida de pàgina per defecte i accepta els seus valors', () => {
        assert.equal(DEFAULT_PAGE_SIZE, 10);
        assert.equal(MAX_PAGE_SIZE, 100);

        assert.equal(parseLimitQuery(undefined), DEFAULT_PAGE_SIZE);
        assert.equal(parseLimitQuery(''), DEFAULT_PAGE_SIZE);
        assert.equal(parseLimitQuery('25'), 25);
        assert.equal(parseLimitQuery('1'), 1);
        assert.equal(parseLimitQuery('100'), 100);
    });

    it('rebutja una mida de pàgina fora de rang', () => {
        assert.throws(() => parseLimitQuery('0'), /El paràmetre limit ha de ser un enter entre 1 i 100\./);
        assert.throws(() => parseLimitQuery('101'), /El paràmetre limit ha de ser un enter entre 1 i 100\./);
        assert.throws(() => parseLimitQuery('abc'), /El paràmetre limit ha de ser un enter entre 1 i 100\./);
    });

    it('llegeix el cursor i el valida amb el patró', () => {
        assert.equal(parseCursorQuery(undefined), undefined);
        assert.equal(parseCursorQuery('  '), undefined);
        assert.equal(parseCursorQuery('abc'), 'abc');
        assert.throws(
            () => parseCursorQuery('amb espais', /^\S{1,64}$/),
            /El paràmetre cursor no és vàlid\./,
        );
    });

    it('codifica i descodifica el cursor de marca de temps', () => {
        const fila = { createdAt: new Date('2026-12-16T10:30:00.000Z'), id: 'pag-1' };

        const cursor = encodeTimestampCursor(fila);
        const decodificat = decodeTimestampCursor(cursor);

        assert.ok(decodificat);
        assert.equal(decodificat?.createdAt.toISOString(), fila.createdAt.toISOString());
        assert.equal(decodificat?.id, 'pag-1');
    });

    it('descodifica un cursor corrupte sense llançar', () => {
        assert.equal(decodeTimestampCursor('no-es-un-cursor'), null);
        assert.equal(decodeTimestampCursor('aGVsbG8='), null); // «hello», sense separador
    });

    it('construeix el resultat paginat a partir de la fila extra', () => {
        const files = [
            { id: '1' },
            { id: '2' },
            { id: '3' },
        ];

        const resultat = buildPaginatedResult(files, 2, (fila) => fila.id, 10);

        // La fila extra serveix per saber que hi ha més pàgines.
        assert.equal(resultat.data.length, 2);
        assert.equal(resultat.nextCursor, '2');
        assert.equal(resultat.total, 10);
    });

    it('indica que no hi ha més pàgines quan la fila extra no hi és', () => {
        const resultat = buildPaginatedResult([{ id: '1' }], 2, (fila) => fila.id, 1);

        assert.equal(resultat.data.length, 1);
        assert.equal(resultat.nextCursor, null);
        assert.equal(resultat.total, 1);
    });
});

describe('Edat i minoria d’edat', () => {
    it('calcula l’edat en anys complets', () => {
        assert.equal(calculateAge('2000-01-01', '2026-12-31'), 26);
        // Encara no ha fet anys: la data de naixement és posterior.
        assert.equal(calculateAge('2000-12-31', '2026-12-30'), 25);
        // El dia exacte del compleix any ja compta.
        assert.equal(calculateAge('2000-12-30', '2026-12-30'), 26);
    });

    it('detecta els menors d’edat', () => {
        assert.equal(MAJORITAT_EDAT, 18);

        const avui = todayInAppTimeZone();
        const anyActual = Number(avui.slice(0, 4));

        assert.equal(isMinor(`${anyActual - 10}-01-01`), true);
        assert.equal(isMinor(`${anyActual - 20}-01-01`), false);
    });
});

describe('Normalització de text', () => {
    it('treu els accents i la diferència de majúscules', () => {
        assert.equal(normalitzarText('Llicència'), 'llicencia');
        assert.equal(normalitzarText('Llicencia'), 'llicencia');
        assert.equal(normalitzarText('LLICÈNCIA'), 'llicencia');
    });

    it('tracta l’ela geminada i el punt mig', () => {
        assert.equal(normalitzarText('L·l'), 'll');
        assert.equal(normalitzarText('Quota · Llicència'), 'quota llicencia');
    });

    it('retalla els espais sobrants', () => {
        assert.equal(normalitzarText('  Pere  Puig  '), 'pere puig');
    });
});

describe('Dates en la zona horària de l’aplicació', () => {
    it('accepta només dates reals en format AAAA-MM-DD', () => {
        assert.equal(isValidDateOnly('2026-12-23'), true);
        assert.equal(isValidDateOnly('2026-02-30'), false);
        assert.equal(isValidDateOnly('2026-13-01'), false);
        assert.equal(isValidDateOnly('23-12-2026'), false);
        assert.equal(isValidDateOnly(''), false);
    });

    it('resol el dia sencer en la zona horària de l’aplicació', () => {
        const avui = todayInAppTimeZone();
        const { start, end } = getDayRange(avui);

        // El dia dura 24 hores (amb el canvi d'hora, 23 h o 25 h).
        const duradaMs = end.getTime() - start.getTime();
        assert.ok(duradaMs >= 23 * 60 * 60 * 1000, `durada inesperada: ${duradaMs}`);
        assert.ok(duradaMs <= 25 * 60 * 60 * 1000, `durada inesperada: ${duradaMs}`);
        assert.ok(start.getTime() < end.getTime());

        // El dia acaba a les 23:59:59.999 de la zona horària de l'aplicació.
        assert.equal(end.getUTCMilliseconds(), 999);

        // Dos dies consecutius no es solapen: el darrer instant d'un dia és
        // anterior al primer instant del dia següent.
        const [any, mes, dia] = avui.split('-').map(Number);
        const seguent = new Date(Date.UTC(any ?? 2026, (mes ?? 1) - 1, (dia ?? 1) + 1))
            .toISOString()
            .slice(0, 10);
        const seguentRang = getDayRange(seguent);

        assert.ok(end.getTime() < seguentRang.start.getTime());
    });

    it('el final del dia no inclou el primer segon del dia següent', () => {
        // El límit final del dia 23 de desembre és a les 23:59:59.999 de
        // Madrid, és a dir, a les 22:59:59.999 UTC (Madrid és UTC+1 a l'hivern).
        const { end } = getDayRange('2026-12-23');

        assert.equal(end.toISOString(), '2026-12-23T22:59:59.999Z');
    });

    it('mostra la data en format DD/MM/AAAA', () => {
        assert.equal(
            formatDateInAppTimeZone(new Date('2026-12-16T12:00:00.000Z')),
            '16/12/2026',
        );
    });
});
