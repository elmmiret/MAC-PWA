import { type RequestHandler, Router } from 'express';
import { AtletaRankingController } from '../controllers/atletaRanking.controller.js';
import { isAdmin, verifyFirebaseToken } from '../middlewares/auth.middleware.js';

const router = Router();
const controller = new AtletaRankingController();
const authenticated: RequestHandler[] = [verifyFirebaseToken];
const adminOnly: RequestHandler[] = [verifyFirebaseToken, isAdmin];

/**
 * @swagger
 * tags:
 *   name: AtletaRankings
 *   description: Gestió d'atletes dins de rankings
 */

/**
 * @swagger
 * /api/atletaRankings:
 *   post:
 *     summary: Afegeix un usuari a un ranking
 *     tags: [AtletaRankings]
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/CreateAtletaRankingDTO' }
 *     responses:
 *       201: { description: AtletaRanking creat }
 *       400: { description: Dades invàlides }
 */
router.post('/', ...adminOnly, (req, res) => controller.create(req, res));

/**
 * @swagger
 * /api/atletaRankings/paginated:
 *   get:
 *     summary: Obté els atletes d'un ranking de manera paginada i filtrada
 *     description: >
 *       Retorna una pàgina d'atletes d'un ranking per carregar-los progressivament
 *       amb scroll. L'ordre depèn del tipus de la prova del ranking: a les curses
 *       el millor temps és el primer i a la resta el millor resultat.
 *       El número de soci de l'atleta només s'envia als administradors: la resta
 *       d'usuaris del club només hi veuen el nom complet.
 *     tags: [AtletaRankings]
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: query
 *         name: rankingId
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *         description: Ranking dels atletes
 *       - in: query
 *         name: limit
 *         required: false
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 100
 *           default: 10
 *         description: Nombre màxim d'atletes per pàgina
 *       - in: query
 *         name: cursor
 *         required: false
 *         schema:
 *           type: string
 *         description: >
 *           Cursor de la pàgina anterior (nextCursor de la resposta anterior).
 *           Si s'omet, es retorna la primera pàgina.
 *       - in: query
 *         name: cerca
 *         required: false
 *         schema:
 *           type: string
 *         description: >
 *           Text buscat al nom complet de l'atleta. Totes les paraules han
 *           d'aparèixer al nom o als cognoms.
 *       - in: query
 *         name: localitat
 *         required: false
 *         schema:
 *           type: string
 *         description: Text buscat dins de la localitat de la marca
 *       - in: query
 *         name: dataMarcaInici
 *         required: false
 *         schema:
 *           type: string
 *           format: date
 *         description: Només atletes amb la marca a partir d'aquesta data
 *       - in: query
 *         name: dataMarcaFi
 *         required: false
 *         schema:
 *           type: string
 *           format: date
 *         description: Només atletes amb la marca fins a aquesta data
 *     responses:
 *       200:
 *         description: Pàgina d'atletes en format PaginatedAtletaRankingsResponseDTO
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/PaginatedAtletaRankingsResponseDTO'
 *       400:
 *         description: El paràmetre limit, cursor o algun filtre no és vàlid
 */
router.get('/paginated', ...authenticated, (req, res) => controller.getAllPaginated(req, res));

/**
 * @swagger
 * /api/atletaRankings/ranking/{rankingId}:
 *   get:
 *     summary: Llista els AtletaRanking d'un ranking
 *     tags: [AtletaRankings]
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: rankingId
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Llista d'AtletaRanking
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items: { $ref: '#/components/schemas/AtletaRankingResponseDTO' }
 *       400: { description: Error en la consulta }
 */
router.get('/ranking/:rankingId', ...adminOnly, (req, res) => controller.getByRankingId(req, res));

/**
 * @swagger
 * /api/atletaRankings/{id}:
 *   patch:
 *     summary: Edita un AtletaRanking
 *     tags: [AtletaRankings]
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
 *           schema: { $ref: '#/components/schemas/UpdateAtletaRankingDTO' }
 *     responses:
 *       200: { description: AtletaRanking actualitzat }
 *       400: { description: Dades invàlides }
 */
router.patch('/:id', ...adminOnly, (req, res) => controller.update(req, res));

/**
 * @swagger
 * /api/atletaRankings/{id}:
 *   delete:
 *     summary: Elimina un AtletaRanking
 *     tags: [AtletaRankings]
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       204: { description: AtletaRanking eliminat }
 *       400: { description: Error en l'eliminació }
 */
router.delete('/:id', ...adminOnly, (req, res) => controller.delete(req, res));

export default router;
