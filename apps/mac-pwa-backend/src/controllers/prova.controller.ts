import type { Request, Response } from 'express';
import type {
    CreateProvaDTO,
    DeleteProvasDTO,
} from 'shared';
import { ProvaService } from '../services/prova.service.js';
import { getQueryParam } from '../utils/query-params.js';
import { parseLimitQuery, parseCursorQuery } from '../utils/pagination.js';
import { parseProvaFilters } from '../services/provaFilters.service.js';
import { InvalidCursorError, InvalidFilterError } from '../utils/errors.js';

export class ProvaController {
    private service: ProvaService;

    constructor() {
        this.service = new ProvaService();
    }

    async create(req: Request, res: Response): Promise<void> {
        try {
            res.status(201).json(await this.service.create(req.body as CreateProvaDTO));
        } catch (error: any) {
            res.status(400).json({ message: error.message });
        }
    }

    async getAll(req: Request, res: Response): Promise<void> {
        try {
            res.status(200).json(await this.service.getAll());
        } catch (error: any) {
            res.status(500).json({ message: error.message });
        }
    }

    async getAllPaginated(req: Request, res: Response): Promise<void> {
        try {
            const limit = parseLimitQuery(getQueryParam(req.query.limit));
            const cursor = parseCursorQuery(getQueryParam(req.query.cursor));
            const filters = parseProvaFilters(req.query as Record<string, unknown>);

            res.status(200).json(await this.service.obtenirProvasPaginats({ limit, cursor, filters }));
        } catch (error: unknown) {
            if (error instanceof InvalidCursorError || error instanceof InvalidFilterError) {
                res.status(400).json({ message: error.message });
                return;
            }

            const message = error instanceof Error
                ? error.message
                : "S'ha produït un error en obtenir les proves.";
            res.status(500).json({ message });
        }
    }

    async deleteMany(req: Request, res: Response): Promise<void> {
        try {
            await this.service.deleteMany(req.body as DeleteProvasDTO);
            res.status(204).send();
        } catch (error: any) {
            res.status(400).json({ message: error.message });
        }
    }
}
