import type { Request, Response } from 'express';
import type {
    CreateQuotaConfigDTO,
    DeleteQuotaConfigsDTO,
    RemoveTemporadesQuotaConfigDTO,
    UpdateQuotaConfigDTO,
} from 'shared';
import { QuotaConfigService } from '../services/quotaConfig.service.js';
import { QuotaConfigsWithPaymentsError } from '../repositories/quotaConfig.repository.js';
import { getRouteParam } from '../utils/route-params.js';
import { getQueryParam } from '../utils/query-params.js';
import { parseLimitQuery, parseCursorQuery } from '../utils/pagination.js';
import { parseQuotaConfigFilters } from '../services/quotaConfigFilters.service.js';
import { InvalidCursorError, InvalidFilterError } from '../utils/errors.js';

export class QuotaConfigController {
    private service: QuotaConfigService;

    constructor() {
        this.service = new QuotaConfigService();
    }

    async create(req: Request, res: Response): Promise<void> {
        try {
            res.status(201).json(await this.service.create(req.body as CreateQuotaConfigDTO));
        } catch (error: any) {
            res.status(400).json({ message: error.message });
        }
    }

    async deleteMany(req: Request, res: Response): Promise<void> {
        try {
            await this.service.deleteMany(req.body as DeleteQuotaConfigsDTO);
            res.status(204).send();
        } catch (error: any) {
            if (error instanceof QuotaConfigsWithPaymentsError) {
                res.status(409).json({
                    message: error.message,
                    quotaConfigIds: error.quotaConfigIds,
                });
                return;
            }
            res.status(400).json({ message: error.message });
        }
    }

    async update(req: Request, res: Response): Promise<void> {
        try {
            res.status(200).json(await this.service.update(
                getRouteParam(req.params.id),
                req.body as UpdateQuotaConfigDTO,
            ));
        } catch (error: any) {
            res.status(400).json({ message: error.message });
        }
    }

    async activate(req: Request, res: Response): Promise<void> {
        try {
            res.status(200).json(await this.service.activate(getRouteParam(req.params.id)));
        } catch (error: any) {
            res.status(400).json({ message: error.message });
        }
    }

    async addTemporades(req: Request, res: Response): Promise<void> {
        try {
            res.status(200).json(await this.service.addTemporades(
                getRouteParam(req.params.id),
                req.body,
            ));
        } catch (error: any) {
            res.status(400).json({ message: error.message });
        }
    }

    async removeTemporades(req: Request, res: Response): Promise<void> {
        try {
            const { quotaConfig, removed, notFound } = await this.service.removeTemporades(
                getRouteParam(req.params.id),
                req.body as RemoveTemporadesQuotaConfigDTO,
            );

            const message = notFound.length > 0
                ? `S'han eliminat les temporades existents. Les següents no existeixen: ${notFound.join(', ')}.`
                : 'Temporades eliminades correctament.';

            res.status(200).json({ message, quotaConfig, removed, notFound });
        } catch (error: any) {
            res.status(400).json({ message: error.message });
        }
    }

    async deactivate(req: Request, res: Response): Promise<void> {
        try {
            res.status(200).json(await this.service.deactivate(getRouteParam(req.params.id)));
        } catch (error: any) {
            res.status(400).json({ message: error.message });
        }
    }

    async getById(req: Request, res: Response): Promise<void> {
        try {
            res.status(200).json(await this.service.getById(getRouteParam(req.params.id)));
        } catch (error: any) {
            res.status(404).json({ message: error.message });
        }
    }

    async getByName(req: Request, res: Response): Promise<void> {
        try {
            res.status(200).json(await this.service.getByName(getRouteParam(req.params.nom)));
        } catch (error: any) {
            res.status(404).json({ message: error.message });
        }
    }

    async getByType(req: Request, res: Response): Promise<void> {
        try {
            res.status(200).json(await this.service.getByType(getRouteParam(req.params.type)));
        } catch (error: any) {
            res.status(404).json({ message: error.message });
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
            const filters = parseQuotaConfigFilters(req.query as Record<string, unknown>);

            res.status(200).json(await this.service.obtenirQuotaConfigsPaginats({ limit, cursor, filters }));
        } catch (error: unknown) {
            if (error instanceof InvalidCursorError || error instanceof InvalidFilterError) {
                res.status(400).json({ message: error.message });
                return;
            }

            const message = error instanceof Error
                ? error.message
                : "S'ha produït un error en obtenir les quotes.";
            res.status(500).json({ message });
        }
    }

}
