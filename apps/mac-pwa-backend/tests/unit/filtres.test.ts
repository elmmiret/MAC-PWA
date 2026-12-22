// Proves unitàries dels filtres de les llistes paginades (no toquen la base de
// dades: són funcions pures de parseig i de construcció del filtre de Prisma).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { parseUsuariFilters, buildUsuariWhere } from '../../src/services/usuariFilters.service.js';
import { parsePagamentFilters, buildPagamentWhere } from '../../src/services/pagamentFilters.service.js';
import { parseRemesaFilters, buildRemesaWhere } from '../../src/services/remesaFilters.service.js';

describe('Filtres dels usuaris', () => {
    it('accepta el correu, el mètode de pagament i el rang de naixement', () => {
        const filters = parseUsuariFilters({
            email: 'pere@example.com',
            metodePagamentDefecte: 'BIZUM',
            dataNaixementInici: '2000-01-01',
            dataNaixementFi: '2010-12-31',
        });

        assert.equal(filters.email, 'pere@example.com');
        assert.equal(filters.metodePagamentDefecte, 'BIZUM');
        assert.equal(filters.dataNaixementInici, '2000-01-01');
        assert.equal(filters.dataNaixementFi, '2010-12-31');

        const where = buildUsuariWhere(filters);
        const condicions = Array.isArray(where.AND) ? where.AND : [];
        assert.equal(condicions.length, 3);

        // El correu es cerca de manera parcial i insensible a la caixa.
        assert.deepEqual(condicions[0], {
            emailPrincipal: { contains: 'pere@example.com', mode: 'insensitive' },
        });
        assert.deepEqual(condicions[1], { metodePagamentDefecte: 'BIZUM' });

        // El rang de dates es resol en la zona horària de l'aplicació.
        const rang = (condicions[2] as { dataNaixement: { gte?: Date; lte?: Date } }).dataNaixement;
        assert.ok(rang.gte instanceof Date);
        assert.ok(rang.lte instanceof Date);
        assert.ok(rang.gte.getTime() < rang.lte!.getTime());
    });

    it('rebutja un correu massa llarg i un mètode de pagament invàlid', () => {
        assert.throws(() => parseUsuariFilters({ email: 'x'.repeat(101) }), /correu és massa llarg/);
        assert.throws(() => parseUsuariFilters({ metodePagamentDefecte: 'XAU' }), /Mètode de pagament per defecte invàlid/);
    });

    it('rebutja un rang de naixement invertit o futur', () => {
        assert.throws(
            () => parseUsuariFilters({ dataNaixementInici: '2010-01-01', dataNaixementFi: '2000-01-01' }),
            /no pot ser posterior al fi/,
        );
        assert.throws(
            () => parseUsuariFilters({ dataNaixementFi: '2099-01-01' }),
            /no pot ser posterior a la data actual/,
        );
    });
});

describe('Filtres dels pagaments', () => {
    it('accepta el rang de venciment', () => {
        const filters = parsePagamentFilters({
            dataLimitInici: '2026-11-01',
            dataLimitFi: '2026-12-20',
        });

        assert.equal(filters.dataLimitInici, '2026-11-01');
        assert.equal(filters.dataLimitFi, '2026-12-20');

        const where = buildPagamentWhere(filters);
        const condicions = Array.isArray(where.AND) ? where.AND : [];
        assert.equal(condicions.length, 1);
        assert.ok('dataLimit' in (condicions[0] ?? {}));
    });

    it('rebutja un rang de venciment invertit o futur', () => {
        assert.throws(
            () => parsePagamentFilters({ dataLimitInici: '2026-12-20', dataLimitFi: '2026-01-01' }),
            /no pot ser posterior al fi/,
        );
        assert.throws(
            () => parsePagamentFilters({ dataLimitFi: '2099-01-01' }),
            /no pot ser posterior a la data actual/,
        );
    });
});

describe('Filtres de les remeses', () => {
    it('accepta els rangs de creació i d\'enviament', () => {
        const filters = parseRemesaFilters({
            createdAtInici: '2026-01-01',
            createdAtFi: '2026-06-30',
            enviatElInici: '2026-02-01',
            enviatElFi: '2026-03-01',
        });

        assert.equal(filters.createdAtInici, '2026-01-01');
        assert.equal(filters.createdAtFi, '2026-06-30');
        assert.equal(filters.enviatElInici, '2026-02-01');
        assert.equal(filters.enviatElFi, '2026-03-01');

        const where = buildRemesaWhere(filters);
        const condicions = Array.isArray(where.AND) ? where.AND : [];
        assert.equal(condicions.length, 2);
        assert.ok('createdAt' in (condicions[0] ?? {}));
        assert.ok('enviatEl' in (condicions[1] ?? {}));
    });

    it('rebutja un rang de creació invertit o un enviament futur', () => {
        assert.throws(
            () => parseRemesaFilters({ createdAtInici: '2026-06-30', createdAtFi: '2026-01-01' }),
            /no pot ser posterior al fi/,
        );
        assert.throws(
            () => parseRemesaFilters({ enviatElFi: '2099-01-01' }),
            /no pot ser posterior a la data actual/,
        );
    });
});
