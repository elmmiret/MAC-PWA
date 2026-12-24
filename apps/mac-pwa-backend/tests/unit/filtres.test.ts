// Proves unitàries dels filtres de les llistes paginades (no toquen la base de
// dades: són funcions pures de parseig i de construcció del filtre de Prisma).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { parseUsuariFilters, buildUsuariWhere } from '../../src/services/usuariFilters.service.js';
import { parsePagamentFilters, buildPagamentWhere } from '../../src/services/pagamentFilters.service.js';
import { parseRemesaFilters, buildRemesaWhere } from '../../src/services/remesaFilters.service.js';
import { parseQuotaConfigFilters, buildQuotaConfigWhere } from '../../src/services/quotaConfigFilters.service.js';
import { parseRankingFilters, buildRankingWhere } from '../../src/services/rankingFilters.service.js';
import { parseAtletaRankingFilters, buildAtletaRankingWhere } from '../../src/services/atletaRankingFilters.service.js';
import { parseProvaFilters, buildProvaWhere } from '../../src/services/provaFilters.service.js';

// Condicions de Prisma que ha generat un filtre.
function condicionsDe(where: { AND?: unknown }): unknown[] {
    return Array.isArray(where.AND) ? (where.AND as unknown[]) : [];
}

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

    it('accepta la categoria, la cerca i el número de soci', () => {
        const CATEGORIA_ID = '3f2b1c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d';

        const filters = parseUsuariFilters({
            categoriaId: CATEGORIA_ID,
            cerca: 'Pere Puig',
            numeroSoci: '12',
        });

        assert.equal(filters.categoriaId, CATEGORIA_ID);
        assert.equal(filters.cerca, 'Pere Puig');
        assert.equal(filters.numeroSoci, '12');

        const where = buildUsuariWhere(filters);
        const condicions = condicionsDe(where);
        assert.equal(condicions.length, 3);
    });

    it('exigeix que totes les paraules de la cerca apareguin', () => {
        const where = buildUsuariWhere(parseUsuariFilters({ cerca: 'Pere Puig' }));
        const condicions = condicionsDe(where);

        assert.equal(condicions.length, 1);
        const paraules = (condicions[0] as { AND: unknown[] }).AND;
        assert.equal(paraules.length, 2);
    });

    it('el número de soci ha de coincidir sencer, no com a prefix', () => {
        const where = buildUsuariWhere(parseUsuariFilters({ numeroSoci: '12' }));
        const condicions = condicionsDe(where);

        assert.deepEqual(condicions[0], {
            numeroSoci: { equals: '12', mode: 'insensitive' },
        });
    });

    it('la cerca del número de soci és parcial (conté el text)', () => {
        const filters = parseUsuariFilters({ numeroSociCerca: '1' });
        assert.equal(filters.numeroSociCerca, '1');

        const where = buildUsuariWhere(filters);
        const condicions = condicionsDe(where);

        assert.deepEqual(condicions[0], {
            numeroSoci: { contains: '1', mode: 'insensitive' },
        });
    });

    it('rebutja una cerca de número de soci massa llarga', () => {
        assert.throws(
            () => parseUsuariFilters({ numeroSociCerca: 'x'.repeat(101) }),
            /La cerca del número de soci és massa llarga/,
        );
    });

    it('accepta els filtres d’entrenador i de sense categoria', () => {
        const filters = parseUsuariFilters({ entrenador: 'true', senseCategoria: 'false' });

        assert.equal(filters.entrenador, true);
        assert.equal(filters.senseCategoria, false);

        const where = buildUsuariWhere(filters);
        const condicions = condicionsDe(where);
        // El filtre «false» no s'aplica: és l'absència de filtre.
        assert.equal(condicions.length, 1);
        assert.deepEqual(condicions[0], { entrenador: true });
    });

    it('rebutja uns filtrets invàlids', () => {
        assert.throws(
            () => parseUsuariFilters({ categoriaId: 'no-es-un-uuid' }),
            /L'identificador de categoria no és vàlid\./,
        );
        assert.throws(
            () => parseUsuariFilters({ entrenador: 'sí' }),
            /El filtre entrenador només admet els valors 'true' o 'false'\./,
        );
        assert.throws(
            () => parseUsuariFilters({ cerca: 'x'.repeat(101) }),
            /La cerca és massa llarga/,
        );
        assert.throws(
            () => parseUsuariFilters({ numeroSoci: 'x'.repeat(101) }),
            /El número de soci és massa llarg/,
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

    it('accepta l’estat, el tipus de quota, el mètode i el període', () => {
        const filters = parsePagamentFilters({
            estat: 'PENDENT',
            tipus: 'LLICENCIA',
            metodePagament: 'SEPA',
            periodeFacturacio: '2026-12',
        });

        assert.equal(filters.estat, 'PENDENT');
        assert.equal(filters.tipus, 'LLICENCIA');
        assert.equal(filters.metodePagament, 'SEPA');
        assert.equal(filters.periodeFacturacio, '2026-12');

        const where = buildPagamentWhere(filters);
        const condicions = condicionsDe(where);
        assert.equal(condicions.length, 4);
    });

    it('accepta els filtres de preu, de vencuts i d’usuari', () => {
        const filters = parsePagamentFilters({
            preuMinim: '10',
            preuMaxim: '50',
            vencuts: 'true',
            usuariId: '3f2b1c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d',
        });

        assert.equal(filters.preuMinim, 10);
        assert.equal(filters.preuMaxim, 50);
        assert.equal(filters.vencuts, true);

        const where = buildPagamentWhere(filters);
        const condicions = condicionsDe(where);
        assert.equal(condicions.length, 4);

        // Els vençuts són els rebuts amb el venciment anterior a l'inici d'avui.
        const vencuts = condicions.find((condicio) => 'dataLimit' in (condicio as object));
        assert.ok(vencuts);
    });

    it('rebutja uns filtrets invàlids', () => {
        assert.throws(
            () => parsePagamentFilters({ estat: 'PAGATISSIMA' }),
            /Estat de pagament invàlid: PAGATISSIMA\./,
        );
        assert.throws(
            () => parsePagamentFilters({ tipus: 'CRIPTO' }),
            /Tipus de quota invàlid: CRIPTO\./,
        );
        assert.throws(
            () => parsePagamentFilters({ periodeFacturacio: '2026/2027' }),
            /El període de facturació ha de tenir el format AAAA-MM/,
        );
        assert.throws(
            () => parsePagamentFilters({ preuMinim: '50', preuMaxim: '10' }),
            /El preu mínim no pot ser superior al preu màxim\./,
        );
        assert.throws(
            () => parsePagamentFilters({ preuMinim: '-1' }),
            /El valor de preu mínim ha de ser un nombre igual o superior a zero\./,
        );
        assert.throws(
            () => parsePagamentFilters({ usuariId: 'no-es-un-uuid' }),
            /L'identificador de usuari no és vàlid\./,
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

    it('accepta l’estat i la cerca', () => {
        const filters = parseRemesaFilters({ estat: 'ENVIADA', cerca: 'Desembre' });

        assert.equal(filters.estat, 'ENVIADA');
        assert.equal(filters.cerca, 'Desembre');
    });

    it('rebutja un estat invàlid i una cerca massa llarga', () => {
        assert.throws(
            () => parseRemesaFilters({ estat: 'ENVIADA_X' }),
            /Estat de remesa invàlid: ENVIADA_X\./,
        );
        assert.throws(
            () => parseRemesaFilters({ cerca: 'x'.repeat(101) }),
            /La cerca és massa llarga/,
        );
    });
});

describe('Filtres de les quotes configurades', () => {
    it('accepta l’estat, el nom, el tipus, la temporada i el preu mínim', () => {
        const filters = parseQuotaConfigFilters({
            activa: 'actives',
            nom: 'Llicència',
            tipus: 'LLICENCIA',
            temporada: '2025-2026',
            preuMinim: '10',
        });

        assert.equal(filters.activa, 'actives');
        assert.equal(filters.nom, 'Llicència');
        assert.equal(filters.tipus, 'LLICENCIA');
        assert.equal(filters.temporada, '2025-2026');
        assert.equal(filters.preuMinim, 10);

        const where = buildQuotaConfigWhere(filters);
        const condicions = condicionsDe(where);
        assert.equal(condicions.length, 5);
    });

    it('rebutja uns filtrets invàlids', () => {
        assert.throws(
            () => parseQuotaConfigFilters({ activa: 'actiu' }),
            /El filtre d'estat només admet els valors 'actives', 'inactives' o 'all'\./,
        );
        assert.throws(
            () => parseQuotaConfigFilters({ tipus: 'CRIPTO' }),
            /Tipus de quota invàlid: CRIPTO\./,
        );
        assert.throws(
            () => parseQuotaConfigFilters({ temporada: '2025-2027' }),
            /La temporada 2025-2027 ha de tenir exactament un any de diferència\./,
        );
        assert.throws(
            () => parseQuotaConfigFilters({ preuMinim: '-5' }),
            /El valor de preu mínim ha de ser un nombre igual o superior a zero\./,
        );
    });
});

describe('Filtres dels rankings', () => {
    it('accepta el nom, la categoria, el sexe i el tipus', () => {
        const filters = parseRankingFilters({
            nom: '100 m',
            categoriaId: '3f1b2c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d',
            sexe: 'M',
            tipus: 'CURSES_PISTA',
        });

        assert.equal(filters.nom, '100 m');
        assert.equal(filters.categoriaId, '3f1b2c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d');
        assert.equal(filters.sexe, 'M');
        assert.equal(filters.tipus, 'CURSES_PISTA');

        const condicions = condicionsDe(buildRankingWhere(filters));
        assert.equal(condicions.length, 4);
        assert.deepEqual(condicions[0], { nom: { contains: '100 m', mode: 'insensitive' } });
        assert.deepEqual(condicions[1], { categoriaId: '3f1b2c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d' });
        assert.deepEqual(condicions[2], { sexe: 'M' });
        assert.deepEqual(condicions[3], { tipus: 'CURSES_PISTA' });
    });

    it('rebutja un sexe, un tipus o una categoria invàlids', () => {
        assert.throws(() => parseRankingFilters({ sexe: 'X' }), /Sexe invàlid/);
        assert.throws(() => parseRankingFilters({ tipus: 'FUTBOL' }), /Tipus de prova invàlid/);
        assert.throws(() => parseRankingFilters({ categoriaId: 'no-uuid' }), /categoria/);
        assert.throws(() => parseRankingFilters({ nom: 'x'.repeat(101) }), /massa llarg/);
    });

    it('sense filtres no hi ha cap condició', () => {
        assert.deepEqual(buildRankingWhere({}), {});
    });
});

describe('Filtres dels atletes', () => {
    it('accepta el ranking, la cerca, la localitat i el rang de dates', () => {
        const filters = parseAtletaRankingFilters({
            rankingId: '3f1b2c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d',
            cerca: 'Pere Puig',
            localitat: 'Girona',
            dataMarcaInici: '2025-01-01',
            dataMarcaFi: '2025-12-31',
        });

        assert.equal(filters.rankingId, '3f1b2c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d');
        assert.equal(filters.cerca, 'Pere Puig');
        assert.equal(filters.localitat, 'Girona');
        assert.equal(filters.dataMarcaInici, '2025-01-01');
        assert.equal(filters.dataMarcaFi, '2025-12-31');

        const condicions = condicionsDe(buildAtletaRankingWhere(filters));
        assert.equal(condicions.length, 4);
        // La cerca exigeix que totes les paraules apareguin.
        const cerca = condicions[1] as { AND: unknown[] };
        assert.equal(cerca.AND.length, 2);
        assert.deepEqual(condicions[2], { localitatMarca: { contains: 'Girona', mode: 'insensitive' } });
    });

    it('rebutja un rang de dates invertit o futur', () => {
        assert.throws(
            () => parseAtletaRankingFilters({ dataMarcaInici: '2025-12-31', dataMarcaFi: '2025-01-01' }),
            /no pot ser posterior al fi/,
        );
        assert.throws(
            () => parseAtletaRankingFilters({ dataMarcaFi: '2099-01-01' }),
            /no pot ser posterior a la data actual/,
        );
        assert.throws(() => parseAtletaRankingFilters({ dataMarcaInici: '01/01/2025' }), /format/);
    });

    it('rebutja un ranking invàlid i una cerca massa llarga', () => {
        assert.throws(() => parseAtletaRankingFilters({ rankingId: 'no-uuid' }), /ranking/);
        assert.throws(() => parseAtletaRankingFilters({ cerca: 'x'.repeat(101) }), /massa llarga/);
    });
});

describe('Filtres de les proves', () => {
    it('accepta el nom i el tipus', () => {
        const filters = parseProvaFilters({ nom: 'Salt', tipus: 'SALTS' });

        assert.equal(filters.nom, 'Salt');
        assert.equal(filters.tipus, 'SALTS');

        const condicions = condicionsDe(buildProvaWhere(filters));
        assert.equal(condicions.length, 2);
        assert.deepEqual(condicions[0], { nom: { contains: 'Salt', mode: 'insensitive' } });
        assert.deepEqual(condicions[1], { tipus: 'SALTS' });
    });

    it('rebutja un tipus invàlid', () => {
        assert.throws(() => parseProvaFilters({ tipus: 'FUTBOL' }), /Tipus de prova invàlid/);
    });
});
