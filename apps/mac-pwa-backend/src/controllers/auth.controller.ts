import type { Request, Response } from 'express';
import { AuthService, InvalidTokenError } from '../services/auth.service.js';
import type { AuthenticatedRequest } from '../middlewares/auth.middleware.js';
import type { GoogleLoginDTO, SetAdminDTO } from 'shared';

export class AuthController {
    private service: AuthService;

    constructor() {
        this.service = new AuthService();
    }

    async google(req: Request<{}, {}, GoogleLoginDTO>, res: Response): Promise<void> {
        try {
            const { firebaseToken } = req.body;

            if (!firebaseToken) {
                res.status(400).json({ message: 'El firebaseToken és obligatori.' });
                return;
            }

            const usuari = await this.service.iniciarSessioGoogle({ firebaseToken });
            res.status(200).json(usuari);
        } catch (error: unknown) {
            const message = error instanceof Error ? error.message : 'Error d\'autenticació.';

            // Només un error de sessió és un 401 (el frontend tanca la sessió).
            // La resta són errors del servidor (base de dades, xarxa): un 500 no
            // ha de desconnectar l'usuari, sinó una recàrrega de la pàgina amb
            // el backend caigut el faria tornar a iniciar sessió.
            if (error instanceof InvalidTokenError) {
                res.status(401).json({ message });
                return;
            }

            res.status(500).json({ message });
        }
    }

    async logout(req: AuthenticatedRequest, res: Response): Promise<void> {
        try {
            const firebaseUid = req.user?.uid;

            if (!firebaseUid) {
                res.status(401).json({ message: 'Usuari no autenticat.' });
                return;
            }

            const result = await this.service.tancarSessio(firebaseUid);
            res.status(200).json(result);
        } catch (error: any) {
            res.status(400).json({ message: error.message });
        }
    }

    async setAdmin(req: AuthenticatedRequest, res: Response): Promise<void> {
        try {
            const dto = req.body as SetAdminDTO;

            if (!dto.firebaseUid) {
                res.status(400).json({ message: 'El firebaseUid és obligatori.' });
                return;
            }

            const message = await this.service.setAdmin(dto);
            res.status(200).json({ message });
        } catch (error: any) {
            res.status(400).json({ message: error.message });
        }
    }
}
