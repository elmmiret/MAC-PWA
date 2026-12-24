import type { Response } from 'express';
import type { AuthenticatedRequest } from '../middlewares/auth.middleware.js';
import { UsuariService } from '../services/usuari.service.js';
import type { RegistrarUsuariDTO, SetFamiliarDTO, UpdateUsuariDTO } from 'shared';
import { getRouteParam } from '../utils/route-params.js';
import { getQueryParam } from '../utils/query-params.js';
import { parseLimitQuery, parseCursorQuery } from '../utils/pagination.js';
import { InvalidCursorError, InvalidFilterError } from '../utils/errors.js';
import { parseUsuariFilters } from '../services/usuariFilters.service.js';

// El cursor és el número de soci de l'últim usuari de la pàgina anterior.
const CURSOR_REGEX = /^\S{1,64}$/;

export class UsuariController {
    private service: UsuariService;

    constructor() {
        this.service = new UsuariService();
    }

    // Registra un usuari nou. La creació, l'assignació de categoria i les dades
    // del tutor es fan en una sola transacció al servei.
    async registrar(req: AuthenticatedRequest, res: Response): Promise<void> {
        try {
            const dto = req.body as RegistrarUsuariDTO;

            const usuariDto = await this.service.registrarUsuari(dto);

            res.status(201).json({
                message: 'Pre-registre creat correctament a PostgreSQL. L\'usuari podrà accedir amb Google.',
                usuari: usuariDto,
            });
        } catch (error: any) {
            res.status(400).json({ message: error.message });
        }
    }


    async update(req: AuthenticatedRequest, res: Response): Promise<void> {
        try {
            const id = getRouteParam(req.params.id);
            const dto = req.body as UpdateUsuariDTO;

            if (!id) {
                res.status(400).json({ message: "L'identificador d'usuari és obligatori." });
                return;
            }

            if (Object.keys(dto).length === 0) {
                res.status(400).json({ message: 'Cal indicar almenys un camp per actualitzar.' });
                return;
            }

            const usuariDto = await this.service.actualitzarUsuari(id, dto);
            
            res.status(200).json({
                message: 'Usuari actualitzat correctament',
                usuari: usuariDto
            });
        } catch (error: any) {
            res.status(400).json({ message: error.message });
        }
    }

    async getById(req: AuthenticatedRequest, res: Response): Promise<void> {
        try {
            const userId = getRouteParam(req.params.id);

            if (!userId) {
                res.status(400).json({ message: "L'identificador d'usuari és obligatori." });
                return;
            }

            const usuariDto = await this.service.obtenirUsuariPerId(userId);
            res.status(200).json(usuariDto);
        } catch (error: any) {
            res.status(404).json({ message: error.message });
        }
    }

    async getByFirebaseUid(req: AuthenticatedRequest, res: Response): Promise<void> {
        try {
            const firebaseUid = getRouteParam(req.params.firebaseUid);

            if (!firebaseUid) {
                res.status(400).json({ message: 'El firebaseUid és obligatori.' });
                return;
            }

            const usuariDto = await this.service.obtenirUsuariPerFirebaseId(firebaseUid);
            res.status(200).json(usuariDto);
        } catch (error: any) {
            res.status(404).json({ message: error.message });
        }
    }

    async getCurrent(req: AuthenticatedRequest, res: Response): Promise<void> {
        try {
            const firebaseUid = req.user?.uid;

            if (!firebaseUid) {
                res.status(401).json({ message: 'Usuari no autenticat.' });
                return;
            }

            const usuariDto = await this.service.obtenirUsuariAutenticat(firebaseUid);
            res.status(200).json(usuariDto);
        } catch (error: any) {
            res.status(404).json({ message: error.message });
        }
    }

    async getAll(req: AuthenticatedRequest, res: Response): Promise<void> {
        try {
            const usuaris = await this.service.obtenirTotsElsUsuaris();
            res.status(200).json(usuaris);
        } catch (error: any) {
            res.status(500).json({ message: error.message });
        }
    }

    async getAllPaginated(req: AuthenticatedRequest, res: Response): Promise<void> {
        try {
            const limit = parseLimitQuery(getQueryParam(req.query.limit));
            const cursor = parseCursorQuery(getQueryParam(req.query.cursor), CURSOR_REGEX);
            const filters = parseUsuariFilters(req.query as Record<string, unknown>);

            const result = await this.service.obtenirUsuarisPaginats({ limit, cursor, filters });
            res.status(200).json(result);
        } catch (error: unknown) {
            if (error instanceof InvalidCursorError || error instanceof InvalidFilterError) {
                res.status(400).json({ message: error.message });
                return;
            }

            const message = error instanceof Error
                ? error.message
                : "S'ha produït un error en obtenir els usuaris.";
            res.status(500).json({ message });
        }
    }

    async setEntrenador(req: AuthenticatedRequest, res: Response): Promise<void> {
        try {
            const id = getRouteParam(req.params.id);
            if (!id) {
                res.status(400).json({ message: "L'identificador d'usuari és obligatori." });
                return;
            }

            res.status(200).json(await this.service.setEntrenador(id, true));
        } catch (error: any) {
            res.status(400).json({ message: error.message });
        }
    }

    async unsetEntrenador(req: AuthenticatedRequest, res: Response): Promise<void> {
        try {
            const id = getRouteParam(req.params.id);
            if (!id) {
                res.status(400).json({ message: "L'identificador d'usuari és obligatori." });
                return;
            }

            res.status(200).json(await this.service.setEntrenador(id, false));
        } catch (error: any) {
            res.status(400).json({ message: error.message });
        }
    }

    async setFamiliar(req: AuthenticatedRequest, res: Response): Promise<void> {
        try {
            const familiarId = getRouteParam(req.params.id);
            if (!familiarId) {
                res.status(400).json({ message: "L'identificador de l'usuari familiar és obligatori." });
                return;
            }

            res.status(200).json(await this.service.setFamiliar(
                familiarId,
                req.body as SetFamiliarDTO,
            ));
        } catch (error: any) {
            res.status(400).json({ message: error.message });
        }
    }

    async delete(req: AuthenticatedRequest, res: Response): Promise<void> {
        try {
            const id = getRouteParam(req.params.id);

            if (!id) {
                res.status(400).json({ message: "L'identificador d'usuari és obligatori." });
                return;
            }

            const result = await this.service.eliminarUsuari(id, req.user?.admin === true);
            res.status(200).json(result);
        } catch (error: any) {
            res.status(400).json({ message: error.message });
        }
    }
}
