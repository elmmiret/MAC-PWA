import { type RequestHandler, Router } from 'express';
import { NoticiaController } from '../controllers/noticia.controller.js';
import { isAdmin, verifyFirebaseToken } from '../middlewares/auth.middleware.js';

const router = Router();
const controller = new NoticiaController();
const adminOnly: RequestHandler[] = [verifyFirebaseToken, isAdmin];
// Tots els usuaris autenticats poden llegir les notícies.
const autenticat: RequestHandler[] = [verifyFirebaseToken];

/**
 * @swagger
 * tags:
 *   name: Notícies
 *   description: Notícies del club
 */

/**
 * @swagger
 * /api/noticies/paginated:
 *   get:
 *     summary: Obté les notícies de manera paginada i filtrada
 *     description: >
 *       Retorna una pàgina de notícies per carregar-les progressivament amb scroll.
 *       L'ordre és del més recent al més antic. La resposta inclou el cursor de la
 *       pàgina següent per continuar la càrrega sense tornar a demanar les notícies
 *       ja carregades.
 *     tags: [Notícies]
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
 *         description: Nombre màxim de notícies per pàgina
 *       - in: query
 *         name: cursor
 *         required: false
 *         schema:
 *           type: string
 *         description: >
 *           Cursor de la pàgina anterior (nextCursor de la resposta anterior).
 *           Si s'omet, es retorna la primera pàgina.
 *       - in: query
 *         name: dataInici
 *         required: false
 *         schema:
 *           type: string
 *           example: '2026-01-01'
 *         description: Inclusió del rang de dates de la notícia (AAAA-MM-DD)
 *       - in: query
 *         name: dataFi
 *         required: false
 *         schema:
 *           type: string
 *           example: '2026-12-31'
 *         description: Fi del rang de dates de la notícia (AAAA-MM-DD)
 *     responses:
 *       200:
 *         description: Pàgina de notícies en format PaginatedNoticiesResponseDTO
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/PaginatedNoticiesResponseDTO'
 *       400:
 *         description: El paràmetre limit, cursor o algun filtre no és vàlid
 */
router.get('/paginated', ...autenticat, (req, res) => controller.getAllPaginated(req, res));

/**
 * @swagger
 * /api/noticies:
 *   post:
 *     summary: Crea una notícia
 *     tags: [Notícies]
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/CreateNoticiaDTO' }
 *     responses:
 *       201:
 *         description: Notícia creada
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/NoticiaResponseDTO'
 *       400: { description: Dades invàlides }
 *       403: { description: Es requereixen permisos d'administrador }
 */
router.post('/', ...adminOnly, (req, res) => controller.create(req, res));

/**
 * @swagger
 * /api/noticies/{id}:
 *   get:
 *     summary: Obté una notícia (amb el text i les imatges)
 *     tags: [Notícies]
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: La notícia
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/NoticiaResponseDTO'
 *       404: { description: La notícia no existeix }
 */
router.get('/:id', ...autenticat, (req, res) => controller.getById(req, res));

/**
 * @swagger
 * /api/noticies/{id}:
 *   patch:
 *     summary: Actualitza una notícia
 *     tags: [Notícies]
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
 *           schema: { $ref: '#/components/schemas/UpdateNoticiaDTO' }
 *     responses:
 *       200:
 *         description: Notícia desada
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/NoticiaResponseDTO'
 *       400: { description: Dades invàlides }
 *       403: { description: Es requereixen permisos d'administrador }
 *       404: { description: La notícia no existeix }
 */
router.patch('/:id', ...adminOnly, (req, res) => controller.update(req, res));

/**
 * @swagger
 * /api/noticies/{id}:
 *   delete:
 *     summary: Esborra una notícia
 *     tags: [Notícies]
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       204: { description: Notícia esborrada }
 *       403: { description: Es requereixen permisos d'administrador }
 *       404: { description: La notícia no existeix }
 */
router.delete('/:id', ...adminOnly, (req, res) => controller.delete(req, res));

export default router;
