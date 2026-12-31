import type { Request, Response } from 'express';
import type { DeleteImatgeDTO } from 'shared';
import {
    CARPETES_IMATGES,
    ImatgesService,
    type CarpetaImatges,
} from '../services/imidges.service.js';

export class ImatgeController {
    private service: ImatgesService;

    constructor() {
        this.service = new ImatgesService();
    }

    // Puja una imatge al Storage de Firebase i en retorna l'URL pública.
    async upload(req: Request, res: Response): Promise<void> {
        try {
            const file = req.file;

            if (!file) {
                res.status(400).json({ message: 'Cal indicar un fitxer.' });
                return;
            }

            const imatge = await this.service.puja(file, this.parseCarpeta(req.body?.carpeta));
            res.status(201).json(imatge);
        } catch (error: unknown) {
            res.status(400).json({
                message: error instanceof Error ? error.message : 'No s’ha pogut pujar la imatge.',
            });
        }
    }

    // Esborra una imatge del Storage de Firebase.
    async delete(req: Request, res: Response): Promise<void> {
        try {
            const { path } = req.body as DeleteImatgeDTO;
            await this.service.esborra(path);
            res.status(204).send();
        } catch (error: unknown) {
            res.status(400).json({
                message: error instanceof Error ? error.message : 'No s’ha pogut esborrar la imatge.',
            });
        }
    }

    // Carpeta del bucket on es puja la imatge. Per defecte, les notícies.
    private parseCarpeta(raw: unknown): CarpetaImatges {
        return CARPETES_IMATGES.includes(raw as CarpetaImatges)
            ? (raw as CarpetaImatges)
            : 'noticies';
    }
}
