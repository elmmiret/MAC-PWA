import type { Request, Response } from 'express';
import type { AuthenticatedRequest } from '../middlewares/auth.middleware.js';
import type {
    CreatePagamentsByCategoriesDTO,
    DeletePagamentsDTO,
    MarcarRetornatDTO,
    ReintentarPagamentDTO,
    UpdatePagamentDTO,
    UpdatePagamentsEstatDTO,
} from 'shared';
import { PagamentService } from '../services/pagament.service.js';
import { parsePagamentFilters } from '../services/pagamentFilters.service.js';
import { getRouteParam } from '../utils/route-params.js';
import { getQueryParam } from '../utils/query-params.js';
import { parseCursorQuery, parseLimitQuery } from '../utils/pagination.js';
import { InvalidCursorError, InvalidFilterError } from '../utils/errors.js';

export class PagamentController {
    private service: PagamentService;

    constructor() {
        this.service = new PagamentService();
    }

    async createByCategories(req: Request, res: Response): Promise<void> {
        try {
            const type = getRouteParam(req.params.type);
            const result = await this.service.createByCategories(
                type,
                req.body as CreatePagamentsByCategoriesDTO,
            );
            res.status(201).json(result);
        } catch (error: unknown) {
            res.status(400).json({ message: error instanceof Error ? error.message : 'No s’han pogut crear els pagaments.' });
        }
    }

    async previewByCategories(req: Request, res: Response): Promise<void> {
        try {
            const type = getRouteParam(req.params.type);
            const result = await this.service.previewByCategories(
                type,
                req.body as CreatePagamentsByCategoriesDTO,
            );
            res.status(200).json(result);
        } catch (error: unknown) {
            res.status(400).json({ message: error instanceof Error ? error.message : 'No s’ha pogut fer la previsualització.' });
        }
    }

    async markPaid(req: Request, res: Response): Promise<void> {
        try {
            const count = await this.service.markPaid(req.body as UpdatePagamentsEstatDTO);
            res.status(200).json({ updated: count });
        } catch (error: any) {
            res.status(400).json({ message: error.message });
        }
    }

    async markCanceled(req: Request, res: Response): Promise<void> {
        try {
            const count = await this.service.markCanceled(req.body as UpdatePagamentsEstatDTO);
            res.status(200).json({ updated: count });
        } catch (error: any) {
            res.status(400).json({ message: error.message });
        }
    }

    async deleteMany(req: Request, res: Response): Promise<void> {
        try {
            const result = await this.service.deleteMany(req.body as DeletePagamentsDTO);
            res.status(200).json(result);
        } catch (error: any) {
            res.status(400).json({ message: error.message });
        }
    }

    // Edita l'import i el mètode de pagament d'un rebut pendent.
    // Detall complet d'un rebut.
    async getDetall(req: Request, res: Response): Promise<void> {
        try {
            const id = getRouteParam(req.params.id);
            const result = await this.service.getDetall(id);
            res.status(200).json(result);
        } catch (error: any) {
            res.status(400).json({ message: error.message });
        }
    }

    async update(req: Request, res: Response): Promise<void> {
        try {
            const id = getRouteParam(req.params.id);
            const result = await this.service.update(id, req.body as UpdatePagamentDTO);
            res.status(200).json(result);
        } catch (error: any) {
            res.status(400).json({ message: error.message });
        }
    }

    // Marca un rebut pagat com a retornat pel banc.
    async marcarRetornat(req: Request, res: Response): Promise<void> {
        try {
            const id = getRouteParam(req.params.id);
            const result = await this.service.marcarRetornat(id, req.body as MarcarRetornatDTO);
            res.status(200).json(result);
        } catch (error: any) {
            res.status(400).json({ message: error.message });
        }
    }

    // Reintenta el cobrament d'un rebut retornat.
    async reintentar(req: Request, res: Response): Promise<void> {
        try {
            const id = getRouteParam(req.params.id);
            const result = await this.service.reintentar(id, req.body as ReintentarPagamentDTO);
            res.status(201).json(result);
        } catch (error: any) {
            res.status(400).json({ message: error.message });
        }
    }

    async getByUsuariId(req: Request, res: Response): Promise<void> {
        try {
            const usuariId = getRouteParam(req.params.ususariId);
            res.status(200).json(await this.service.getByUsuariId(usuariId));
        } catch (error: any) {
            res.status(400).json({ message: error.message });
        }
    }

    async getCurrent(req: AuthenticatedRequest, res: Response): Promise<void> {
        try {
            const firebaseUid = req.user?.uid;

            if (!firebaseUid) {
                res.status(401).json({ message: 'Usuari no autenticat.' });
                return;
            }

            res.status(200).json(await this.service.getCurrentPagaments(firebaseUid));
        } catch (error: any) {
            res.status(400).json({ message: error.message });
        }
    }

    // Els pagaments de l'usuari autenticat, paginats i filtrats.
    async getCurrentPaginated(req: AuthenticatedRequest, res: Response): Promise<void> {
        try {
            const firebaseUid = req.user?.uid;

            if (!firebaseUid) {
                res.status(401).json({ message: 'Usuari no autenticat.' });
                return;
            }

            const limit = parseLimitQuery(getQueryParam(req.query.limit));
            const cursor = parseCursorQuery(getQueryParam(req.query.cursor));
            const filters = parsePagamentFilters(req.query as Record<string, unknown>);

            res.status(200).json(await this.service.obtenirMePagamentsPaginats({
                limit,
                cursor,
                filters,
                firebaseUid,
            }));
        } catch (error: unknown) {
            if (error instanceof InvalidCursorError || error instanceof InvalidFilterError) {
                res.status(400).json({ message: error.message });
                return;
            }

            const message = error instanceof Error
                ? error.message
                : "S'ha produït un error en obtenir els pagaments.";
            res.status(500).json({ message });
        }
    }

    async getAllPaginated(req: Request, res: Response): Promise<void> {
        try {
            const limit = parseLimitQuery(getQueryParam(req.query.limit));
            const cursor = parseCursorQuery(getQueryParam(req.query.cursor));
            const filters = parsePagamentFilters(req.query as Record<string, unknown>);

            res.status(200).json(await this.service.obtenirPagamentsPaginats({ limit, cursor, filters }));
        } catch (error: unknown) {
            if (error instanceof InvalidCursorError || error instanceof InvalidFilterError) {
                res.status(400).json({ message: error.message });
                return;
            }

            const message = error instanceof Error
                ? error.message
                : "S'ha produït un error en obtenir els pagaments.";
            res.status(500).json({ message });
        }
    }
}
