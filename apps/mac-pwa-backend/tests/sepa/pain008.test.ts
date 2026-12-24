import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
    buildPain008,
    calcularImportTotal,
    type RemesaClub,
    type RemesaPagament,
} from '../../src/utils/sepa/pain008.js';

const CLUB: RemesaClub = {
    nomPresentador: 'Martorell Atletic Club',
    idPresentador: 'ESMARTORELL001',
    nomCreditor: 'Martorell Atletic Club',
    paisCreditor: 'ES',
    adrecaCreditor: "Carrer del Mestre ManuelAssurance 1",
    ibanCreditor: 'ES9121000418450200051332',
    bicCreditor: 'CAIXESBBXXX',
    idCreditorSepa: 'ES21ZZZ0000000000000000',
    nomCreditorFinal: 'Martorell Atletic Club',
    idCreditorFinal: 'G0891010000',
    apuntamentAgrupat: false,
};

function pagament(overrides: Partial<RemesaPagament> = {}): RemesaPagament {
    return {
        id: 'pag-1',
        preu: 45.1,
        concepte: 'Quota Llicencia SUB_20 2026-12',
        idExtremAExtrem: 'PAG3F2504E04F8911D39A0C0305E82C3301',
        tipusSequencia: 'RCUR',
        nomTitularCompte: 'Marta Puig Rovira',
        dniTitularCompte: '12345678Z',
        iban: 'ES9121000418450200051332',
        idMandat: '587',
        dataSignaturaMandat: '2026-01-15',
        ...overrides,
    };
}

const DADES = {
    idMissatge: 'REM20261216123000A1B2C3D4E5F6',
    nombrePagaments: 1,
    importTotal: 45.1,
    dataCobrament: '2026-12-20',
    creDtTm: '2026-12-16T12:30:00',
    pagaments: [pagament()],
    club: CLUB,
};

describe('buildPain008', () => {
    it('comença amb la declaració XML i l’espai de noms de SEPA Core', () => {
        const xml = buildPain008(DADES);
        assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
        assert.ok(xml.includes('xmlns="urn:iso:std:iso:20022:tech:xsd:pain.008.001.02"'));
        assert.ok(xml.includes('xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"'));
    });

    it('inclou la capçalera global amb el MsgId, el nombre de rebuts i la suma', () => {
        const xml = buildPain008(DADES);
        assert.ok(xml.includes('<MsgId>REM20261216123000A1B2C3D4E5F6</MsgId>'));
        assert.ok(xml.includes('<CreDtTm>2026-12-16T12:30:00</CreDtTm>'));
        assert.ok(xml.includes('<NbOfTxs>1</NbOfTxs>'));
        assert.ok(xml.includes('<CtrlSum>45.10</CtrlSum>'));
    });

    it('inclou el presentador de la remesa', () => {
        const xml = buildPain008(DADES);
        assert.ok(xml.includes('<InitgPty>'));
        assert.ok(xml.includes('<Nm>Martorell Atletic Club</Nm>'));
        assert.ok(xml.includes('<Id>ESMARTORELL001</Id>'));
    });

    it('inclou el creditor, el compte i l’agent del club', () => {
        const xml = buildPain008(DADES);
        assert.ok(xml.includes('<PmtMtd>DD</PmtMtd>'));
        assert.ok(xml.includes('<BtchBookg>false</BtchBookg>'));
        assert.ok(xml.includes('<Ctry>ES</Ctry>'));
        assert.ok(xml.includes('<IBAN>ES9121000418450200051332</IBAN>'));
        assert.ok(xml.includes('<BIC>CAIXESBBXXX</BIC>'));
        assert.ok(xml.includes('<Prtry>SEPA</Prtry>'));
        assert.ok(xml.includes('<Id>ES21ZZZ0000000000000000</Id>'));
        assert.ok(xml.includes('<Id>G0891010000</Id>'));
    });

    it('marca l’apuntament agrupat quan toca', () => {
        const xml = buildPain008({ ...DADES, club: { ...CLUB, apuntamentAgrupat: true } });
        assert.ok(xml.includes('<BtchBookg>true</BtchBookg>'));
    });

    it('un bloc PmtInf per cada seqüència de pagament', () => {
        const xml = buildPain008({
            ...DADES,
            nombrePagaments: 2,
            importTotal: 90.2,
            pagaments: [
                pagament({ idExtremAExtrem: 'PAG11111111111111111111111111111111', tipusSequencia: 'RCUR' }),
                pagament({
                    idExtremAExtrem: 'PAG22222222222222222222222222222222',
                    tipusSequencia: 'FRST',
                    preu: 45.1,
                }),
            ],
        });

        assert.equal(xml.match(/<PmtInf>/g)?.length, 2);
        assert.equal(xml.match(/<PmtInfId>/g)?.length, 2);
        assert.ok(xml.includes('<SeqTp>RCUR</SeqTp>'));
        assert.ok(xml.includes('<SeqTp>FRST</SeqTp>'));
        assert.ok(xml.includes('<PmtInfId>REM20261216123000A1B2C3D4E5F6-RCUR</PmtInfId>'));
        assert.ok(xml.includes('<PmtInfId>REM20261216123000A1B2C3D4E5F6-FRST</PmtInfId>'));
    });

    it('un bloc DrctDbtTxInf per cada rebut', () => {
        const xml = buildPain008(DADES);
        assert.equal(xml.match(/<DrctDbtTxInf>/g)?.length, 1);
        assert.ok(xml.includes('<EndToEndId>PAG3F2504E04F8911D39A0C0305E82C3301</EndToEndId>'));
        assert.ok(xml.includes('<InstdAmt Ccy="EUR">45.10</InstdAmt>'));
        assert.ok(xml.includes('<MndtId>587</MndtId>'));
        assert.ok(xml.includes('<DtOfSgntr>2026-01-15</DtOfSgntr>'));
        assert.ok(xml.includes('<Nm>Marta Puig Rovira</Nm>'));
        assert.ok(xml.includes('<Id>12345678Z</Id>'));
        assert.ok(xml.includes('<Issr>NIF</Issr>'));
        // El guió baix no és admès pel fitxer SEPA i es converteix en un espai.
        assert.ok(xml.includes('<Ustrd>Quota Llicencia SUB 20 2026-12</Ustrd>'));
    });

    it('deixa l’agent del deutor buit (el banc el dedueix de l’IBAN)', () => {
        const xml = buildPain008(DADES);
        assert.ok(xml.includes('<DbtrAgt>\n          <FinInstnId/>\n        </DbtrAgt>'));
    });

    it('manté l’ordre de les etiquetes del rebut', () => {
        const xml = buildPain008(DADES);
        const ordre = ['<PmtId>', '<InstdAmt', '<DrctDbtTx>', '<DbtrAgt>', '<Dbtr>', '<DbtrAcct>', '<RmtInf>'];
        let posicioAnterior = -1;

        for (const etiqueta of ordre) {
            const posicio = xml.indexOf(etiqueta);
            assert.ok(posicio > posicioAnterior, `l’etiqueta ${etiqueta} no és en ordre`);
            posicioAnterior = posicio;
        }
    });

    it('neteja el text dels camps (accents i caràcters no admesos)', () => {
        const xml = buildPain008({
            ...DADES,
            pagaments: [pagament({ concepte: 'Quota «Llicència» · SUB_20' })],
        });
        assert.ok(xml.includes('<Ustrd>Quota Llicencia SUB 20</Ustrd>'));
    });

    it('escapa els caràcters especials del XML', () => {
        // L'apòstrof sí que és admès pel fitxer SEPA i el serialitzador l'escapa.
        const xml = buildPain008({
            ...DADES,
            pagaments: [pagament({ nomTitularCompte: "Marta d'Acosta" })],
        });
        assert.ok(xml.includes('<Nm>Marta d&apos;Acosta</Nm>'));
    });
});

describe('calcularImportTotal', () => {
    it('suma els imports en cèntims', () => {
        assert.equal(calcularImportTotal([pagament({ preu: 45.5 }), pagament({ preu: 0.1 })]), 45.6);
    });

    it('suma zero si no hi ha rebuts', () => {
        assert.equal(calcularImportTotal([]), 0);
    });
});
