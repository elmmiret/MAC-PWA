import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ImatgesService, MIDA_MAXIMA_IMATGE } from '../../src/services/imidges.service.js';

// Els fitxers vàlids es pujen al bucket de Firebase (no es pot provar en una
// prova sense xarxa), però les validacions sí que es proven abans de tocar el
// bucket: per això aquestes proves no necessiten la base de dades ni el
// Storage.
describe('ImatgesService', () => {
    const servei = new ImatgesService();

    const fitxer = (mimetype: string, size: number) => ({
        buffer: Buffer.alloc(1),
        mimetype,
        size,
    });

    it('rebutja un tipus de fitxer que no és una imatge', async () => {
        await assert.rejects(
            () => servei.puja(fitxer('application/pdf', 1000), 'noticies'),
            /JPEG, PNG o WebP/,
        );
    });

    it('rebutja una imatge massa gran', async () => {
        await assert.rejects(
            () => servei.puja(fitxer('image/jpeg', MIDA_MAXIMA_IMATGE + 1), 'noticies'),
            /no pot tenir més de 5 MB/,
        );
    });

    it('rebutja un fitxer buit', async () => {
        await assert.rejects(
            () => servei.puja({ buffer: Buffer.alloc(0), mimetype: 'image/png', size: 0 }, 'noticies'),
            /buit/,
        );
    });

    it('rebutja l\'esborrat d\'un camí fora dels prefixis permesos', async () => {
        await assert.rejects(
            () => servei.esborra('altres/qualcosa.jpg'),
            /camí de la imatge no és vàlid/,
        );
    });
});
