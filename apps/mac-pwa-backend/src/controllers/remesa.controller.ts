import type { Request, Response } from 'express';
import type {
    ConciliarRemesaDTO,
    CreateRemesaDTO,
    RemesaFiltresDTO,
} from 'shared';
import { RemesaService } from '../services/remesa.service.js';
import { parseRemesaFilters } from '../services/remesaFilters.service.js';
import { getRouteParam } from '../utils/route-params.js';
import { getQueryParam } from '../utils/query-params.js';
import { parseCursorQuery, parseLimitQuery } from '../utils/pagination.js';
import { InvalidCursorError, InvalidFilterError, NotFoundError } from '../utils/errors.js';

export class RemesaController {
    private service: RemesaService;

    constructor() {
        this.service = new RemesaService();
    }

    // Previsualització: quins rebuts hi entren, quins queden fora i per què.
    async preview(req: Request, res: Response): Promise<void> {
        try {
            const resultat = await this.service.preview(req.body as RemesaFiltresDTO);
            res.status(200).json(resultat);
        } catch (error: unknown) {
            res.status(400).json({
                message: error instanceof Error ? error.message : 'No s’ha pogut fer la previsualització.',
            });
        }
    }

    // Creació de la remesa.
    async create(req: Request, res: Response): Promise<void> {
        try {
            const resultat = await this.service.create(req.body as CreateRemesaDTO);
            res.status(201).json(resultat);
        } catch (error: unknown) {
            res.status(400).json({
                message: error instanceof Error ? error.message : 'No s’ha pogut crear la remesa.',
            });
        }
    }

    // Detall d'una remesa amb els seus rebuts.
    async getById(req: Request, res: Response): Promise<void> {
        try {
            const id = getRouteParam(req.params.id);
            res.status(200).json(await this.service.getById(id));
        } catch (error: unknown) {
            this.sendError(res, error, 'No s’ha pogut obtenir la remesa.');
        }
    }

    // Fitxer XML de la remesa (pain.008.001.02).
    async getXml(req: Request, res: Response): Promise<void> {
        try {
            const id = getRouteParam(req.params.id);
            const { xml, idMissatge } = await this.service.getXml(id);

            res.status(200);
            res.setHeader('Content-Type', 'application/xml; charset=utf-8');
            res.setHeader('Content-Disposition', `attachment; filename="${idMissatge}.xml"`);
            res.send(xml);
        } catch (error: unknown) {
            this.sendError(res, error, 'No s’ha pogut generar el fitxer XML.');
        }
    }

    // Marca la remesa com a enviada al banc.
    async marcarEnviada(req: Request, res: Response): Promise<void> {
        try {
            const id = getRouteParam(req.params.id);
            res.status(200).json(await this.service.marcarEnviada(id));
        } catch (error: unknown) {
            this.sendError(res, error, 'No s’ha pogut marcar la remesa com a enviada.');
        }
    }

    // Anul·la la remesa i allibera els rebuts.
    async anular(req: Request, res: Response): Promise<void> {
        try {
            const id = getRouteParam(req.params.id);
            res.status(200).json(await this.service.anular(id));
        } catch (error: unknown) {
            this.sendError(res, error, 'No s’ha pogut anul·lar la remesa.');
        }
    }

    // Concilia la remesa amb el resultat del banc.
    async conciliar(req: Request, res: Response): Promise<void> {
        try {
            const id = getRouteParam(req.params.id);
            res.status(200).json(await this.service.conciliar(id, req.body as ConciliarRemesaDTO));
        } catch (error: unknown) {
            this.sendError(res, error, 'No s’ha pogut conciliar la remesa.');
        }
    }

    // Llistat paginat i filtrat de les remeses.
    async getAllPaginated(req: Request, res: Response): Promise<void> {
        try {
            const limit = parseLimitQuery(getQueryParam(req.query.limit));
            const cursor = parseCursorQuery(getQueryParam(req.query.cursor));
            const filters = parseRemesaFilters(req.query as Record<string, unknown>);

            res.status(200).json(await this.service.obtenirPaginats({ limit, cursor, filters }));
        } catch (error: unknown) {
            if (error instanceof InvalidCursorError || error instanceof InvalidFilterError) {
                res.status(400).json({ message: error.message });
                return;
            }

            const message = error instanceof Error
                ? error.message
                : 'S’ha produït un error en obtenir les remeses.';
            res.status(500).json({ message });
        }
    }

    // Els errors de domini tenen el seu codi: el inexistent és 404 i la resta 400.
    private sendError(res: Response, error: unknown, fallback: string): void {
        if (error instanceof NotFoundError) {
            res.status(404).json({ message: error.message });
            return;
        }

        res.status(400).json({
            message: error instanceof Error ? error.message : fallback,
        });
    }
}
