import type { Request, Response } from 'express';
import type {
    CreateAtletaRankingDTO,
    UpdateAtletaRankingDTO,
} from 'shared';
import { AtletaRankingService } from '../services/atletaRanking.service.js';
import { getRouteParam } from '../utils/route-params.js';
import { getQueryParam } from '../utils/query-params.js';
import { parseLimitQuery, parseCursorQuery } from '../utils/pagination.js';
import { parseAtletaRankingFilters } from '../services/atletaRankingFilters.service.js';
import { InvalidCursorError, InvalidFilterError } from '../utils/errors.js';
import type { AuthenticatedRequest } from '../middlewares/auth.middleware.js';

export class AtletaRankingController {
    private service: AtletaRankingService;

    constructor() {
        this.service = new AtletaRankingService();
    }

    async create(req: Request, res: Response): Promise<void> {
        try {
            res.status(201).json(await this.service.create(req.body as CreateAtletaRankingDTO));
        } catch (error: any) {
            res.status(400).json({ message: error.message });
        }
    }

    async getAllPaginated(req: AuthenticatedRequest, res: Response): Promise<void> {
        try {
            const limit = parseLimitQuery(getQueryParam(req.query.limit));
            const cursor = parseCursorQuery(getQueryParam(req.query.cursor));
            const filters = parseAtletaRankingFilters(req.query as Record<string, unknown>);

            res.status(200).json(await this.service.obtenirAtletaRankingsPaginats({
                limit,
                cursor,
                filters,
                // El número de soci de l'atleta només s'envia als administradors.
                isAdmin: req.user?.admin === true,
            }));
        } catch (error: unknown) {
            if (error instanceof InvalidCursorError || error instanceof InvalidFilterError) {
                res.status(400).json({ message: error.message });
                return;
            }

            const message = error instanceof Error
                ? error.message
                : "S'ha produït un error en obtenir els atletes.";
            res.status(500).json({ message });
        }
    }

    async getByRankingId(req: Request, res: Response): Promise<void> {
        try {
            res.status(200).json(await this.service.getByRankingId(getRouteParam(req.params.rankingId)));
        } catch (error: any) {
            res.status(400).json({ message: error.message });
        }
    }

    async update(req: Request, res: Response): Promise<void> {
        try {
            res.status(200).json(await this.service.update(
                getRouteParam(req.params.id),
                req.body as UpdateAtletaRankingDTO,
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
