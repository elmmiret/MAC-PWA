import type { Request, Response } from 'express';
import type {
    CreateNoticiaDTO,
    UpdateNoticiaDTO,
} from 'shared';
import { NoticiaService } from '../services/noticia.service.js';
import { parseLimitQuery, parseCursorQuery } from '../utils/pagination.js';
import { getQueryParam } from '../utils/query-params.js';
import { getRouteParam } from '../utils/route-params.js';
import { parseNoticiesFilters } from '../services/noticiaFilters.service.js';
import { InvalidCursorError, InvalidFilterError, NotFoundError } from '../utils/errors.js';

export class NoticiaController {
    private service: NoticiaService;

    constructor() {
        this.service = new NoticiaService();
    }

    // Crea una notícia.
    async create(req: Request, res: Response): Promise<void> {
        try {
            res.status(201).json(await this.service.create(req.body as CreateNoticiaDTO));
        } catch (error: unknown) {
            res.status(400).json({
                message: error instanceof Error ? error.message : 'No s’ha pogut crear la notícia.',
            });
        }
    }

    // Actualitza una notícia.
    async update(req: Request, res: Response): Promise<void> {
        try {
            const id = getRouteParam(req.params.id);
            res.status(200).json(await this.service.update(id, req.body as UpdateNoticiaDTO));
        } catch (error: unknown) {
            if (error instanceof NotFoundError) {
                res.status(404).json({ message: error.message });
                return;
            }

            res.status(400).json({
                message: error instanceof Error ? error.message : 'No s’ha pogut desar la notícia.',
            });
        }
    }

    // Una notícia concretada (amb el text i les imatges).
    async getById(req: Request, res: Response): Promise<void> {
        try {
            res.status(200).json(await this.service.getById(getRouteParam(req.params.id)));
        } catch (error: unknown) {
            if (error instanceof NotFoundError) {
                res.status(404).json({ message: error.message });
                return;
            }

            res.status(400).json({
                message: error instanceof Error ? error.message : 'No s’ha pogut obtenir la notícia.',
            });
        }
    }

    // Esborra una notícia.
    async delete(req: Request, res: Response): Promise<void> {
        try {
            await this.service.delete(getRouteParam(req.params.id));
            res.status(204).send();
        } catch (error: unknown) {
            if (error instanceof NotFoundError) {
                res.status(404).json({ message: error.message });
                return;
            }

            res.status(400).json({
                message: error instanceof Error ? error.message : 'No s’ha pogut esborrar la notícia.',
            });
        }
    }

    // Les notícies de la pàgina, paginades i filtrades.
    async getAllPaginated(req: Request, res: Response): Promise<void> {
        try {
            const limit = parseLimitQuery(getQueryParam(req.query.limit));
            const cursor = parseCursorQuery(getQueryParam(req.query.cursor));
            const filters = parseNoticiesFilters(req.query as Record<string, unknown>);

            res.status(200).json(await this.service.obtenirNoticiesPaginats({ limit, cursor, filters }));
        } catch (error: unknown) {
            if (error instanceof InvalidCursorError || error instanceof InvalidFilterError) {
                res.status(400).json({ message: error.message });
                return;
            }

            const message = error instanceof Error
                ? error.message
                : "S'ha produït un error en obtenir les notícies.";
            res.status(500).json({ message });
        }
    }
}
