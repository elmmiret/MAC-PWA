import type { Request, Response } from 'express';
import type {
    CreateRankingDTO,
    UpdateRankingDTO,
} from 'shared';
import { RankingService } from '../services/ranking.service.js';
import { getRouteParam } from '../utils/route-params.js';
import { getQueryParam } from '../utils/query-params.js';
import { parseLimitQuery, parseCursorQuery } from '../utils/pagination.js';
import { parseRankingFilters } from '../services/rankingFilters.service.js';
import { InvalidCursorError, InvalidFilterError } from '../utils/errors.js';

export class RankingController {
    private service: RankingService;

    constructor() {
        this.service = new RankingService();
    }

    async create(req: Request, res: Response): Promise<void> {
        try {
            res.status(201).json(await this.service.create(req.body as CreateRankingDTO));
        } catch (error: any) {
            res.status(400).json({ message: error.message });
        }
    }

    async getAll(req: Request, res: Response): Promise<void> {
        try {
            res.status(200).json(await this.service.getAll());
        } catch (error: any) {
            res.status(400).json({ message: error.message });
        }
    }

    async getAllPaginated(req: Request, res: Response): Promise<void> {
        try {
            const limit = parseLimitQuery(getQueryParam(req.query.limit));
            const cursor = parseCursorQuery(getQueryParam(req.query.cursor));
            const filters = parseRankingFilters(req.query as Record<string, unknown>);

            res.status(200).json(await this.service.obtenirRankingsPaginats({ limit, cursor, filters }));
        } catch (error: unknown) {
            if (error instanceof InvalidCursorError || error instanceof InvalidFilterError) {
                res.status(400).json({ message: error.message });
                return;
            }

            const message = error instanceof Error
                ? error.message
                : "S'ha produït un error en obtenir els rankings.";
            res.status(500).json({ message });
        }
    }

    async getById(req: Request, res: Response): Promise<void> {
        try {
            res.status(200).json(await this.service.getById(getRouteParam(req.params.id)));
        } catch (error: any) {
            res.status(404).json({ message: error.message });
        }
    }

    async update(req: Request, res: Response): Promise<void> {
        try {
            res.status(200).json(await this.service.update(
                getRouteParam(req.params.id),
                req.body as UpdateRankingDTO,
            ));
        } catch (error: any) {
            res.status(400).json({ message: error.message });
        }
    }

    async delete(req: Request, res: Response): Promise<void> {
        try {
            await this.service.delete(getRouteParam(req.params.id));
            res.status(204).send();
        } catch (error: any) {
            res.status(400).json({ message: error.message });
        }
    }
}
