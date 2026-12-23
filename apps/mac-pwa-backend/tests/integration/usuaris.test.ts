// Proves d'integració dels usuaris (necessiten una base de dades de proves).
//
// Per executar-les cal una base de dades buida amb l'esquema actual:
//
//   createdb mac_pwa_test
//   TEST_DATABASE_URL='postgresql://admin_mac:Password123!@localhost:5433/mac_pwa_test?schema=public' \
//     npm run test:integration
//
// Sense TEST_DATABASE_URL les proves se salten (no toquen la base de dades de
// desenvolupament).
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';

import {
    DATA_NAIXEMENT_ADULT,
    DATA_NAIXEMENT_MENOR,
    DNI_VALID,
    IBAN_INVALID,
    IBAN_VALID,
    MOTIU_SALT,
    creaCategoria,
    creaUsuari,
    hiHaBaseDeDadesDeProves,
    neteja,
} from '../helpers/fixtures.js';

const { prisma } = await import('../../src/config/prisma.js');
const { AdminClaimsService } = await import('../../src/services/adminClaims.service.js');
const { UsuariService } = await import('../../src/services/usuari.service.js');

// Es simula la llista d'administradors per no dependre de Firebase.
AdminClaimsService.prototype.getAdminUids = async () => new Set<string>();

const service = new UsuariService();

// Categoria oficial amb l'any de naixement que fa servir el registre automàtic
// (la categoria es calcula a partir de l'any de naixement).
const CATEGORIA_AUTO = 'cat-usr-auto';
// Categoria no oficial: no hi interfereix amb l'assignació per edat.
const CATEGORIA = 'cat-usr';

const USUARIS = ['usr-reg-1', 'usr-reg-2', 'usr-reg-3', 'usr-lista-1', 'usr-lista-2', 'usr-lista-3'];

async function netejaUsuaris() {
    await neteja(prisma, {
        usuaris: USUARIS,
        categories: [CATEGORIA_AUTO, CATEGORIA],
        // Els usuaris que crea el propi servei de registre (amb un id autogenerat)
        // es netejen pel prefix del número de soci.
        numeroSociPrefix: '1',
    });
}

async function preparaUsuaris() {
    await netejaUsuaris();

    await creaCategoria(prisma, {
        id: CATEGORIA_AUTO,
        tipus: 'SUB_20',
        // Any de naixement que només correspon a aquesta categoria.
        anyNaixement: [1994],
    });

    await creaCategoria(prisma, { id: CATEGORIA, tipus: 'G_A_S' });
}

describe('Registre d’usuaris', { skip: hiHaBaseDeDadesDeProves ? false : MOTIU_SALT }, () => {
    beforeEach(preparaUsuaris);
    after(netejaUsuaris);

    it('registra un adult i li assigna la categoria oficial per any de naixement', async () => {
        const usuari = await service.registrarUsuari({
            numeroSoci: '1001',
            emailPrincipal: 'nou@exemple.com',
            nom: 'Marta',
            cognom1: 'Puig',
            cognom2: 'Roca',
            dataNaixement: '1994-03-15',
            iban: IBAN_VALID,
            dniTitularCompte: DNI_VALID,
        });

        assert.equal(usuari.numeroSoci, '1001');
        assert.equal(usuari.emailPrincipal, 'nou@exemple.com');
        assert.equal(usuari.nom, 'Marta');
        // Encara no ha iniciat sessió amb Google.
        assert.equal(usuari.firebaseUid, null);
        // La categoria oficial li toca per any de naixement.
        assert.equal(usuari.categoriaId, CATEGORIA_AUTO);
        // El tipus de la categoria és el que es mostra a l'administrador.
        assert.equal(usuari.categoriaTipus, 'SUB_20');
        // Encara no té familiar.
        assert.equal(usuari.usuariFamiliarId, null);
        assert.equal(usuari.usuariFamiliarNom, null);
        // L'usuari encara no té rebuts.
        assert.deepEqual(usuari.pagamentIds, []);
        assert.equal(usuari.pagamentsPendents, 0);
    });

    it('normalitza l’IBAN i emplena les dades bancàries per defecte', async () => {
        const usuari = await service.registrarUsuari({
            numeroSoci: '1002',
            emailPrincipal: 'iban@exemple.com',
            nom: 'Pere',
            cognom1: 'Puig',
            cognom2: 'Roca',
            dataNaixement: DATA_NAIXEMENT_ADULT,
            // L'IBAN pot arribar amb espais i minúscules.
            iban: 'es91 2100 0418 4502 0005 1332',
            dniTitularCompte: DNI_VALID,
        });

        assert.equal(usuari.iban, IBAN_VALID);
        // El titular del compte és l'usuari.
        assert.equal(usuari.nomTitularCompte, 'Pere Puig Roca');
        assert.equal(usuari.dniTitularCompte, DNI_VALID);
        // El mètode de pagament per defecte és SEPA i el mandat el genera la BD.
        assert.equal(usuari.metodePagamentDefecte, 'SEPA');
        assert.ok(usuari.idMandat);
        // El full d'inscripció se signa el dia del registre.
        assert.ok(usuari.dataSignaturaMandat);
    });

    it('rebutja el registre sense els camps obligatoris', async () => {
        const base = {
            numeroSoci: '1003',
            emailPrincipal: 'obligatoris@exemple.com',
            nom: 'Àlex',
            cognom1: 'Puig',
            cognom2: 'Roca',
            dataNaixement: DATA_NAIXEMENT_ADULT,
            iban: IBAN_VALID,
            dniTitularCompte: DNI_VALID,
        };

        await assert.rejects(
            () => service.registrarUsuari({ ...base, numeroSoci: '  ' }),
            /El número de soci és obligatori\./,
        );
        await assert.rejects(
            () => service.registrarUsuari({ ...base, emailPrincipal: '  ' }),
            /El correu electrònic és obligatori\./,
        );
        await assert.rejects(
            () => service.registrarUsuari({ ...base, iban: '  ' }),
            /L'IBAN és obligatori\./,
        );
        await assert.rejects(
            () => service.registrarUsuari({ ...base, cognom2: '  ' }),
            /El nom, el primer cognom i el segon cognom són obligatoris\./,
        );
        await assert.rejects(
            () => service.registrarUsuari({ ...base, dataNaixement: '1990-13-40' }),
            /La data de naixement és obligatòria/,
        );
    });

    it('rebutja un número de soci o un correu ja existents', async () => {
        await service.registrarUsuari({
            numeroSoci: '1004',
            emailPrincipal: 'repetit@exemple.com',
            nom: 'Laia',
            cognom1: 'Puig',
            cognom2: 'Roca',
            dataNaixement: DATA_NAIXEMENT_ADULT,
            iban: IBAN_VALID,
            dniTitularCompte: DNI_VALID,
        });

        await assert.rejects(
            () => service.registrarUsuari({
                numeroSoci: '1004',
                emailPrincipal: 'altre@exemple.com',
                nom: 'Laia',
                cognom1: 'Puig',
                cognom2: 'Roca',
                dataNaixement: DATA_NAIXEMENT_ADULT,
                iban: IBAN_VALID,
                dniTitularCompte: DNI_VALID,
            }),
            /Ja existeix un usuari amb el número de soci «1004»\./,
        );

        await assert.rejects(
            () => service.registrarUsuari({
                numeroSoci: '1005',
                emailPrincipal: 'repetit@exemple.com',
                nom: 'Laia',
                cognom1: 'Puig',
                cognom2: 'Roca',
                dataNaixement: DATA_NAIXEMENT_ADULT,
                iban: IBAN_VALID,
                dniTitularCompte: DNI_VALID,
            }),
            /Ja existeix un usuari amb aquest correu electrònic\./,
        );
    });

    it('exigeix les dades del tutor legal per a un menor d’edat', async () => {
        await assert.rejects(
            () => service.registrarUsuari({
                numeroSoci: '1006',
                emailPrincipal: 'menor@exemple.com',
                nom: 'Nil',
                cognom1: 'Puig',
                cognom2: 'Roca',
                dataNaixement: DATA_NAIXEMENT_MENOR,
                iban: IBAN_VALID,
                dniTitularCompte: DNI_VALID,
            }),
            /Un usuari menor d'edat necessita les dades del tutor legal\./,
        );

        // Amb les dades del tutor, el menor es crea i el compte és del tutor.
        const menor = await service.registrarUsuari({
            numeroSoci: '1007',
            emailPrincipal: 'menor@exemple.com',
            nom: 'Nil',
            cognom1: 'Puig',
            cognom2: 'Roca',
            dataNaixement: DATA_NAIXEMENT_MENOR,
            iban: IBAN_VALID,
            tutor: {
                nomTutor: 'Marta Puig',
                emailTutor: 'tutor@exemple.com',
                tipusDocumentTutor: 'DNI',
                numeroDocumentTutor: DNI_VALID,
            },
        });

        assert.equal(menor.nomTutor, 'Marta Puig');
        assert.equal(menor.emailTutor, 'tutor@exemple.com');
        assert.equal(menor.tipusDocumentTutor, 'DNI');
        // El titular del compte és el tutor legal.
        assert.equal(menor.nomTitularCompte, 'Marta Puig');
        assert.equal(menor.dniTitularCompte, DNI_VALID);
    });

    it('exigeix el DNI/NIE del titular del compte', async () => {
        await assert.rejects(
            () => service.registrarUsuari({
                numeroSoci: '1008',
                emailPrincipal: 'sense-dni@exemple.com',
                nom: 'Jordi',
                cognom1: 'Puig',
                cognom2: 'Roca',
                dataNaixement: DATA_NAIXEMENT_ADULT,
                iban: IBAN_VALID,
            }),
            /Cal indicar el DNI\/NIE del titular del compte/,
        );
    });
});

describe('Edició d’usuaris', { skip: hiHaBaseDeDadesDeProves ? false : MOTIU_SALT }, () => {
    const USUARI = 'usr-reg-1';

    before(preparaUsuaris);
    beforeEach(async () => {
        await preparaUsuaris();
        await creaUsuari(prisma, {
            id: USUARI,
            numeroSoci: '2001',
            emailPrincipal: 'edicio@exemple.com',
            nom: 'Edicio',
            cognom1: 'Puig',
            cognom2: 'Roca',
            dataNaixement: DATA_NAIXEMENT_ADULT,
            categoriaId: CATEGORIA,
        });
    });
    after(netejaUsuaris);

    it('actualitza els camps simples i desa l’IBAN normalitzat', async () => {
        const actualitzat = await service.actualitzarUsuari(USUARI, {
            emailSecundari: 'secundari@exemple.com',
            adreca: 'Carrer de la Creu 1',
            iban: 'es91 2100 0418 4502 0005 1332',
        });

        assert.equal(actualitzat.emailSecundari, 'secundari@exemple.com');
        assert.equal(actualitzat.adreca, 'Carrer de la Creu 1');
        assert.equal(actualitzat.iban, IBAN_VALID);
    });

    it('rebutja l’edició d’un usuari que no existeix', async () => {
        await assert.rejects(
            () => service.actualitzarUsuari('usr-inexistent', { adreca: 'x' }),
            /L'usuari no existeix a la base de dades\./,
        );
    });

    it('exigeix que el tipus i el número de document vagin junts', async () => {
        await assert.rejects(
            () => service.actualitzarUsuari(USUARI, { tipusDocument: 'DNI' }),
            /tipusDocument i numeroDocument han d'anar junts\./,
        );

        const actualitzat = await service.actualitzarUsuari(USUARI, {
            tipusDocument: 'NIE',
            numeroDocument: 'X1234567L',
        });
        assert.equal(actualitzat.tipusDocument, 'NIE');
        assert.equal(actualitzat.numeroDocument, 'X1234567L');
    });

    it('exigeix que les dades del tutor vagin totes o cap', async () => {
        await assert.rejects(
            () => service.actualitzarUsuari(USUARI, { nomTutor: 'Marta Puig' }),
            /nomTutor, emailTutor, tipusDocumentTutor i numeroDocumentTutor han d'anar junts\./,
        );

        const actualitzat = await service.actualitzarUsuari(USUARI, {
            nomTutor: 'Marta Puig',
            emailTutor: 'tutor@exemple.com',
            tipusDocumentTutor: 'DNI',
            numeroDocumentTutor: DNI_VALID,
        });
        assert.equal(actualitzat.nomTutor, 'Marta Puig');
        assert.equal(actualitzat.emailTutor, 'tutor@exemple.com');
    });

    it('no deixa buidar l’IBAN', async () => {
        await assert.rejects(
            () => service.actualitzarUsuari(USUARI, { iban: '' }),
            /L'IBAN no es pot deixar buit\./,
        );
    });

    it('exigeix tutor i IBAN per a un menor d’edat', async () => {
        await assert.rejects(
            () => service.actualitzarUsuari(USUARI, { dataNaixement: DATA_NAIXEMENT_MENOR }),
            /Un usuari menor d'edat necessita les dades del tutor legal\./,
        );

        // Amb el tutor complet, el menor ja és valid.
        const actualitzat = await service.actualitzarUsuari(USUARI, {
            dataNaixement: DATA_NAIXEMENT_MENOR,
            nomTutor: 'Marta Puig',
            emailTutor: 'tutor@exemple.com',
            tipusDocumentTutor: 'DNI',
            numeroDocumentTutor: DNI_VALID,
        });
        assert.equal(actualitzat.nomTutor, 'Marta Puig');
    });

    it('exigeix que les dades bancàries vagin totes o cap', async () => {
        // Aquest usuari només té l'IBAN: el paquet està a mitges.
        await creaUsuari(prisma, {
            id: 'usr-reg-2',
            numeroSoci: '2002',
            emailPrincipal: 'mitges@exemple.com',
            iban: IBAN_VALID,
            nomTitularCompte: null,
            dniTitularCompte: null,
            idMandat: null,
        });

        await assert.rejects(
            () => service.actualitzarUsuari('usr-reg-2', { adreca: 'Carrer Nou 2' }),
            /totes o cap\./,
        );
    });

    it('exigeix les dades completes per passar a SEPA', async () => {
        // Un usuari que no doma el SEPA (no cal el paquet de dades bancàries).
        await creaUsuari(prisma, {
            id: 'usr-reg-3',
            numeroSoci: '2003',
            emailPrincipal: 'sense-sepa@exemple.com',
            iban: null,
            nomTitularCompte: null,
            dniTitularCompte: null,
            idMandat: null,
            dataSignaturaMandat: null,
            metodePagamentDefecte: 'BIZUM',
        });

        await assert.rejects(
            () => service.actualitzarUsuari('usr-reg-3', { metodePagamentDefecte: 'SEPA' }),
            /Un usuari amb domiciliació SEPA necessita un IBAN\./,
        );
    });

    it('rebutja un IBAN o un DNI/NIE invàlid quan canvien', async () => {
        await assert.rejects(
            () => service.actualitzarUsuari(USUARI, { iban: IBAN_INVALID }),
            /L'IBAN no és vàlid\./,
        );

        await assert.rejects(
            () => service.actualitzarUsuari(USUARI, { dniTitularCompte: '12345678A' }),
            /El DNI\/NIE del titular del compte no és vàlid\./,
        );
    });

    it('rebutja les longituds massa grans i la data de signatura futura', async () => {
        await assert.rejects(
            () => service.actualitzarUsuari(USUARI, { iban: 'ES'.padEnd(35, '1') }),
            /L'IBAN no pot tenir més de 34 caràcters\./,
        );

        await assert.rejects(
            () => service.actualitzarUsuari(USUARI, { nomTitularCompte: 'x'.repeat(71) }),
            /El nom del titular del compte no pot tenir més de 70 caràcters\./,
        );

        await assert.rejects(
            () => service.actualitzarUsuari(USUARI, { dniTitularCompte: 'x'.repeat(21) }),
            /El DNI\/NIE del titular del compte no pot tenir més de 20 caràcters\./,
        );

        await assert.rejects(
            () => service.actualitzarUsuari(USUARI, { idMandat: 'x'.repeat(36) }),
            /L'identificador del mandat no pot tenir més de 35 caràcters\./,
        );

        await assert.rejects(
            () => service.actualitzarUsuari(USUARI, { dataSignaturaMandat: '2099-01-01' }),
            /La data de signatura del mandat no pot ser futura\./,
        );
    });

    it('comprova la coherència de les dates del club', async () => {
        await assert.rejects(
            () => service.actualitzarUsuari(USUARI, {
                dataInscripcio: '2026-05-01',
                dataBaixa: '2026-01-01',
            }),
            /dataBaixa ha de ser posterior a dataInscripcio\./,
        );

        await assert.rejects(
            () => service.actualitzarUsuari(USUARI, {
                dataAltaProva: '2026-05-01',
                dataInscripcio: '2026-01-01',
            }),
            /dataInscripcio ha de ser igual o posterior a dataAltaProva\./,
        );
    });
});

describe('Llista paginada d’usuaris', { skip: hiHaBaseDeDadesDeProves ? false : MOTIU_SALT }, () => {
    const USUARIS_LLISTA = ['usr-lista-1', 'usr-lista-2', 'usr-lista-3'];

    before(async () => {
        await preparaUsuaris();

        // Tres usuaris amb número de soci consecutiu: el cursor hi ha de poder
        // avançar sense repetir ni saltar files.
        for (const [index, id] of USUARIS_LLISTA.entries()) {
            await creaUsuari(prisma, {
                id,
                numeroSoci: `300${index}`,
                emailPrincipal: `llista${index}@exemple.com`,
                nom: `Llista ${index}`,
                cognom1: 'De',
                cognom2: 'Prova',
                categoriaId: index === 0 ? null : CATEGORIA,
                entrenador: index === 1,
            });
        }
    });
    after(netejaUsuaris);

    it('retorna la pàgina, el total i el cursor, sense repetir files', async () => {
        const primera = await service.obtenirUsuarisPaginats({ limit: 2, filters: {} });

        assert.equal(primera.data.length, 2);
        assert.equal(primera.total, 3);
        assert.ok(primera.nextCursor);

        const segona = await service.obtenirUsuarisPaginats({
            limit: 2,
            cursor: primera.nextCursor ?? undefined,
            filters: {},
        });

        assert.equal(segona.data.length, 1);
        // L'última pàgina no té cursor: s'ha acabat la llista.
        assert.equal(segona.nextCursor, null);

        // Cap fila es repeteix entre les dues pàgines.
        const ids = [...primera.data, ...segona.data].map((usuari) => usuari.id);
        assert.equal(new Set(ids).size, 3);
    });

    it('filtre per categoria, cerca, número de soci i Sense categoria', async () => {
        const perCategoria = await service.obtenirUsuarisPaginats({
            limit: 10,
            filters: { categoriaId: CATEGORIA },
        });
        assert.equal(perCategoria.total, 2);

        const senseCategoria = await service.obtenirUsuarisPaginats({
            limit: 10,
            filters: { senseCategoria: true },
        });
        assert.equal(senseCategoria.total, 1);
        assert.equal(senseCategoria.data[0]?.id, 'usr-lista-1');

        const perNombre = await service.obtenirUsuarisPaginats({
            limit: 10,
            filters: { numeroSoci: '3001' },
        });
        assert.equal(perNombre.total, 1);
        assert.equal(perNombre.data[0]?.id, 'usr-lista-2');

        const perCerca = await service.obtenirUsuarisPaginats({
            limit: 10,
            filters: { cerca: 'Llista' },
        });
        assert.equal(perCerca.total, 3);

        // El filtre d'entrenador.
        const entrenadors = await service.obtenirUsuarisPaginats({
            limit: 10,
            filters: { entrenador: true },
        });
        assert.equal(entrenadors.total, 1);
        assert.equal(entrenadors.data[0]?.id, 'usr-lista-2');
    });

    it('exclou els administradors de la llista', async () => {
        const original = AdminClaimsService.prototype.getAdminUids;
        AdminClaimsService.prototype.getAdminUids = async () => new Set<string>(['firebase-usr-lista-1']);

        try {
            // L'usuari administrador té compte de Google: calAssignar-li'n.
            await prisma.usuari.update({
                where: { id: 'usr-lista-1' },
                data: { firebaseUid: 'firebase-usr-lista-1' },
            });

            const resultat = await service.obtenirUsuarisPaginats({ limit: 10, filters: {} });
            assert.equal(resultat.total, 2);

            // La llista completa (sense paginar) també els exclou.
            const tots = await service.obtenirTotsElsUsuaris();
            assert.equal(tots.length, 2);
            assert.ok(!tots.some((usuari) => usuari.id === 'usr-lista-1'));
        } finally {
            AdminClaimsService.prototype.getAdminUids = original;
            await prisma.usuari.update({
                where: { id: 'usr-lista-1' },
                data: { firebaseUid: null },
            });
        }
    });

    it('filtra per administradors', async () => {
        const original = AdminClaimsService.prototype.getAdminUids;
        AdminClaimsService.prototype.getAdminUids = async () => new Set<string>(['firebase-usr-lista-1']);

        try {
            // L'usuari administrador té compte de Google: cal assignar-li'n.
            await prisma.usuari.update({
                where: { id: 'usr-lista-1' },
                data: { firebaseUid: 'firebase-usr-lista-1' },
            });

            // Per defecte, només els usuaris que no són administradors.
            const perDefecte = await service.obtenirUsuarisPaginats({ limit: 10, filters: {} });
            assert.equal(perDefecte.total, 2);
            assert.ok(!perDefecte.data.some((usuari) => usuari.id === 'usr-lista-1'));

            // Només els administradors.
            const nomésAdmins = await service.obtenirUsuarisPaginats({
                limit: 10,
                filters: { admin: true },
            });
            assert.equal(nomésAdmins.total, 1);
            assert.equal(nomésAdmins.data[0]?.id, 'usr-lista-1');
            // El DTO informa de l'estat real d'administrador.
            assert.equal(nomésAdmins.data[0]?.admin, true);

            // Tots els usuaris, amb i sense ser administradors.
            const tots = await service.obtenirUsuarisPaginats({
                limit: 10,
                filters: { admin: 'all' },
            });
            assert.equal(tots.total, 3);
            assert.equal(tots.data.filter((usuari) => usuari.admin).length, 1);
        } finally {
            AdminClaimsService.prototype.getAdminUids = original;
            await prisma.usuari.update({
                where: { id: 'usr-lista-1' },
                data: { firebaseUid: null },
            });
        }
    });

    it('rebutja un cursor que no existeix', async () => {
        await assert.rejects(
            () => service.obtenirUsuarisPaginats({ limit: 10, cursor: '9999', filters: {} }),
            /cursor ja no és vàlid/i,
        );
    });
});

describe('Altres operacions sobre els usuaris', { skip: hiHaBaseDeDadesDeProves ? false : MOTIU_SALT }, () => {
    beforeEach(preparaUsuaris);
    after(netejaUsuaris);

    it('marca i desmarca un usuari com a entrenador', async () => {
        await creaUsuari(prisma, { id: 'usr-reg-1', numeroSoci: '4001' });

        const marked = await service.setEntrenador('usr-reg-1', true);
        assert.equal(marked.entrenador, true);

        const unmarked = await service.setEntrenador('usr-reg-1', false);
        assert.equal(unmarked.entrenador, false);
    });

    it('assigna un usuari familiar a Various', async () => {
        await creaUsuari(prisma, { id: 'usr-reg-1', numeroSoci: '4002', nom: 'Marta', cognom1: 'Puig', cognom2: 'Roca' });
        await creaUsuari(prisma, { id: 'usr-reg-2', numeroSoci: '4003' });

        const resultat = await service.setFamiliar('usr-reg-1', { usuariIds: ['usr-reg-2'] });

        assert.equal(resultat.message, 'Usuari familiar assignat correctament.');
        assert.equal(resultat.usuariId, 'usr-reg-1');

        const familiar = await prisma.usuari.findUnique({ where: { id: 'usr-reg-2' } });
        assert.equal(familiar?.usuariFamiliarId, 'usr-reg-1');

        // El DTO porta el nom del familiar (no només l'identificador).
        const actualitzat = await service.obtenirUsuariPerId('usr-reg-2');
        assert.equal(actualitzat.usuariFamiliarId, 'usr-reg-1');
        assert.equal(actualitzat.usuariFamiliarNom, 'Marta Puig Roca');
    });

    it('rebutja una relació familiar circular o cap a un mateix', async () => {
        await creaUsuari(prisma, { id: 'usr-reg-1', numeroSoci: '4004' });
        await creaUsuari(prisma, { id: 'usr-reg-2', numeroSoci: '4005' });

        // Un usuari no pot ser el seu propi familiar.
        await assert.rejects(
            () => service.setFamiliar('usr-reg-1', { usuariIds: ['usr-reg-1'] }),
            /Un usuari no pot ser el seu propi familiar\./,
        );

        // El familiar ha d'existir.
        await assert.rejects(
            () => service.setFamiliar('usr-inexistent', { usuariIds: ['usr-reg-2'] }),
            /L'usuari familiar no existeix\./,
        );

        // Els usuaris assignats han d'existir.
        await assert.rejects(
            () => service.setFamiliar('usr-reg-1', { usuariIds: ['usr-inexistent'] }),
            /Un o més usuaris no existeixen\./,
        );

        // Sense usuaris no hi ha res a assignar.
        await assert.rejects(
            () => service.setFamiliar('usr-reg-1', { usuariIds: [] }),
            /Cal indicar almenys un usuari\./,
        );

        // Relació circular: A és familiar de B i es vol fer B familiar de A.
        await service.setFamiliar('usr-reg-1', { usuariIds: ['usr-reg-2'] });
        await assert.rejects(
            () => service.setFamiliar('usr-reg-2', { usuariIds: ['usr-reg-1'] }),
            /No es pot crear una relació familiar circular\./,
        );
    });

    it('elimina un usuari', async () => {
        await creaUsuari(prisma, { id: 'usr-reg-1', numeroSoci: '4006' });

        const resultat = await service.eliminarUsuari('usr-reg-1', true);

        assert.equal(resultat.message, 'Usuari eliminat correctament.');
        assert.equal(resultat.usuariId, 'usr-reg-1');
        assert.equal(await prisma.usuari.count({ where: { id: 'usr-reg-1' } }), 0);
    });

    it('no deixa eliminar un usuari si qui ho demana no és administrador', async () => {
        await creaUsuari(prisma, { id: 'usr-reg-1', numeroSoci: '4007' });

        await assert.rejects(
            () => service.eliminarUsuari('usr-reg-1', false),
            /Només els administradors poden eliminar usuaris\./,
        );

        await assert.rejects(
            () => service.eliminarUsuari('usr-inexistent', true),
            /L'usuari que es vol eliminar no existeix\./,
        );
    });

    it('retorna l’usuari autenticat amb les seves dades', async () => {
        await creaUsuari(prisma, {
            id: 'usr-reg-1',
            numeroSoci: '4008',
            firebaseUid: 'firebase-usr-reg-1',
            emailPrincipal: 'autenticat@exemple.com',
        });

        const usuari = await service.obtenirUsuariAutenticat('firebase-usr-reg-1');

        assert.equal(usuari.emailPrincipal, 'autenticat@exemple.com');
        assert.equal(usuari.numeroSoci, '4008');
        // El DTO de l'usuari autenticat no exposa els identificadors interns.
        assert.ok(!('id' in usuari));
        assert.ok(!('firebaseUid' in usuari));

        await assert.rejects(
            () => service.obtenirUsuariAutenticat('firebase-inexistent'),
            /L'usuari no existeix\./,
        );
    });
});
