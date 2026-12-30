import type { Request, Response } from 'express';
import type { LogotipClubResponseDTO, UpdateConfiguracioClubDTO } from 'shared';
import { ConfiguracioClubService } from '../services/configuracioClub.service.js';

export class ConfiguracioClubController {
    private service: ConfiguracioClubService;

    constructor() {
        this.service = new ConfiguracioClubService();
    }

    // Configuració SEPA del club. Retorna null si encara no s'ha configurat.
    async get(req: Request, res: Response): Promise<void> {
        try {
            res.status(200).json(await this.service.get());
        } catch (error: unknown) {
            res.status(400).json({
                message: error instanceof Error ? error.message : 'No s’ha pogut obtenir la configuració.',
            });
        }
    }

    // El logotip del club. És per a tothom (el sidebar el mostra a tots els
    // usuaris), a diferència de la resta de la configuració, que és del
    // creditor SEPA i només és de l'administrador.
    async getLogotip(req: Request, res: Response): Promise<void> {
        try {
            const logotip = await this.service.getLogotip();
            res.status(200).json({ logotip } satisfies LogotipClubResponseDTO);
        } catch (error: unknown) {
            res.status(400).json({
                message: error instanceof Error ? error.message : 'No s’ha pogut obtenir el logotip.',
            });
        }
    }

    // Crea o actualitza la configuració SEPA del club.
    async update(req: Request, res: Response): Promise<void> {
        try {
            res.status(200).json(await this.service.update(req.body as UpdateConfiguracioClubDTO));
        } catch (error: unknown) {
            res.status(400).json({
                message: error instanceof Error ? error.message : 'No s’ha pogut desar la configuració.',
            });
        }
    }
}
