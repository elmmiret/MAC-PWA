import { type RequestHandler, Router } from 'express';
import { RankingController } from '../controllers/ranking.controller.js';
import { isAdmin, verifyFirebaseToken } from '../middlewares/auth.middleware.js';

const router = Router();
const controller = new RankingController();
const authenticated: RequestHandler[] = [verifyFirebaseToken];
const adminOnly: RequestHandler[] = [verifyFirebaseToken, isAdmin];

/**
 * @swagger
 * tags:
 *   name: Rankings
 *   description: Gestió de rankings
 */

/**
 * @swagger
 * /api/rankings:
 *   get:
 *     summary: Obté tots els rankings
 *     tags: [Rankings]
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200:
 *         description: Llista de rankings
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items: { $ref: '#/components/schemas/RankingResponseDTO' }
 */
router.get('/', ...authenticated, (req, res) => controller.getAll(req, res));

/**
 * @swagger
 * /api/rankings:
 *   post:
 *     summary: Crea un nou ranking
 *     tags: [Rankings]
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/CreateRankingDTO' }
 *     responses:
 *       201: { description: Ranking creat }
 *       400: { description: Dades invàlides }
 */
router.post('/', ...adminOnly, (req, res) => controller.create(req, res));

/**
 * @swagger
 * /api/rankings/paginated:
 *   get:
 *     summary: Obté els rankings de manera paginada i filtrada
 *     description: >
 *       Retorna una pàgina de rankings per carregar-los progressivament amb scroll.
 *       La resposta inclou el cursor de la pàgina següent per continuar la càrrega
 *       sense tornar a demanar els rankings ja carregats.
 *     tags: [Rankings]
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
 *         description: Nombre màxim de rankings per pàgina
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
 *           Text buscat dins del nom del ranking. És una coincidència parcial
 *           (no cal que coincideixi el nom sencer) i no distingeix de majúscules.
 *       - in: query
 *         name: categoriaId
 *         required: false
 *         schema:
 *           type: string
 *           format: uuid
 *         description: Només rankings de la categoria indicada
 *       - in: query
 *         name: sexe
 *         required: false
 *         schema:
 *           type: string
 *           enum: [M, F]
 *         description: Només rankings del sexe indicat
 *       - in: query
 *         name: tipus
 *         required: false
 *         schema:
 *           type: string
 *           enum: [CURSES_PISTA, CURSES_FORA_PISTA, SALTS, LLANÇAMENTS, COMBINADES]
 *         description: Només rankings del tipus de prova indicat
 *     responses:
 *       200:
 *         description: Pàgina de rankings en format PaginatedRankingsResponseDTO
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/PaginatedRankingsResponseDTO'
 *       400:
 *         description: El paràmetre limit, cursor o algun filtre no és vàlid
 */
router.get('/paginated', ...authenticated, (req, res) => controller.getAllPaginated(req, res));

/**
 * @swagger
 * /api/rankings/{id}:
 *   get:
 *     summary: Obté un ranking pel seu id
 *     tags: [Rankings]
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Ranking trobat
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/RankingResponseDTO' }
 *       404: { description: Ranking no trobat }
 */
router.get('/:id', ...adminOnly, (req, res) => controller.getById(req, res));

/**
 * @swagger
 * /api/rankings/{id}:
 *   patch:
 *     summary: Edita el nom d'un ranking
 *     tags: [Rankings]
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/UpdateRankingDTO' }
 *     responses:
 *       200: { description: Ranking actualitzat }
 *       400: { description: Dades invàlides }
 */
router.patch('/:id', ...adminOnly, (req, res) => controller.update(req, res));

/**
 * @swagger
 * /api/rankings/{id}:
 *   delete:
 *     summary: Elimina un ranking i els seus AtletaRanking associats
 *     tags: [Rankings]
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       204: { description: Ranking eliminat }
 *       400: { description: Error en l'eliminació }
 */
router.delete('/:id', ...adminOnly, (req, res) => controller.delete(req, res));

export default router;
