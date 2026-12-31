import { type NextFunction, type Request, type RequestHandler, type Response, Router } from 'express';
import multer from 'multer';
import { ImatgeController } from '../controllers/imatge.controller.js';
import { isAdmin, verifyFirebaseToken } from '../middlewares/auth.middleware.js';
import { MIDA_MAXIMA_IMATGE, TIPUS_IMATGE_ADMESOS } from '../services/imidges.service.js';

const router = Router();
const controller = new ImatgeController();
const adminOnly: RequestHandler[] = [verifyFirebaseToken, isAdmin];

// Mida màxima en megabytes (per al missatge d'error).
const MIDA_MAXIMA_MB = Math.floor(MIDA_MAXIMA_IMATGE / (1024 * 1024));

/**
 * Les imatges es reben en memòria i es pugen al Storage de Firebase
 * immediatament: el fitxer no queda mai al servidor.
 */
const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MIDA_MAXIMA_IMATGE },
    fileFilter: (_req, file, callback) => {
        if (!TIPUS_IMATGE_ADMESOS[file.mimetype]) {
            callback(new Error('El fitxer ha de ser una imatge JPEG, PNG o WebP.'));
            return;
        }

        callback(null, true);
    },
});

/**
 * Middleware de pujada.
 *
 * Multer avisa amb un error propi quan el fitxer és massa gran o el tipus no
 * és admès. Es captura aquí per respondre amb un 400 en JSON, en lloc de
 * deixar que Express mostri la seva pàgina d'error per defecte.
 */
function pujarImatge(req: Request, res: Response, next: NextFunction): void {
    upload.single('file')(req, res, (error: unknown) => {
        if (error instanceof multer.MulterError) {
            const message = error.code === 'LIMIT_FILE_SIZE'
                ? `La imatge no pot tenir més de ${MIDA_MAXIMA_MB} MB.`
                : 'No s’ha pogut processar el fitxer.';

            res.status(400).json({ message });
            return;
        }

        if (error) {
            res.status(400).json({
                message: error instanceof Error ? error.message : 'No s’ha pogut processar el fitxer.',
            });
            return;
        }

        next();
    });
}

/**
 * @swagger
 * tags:
 *   name: Imatges
 *   description: Pujada i esborrat d'imatges al Storage de Firebase
 */

/**
 * @swagger
 * /api/imatges:
 *   post:
 *     summary: Puja una imatge al Storage de Firebase
 *     description: >
 *       El fitxer es rep en memòria i es puja al bucket de Firebase Storage. Els
 *       tipus admesos són JPEG, PNG i WebP, i la mida màxima és de 5 MB. La
 *       carpeta només pot ser «noticies» (per defecte) o «club».
 *     tags: [Imatges]
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               file:
 *                 type: string
 *                 format: binary
 *                 description: La imatge
 *               carpeta:
 *                 type: string
 *                 enum: [noticies, club]
 *                 description: Carpeta del bucket on es puja la imatge
 *     responses:
 *       201:
 *         description: Imatge pujada
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ImatgeResponseDTO'
 *       400: { description: El fitxer no és vàlid }
 *       403: { description: Es requereixen permisos d'administrador }
 */
router.post('/', ...adminOnly, pujarImatge, (req, res) => controller.upload(req, res));

/**
 * @swagger
 * /api/imatges:
 *   delete:
 *     summary: Esborra una imatge del Storage de Firebase
 *     tags: [Imatges]
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               path:
 *                 type: string
 *                 description: Camí de l'objecte dins del bucket
 *     responses:
 *       204: { description: Imatge esborrada }
 *       400: { description: El camí no és vàlid }
 *       403: { description: Es requereixen permisos d'administrador }
 */
router.delete('/', ...adminOnly, (req, res) => controller.delete(req, res));

export default router;
