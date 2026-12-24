import { type RequestHandler, Router } from 'express';
import { ProvaController } from '../controllers/prova.controller.js';
import { isAdmin, verifyFirebaseToken } from '../middlewares/auth.middleware.js';

const router = Router();
const controller = new ProvaController();
const adminOnly: RequestHandler[] = [verifyFirebaseToken, isAdmin];

/**
 * @swagger
 * tags:
 *   name: Proves
 *   description: Gestió de proves
 */

/**
 * @swagger
 * /api/provas:
 *   get:
 *     summary: Llista totes les proves
 *     tags: [Proves]
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200:
 *         description: Llista de proves
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items: { $ref: '#/components/schemas/ProvaResponseDTO' }
 */
router.get('/', ...adminOnly, (req, res) => controller.getAll(req, res));

/**
 * @swagger
 * /api/provas/paginated:
 *   get:
 *     summary: Obté les proves de manera paginada i filtrada
 *     description: >
 *       Retorna una pàgina de proves per carregar-les progressivament amb scroll.
 *       La resposta inclou el cursor de la pàgina següent per continuar la càrrega
 *       sense tornar a demanar les proves ja carregades.
 *     tags: [Proves]
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: query
 *         name: limit
 *         required: false
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 100
 *           default: 10
 *         description: Nombre màxim de proves per pàgina
 *       - in: query
 *         name: cursor
 *         required: false
 *         schema:
 *           type: string
 *         description: >
 *           Cursor de la pàgina anterior (nextCursor de la resposta anterior).
 *           Si s'omet, es retorna la primera pàgina.
 *       - in: query
 *         name: nom
 *         required: false
 *         schema:
 *           type: string
 *         description: >
 *           Text buscat dins del nom de la prova. És una coincidència parcial
 *           (no cal que coincideixi el nom sencer) i no distingeix de majúscules.
 *       - in: query
 *         name: tipus
 *         required: false
 *         schema:
 *           type: string
 *           enum: [CURSES_PISTA, CURSES_FORA_PISTA, SALTS, LLANÇAMENTS, COMBINADES]
 *         description: Només proves del tipus indicat
 *     responses:
 *       200:
 *         description: Pàgina de proves en format PaginatedProvasResponseDTO
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/PaginatedProvasResponseDTO'
 *       400:
 *         description: El paràmetre limit, cursor o algun filtre no és vàlid
 *       403:
 *         description: Es requereixen permisos d'administrador
 */
router.get('/paginated', ...adminOnly, (req, res) => controller.getAllPaginated(req, res));

/**
 * @swagger
 * /api/provas:
 *   post:
 *     summary: Crea una nova prova
 *     tags: [Proves]
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/CreateProvaDTO' }
 *     responses:
 *       201: { description: Prova creada }
 *       400: { description: Dades invàlides }
 */
router.post('/', ...adminOnly, (req, res) => controller.create(req, res));

/**
 * @swagger
 * /api/provas:
 *   delete:
 *     summary: Elimina diverses proves
 *     tags: [Proves]
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/DeleteProvasDTO' }
 *     responses:
 *       204: { description: Proves eliminades }
 *       400: { description: Dades invàlides }
 */
router.delete('/', ...adminOnly, (req, res) => controller.deleteMany(req, res));

export default router;
