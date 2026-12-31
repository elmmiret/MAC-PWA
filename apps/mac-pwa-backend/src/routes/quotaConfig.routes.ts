import { type RequestHandler, Router } from 'express';
import { QuotaConfigController } from '../controllers/quotaConfig.controller.js';
import { isAdmin, verifyFirebaseToken } from '../middlewares/auth.middleware.js';

const router = Router();
const controller = new QuotaConfigController();
const adminOnly: RequestHandler[] = [verifyFirebaseToken, isAdmin];

/**
 * @swagger
 * /api/quotaConfigs/create:
 *   post:
 *     summary: Crea una QuotaConfig
 *     tags: [QuotaConfig]
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/CreateQuotaConfigDTO' }
 *     responses:
 *       201: { description: QuotaConfig creada }
 */
router.post('/create', ...adminOnly, (req, res) => controller.create(req, res));

/**
 * @swagger
 * /api/quotaConfigs:
 *   get:
 *     summary: Obté totes les QuotaConfig
 *     tags: [QuotaConfig]
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200:
 *         description: Llista de QuotaConfig
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items: { $ref: '#/components/schemas/QuotaConfigResponseDTO' }
 */
router.get('/', ...adminOnly, (req, res) => controller.getAll(req, res));

/**
 * @swagger
 * /api/quotaConfigs/paginated:
 *   get:
 *     summary: Obté les QuotaConfig de manera paginada i filtrada
 *     description: >
 *       Retorna una pàgina de QuotaConfig per carregar-les progressivament amb scroll.
 *       La resposta inclou el cursor de la pàgina següent per continuar la càrrega
 *       sense tornar a demanar les quotes ja carregades.
 *     tags: [QuotaConfig]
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
 *         description: Nombre màxim de QuotaConfig per pàgina
 *       - in: query
 *         name: cursor
 *         required: false
 *         schema:
 *           type: string
 *         description: >
 *           Cursor de la pàgina anterior (nextCursor de la resposta anterior).
 *           Si s'omet, es retorna la primera pàgina.
 *       - in: query
 *         name: activa
 *         required: false
 *         schema:
 *           type: string
 *           enum: [actives, inactives, all]
 *         description: Filtra per estat (per defecte, sense filtre)
 *       - in: query
 *         name: categoriaId
 *         required: false
 *         schema:
 *           type: string
 *           format: uuid
 *         description: Només quotes de la categoria indicada
 *       - in: query
 *         name: tipus
 *         required: false
 *         schema:
 *           type: string
 *           enum: [LLICENCIA, ACTIVITAT, COMPETICIO, SOCI]
 *         description: Només quotes del tipus indicat
 *       - in: query
 *         name: nom
 *         required: false
 *         schema:
 *           type: string
 *         description: >
 *           Text buscat dins del nom de la quota. És una coincidència parcial
 *           (no cal que coincideixi el nom sencer) i no distingeix de majúscules.
 *       - in: query
 *         name: temporada
 *         required: false
 *         schema:
 *           type: string
 *           example: "2024-2025"
 *         description: Només quotes que apliquen aquesta temporada (AAAA-AAAA)
 *       - in: query
 *         name: preuMinim
 *         required: false
 *         schema:
 *           type: number
 *         description: Només quotes amb preu base igual o superior
 *     responses:
 *       200:
 *         description: Pàgina de QuotaConfig en format PaginatedQuotaConfigsResponseDTO
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/PaginatedQuotaConfigsResponseDTO'
 *       400:
 *         description: El paràmetre limit, cursor o algun filtre no és vàlid
 *       403:
 *         description: Es requereixen permisos d'administrador
 */
router.get('/paginated', ...adminOnly, (req, res) => controller.getAllPaginated(req, res));

/**
 * @swagger
 * /api/quotaConfigs/delete:
 *   delete:
 *     summary: Elimina varies QuotaConfig sense pagaments relacionats
 *     tags: [QuotaConfig]
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/DeleteQuotaConfigsDTO' }
 *     responses:
 *       204: { description: QuotaConfig eliminadas }
 *       409:
 *         description: Alguna QuotaConfig té pagaments relacionats i no se n'elimina cap
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message: { type: string }
 *                 quotaConfigIds:
 *                   type: array
 *                   items: { type: string }
 */
router.delete('/delete', ...adminOnly, (req, res) => controller.deleteMany(req, res));

/**
 * @swagger
 * /api/quotaConfigs/edit/{id}:
 *   patch:
 *     summary: Edita el nom i la seqüència de pagament d'una QuotaConfig
 *     description: >
 *       Es pot canviar el nom de la quota i la seqüència de pagament per defecte
 *       dels seus rebuts (RCUR, OOFF, FRST o FNAL), que és el camp SeqTp del
 *       fitxer SEPA.
 *     tags: [QuotaConfig]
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
 *           schema: { $ref: '#/components/schemas/UpdateQuotaConfigDTO' }
 *     responses:
 *       200: { description: QuotaConfig actualitzada }
 */
router.patch('/edit/:id', ...adminOnly, (req, res) => controller.update(req, res));

/**
 * @swagger
 * /api/quotaConfigs/addTemporades/{id}:
 *   patch:
 *     summary: Afegeix temporades a una QuotaConfig
 *     tags: [QuotaConfig]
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
 *           schema: { $ref: '#/components/schemas/AddTemporadesQuotaConfigDTO' }
 *     responses:
 *       200: { description: Temporades afegides correctament }
 */
router.patch('/addTemporades/:id', ...adminOnly, (req, res) => controller.addTemporades(req, res));

/**
 * @swagger
 * /api/quotaConfigs/removeTemporades/{id}:
 *   patch:
 *     summary: Elimina temporades d'una QuotaConfig
 *     tags: [QuotaConfig]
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
 *           schema: { $ref: '#/components/schemas/RemoveTemporadesQuotaConfigDTO' }
 *     responses:
 *       200: { description: Temporades eliminades parcialment o totalment }
 */
router.patch('/removeTemporades/:id', ...adminOnly, (req, res) => controller.removeTemporades(req, res));

/**
 * @swagger
 * /api/quotaConfigs/activate/{id}:
 *   patch:
 *     summary: Activa una QuotaConfig i desactiva l'altra del mateix tipus i categoria
 *     description: >
 *       Retorna la QuotaConfig activada i la llista de QuotaConfig que s'han desactivat
 *       (mateix tipus i categoria), perquè el client actualitzi la llista al moment.
 *     tags: [QuotaConfig]
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: QuotaConfig activada i QuotaConfig desactivades
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [quotaConfig, deactivated]
 *               properties:
 *                 quotaConfig: { $ref: '#/components/schemas/QuotaConfigResponseDTO' }
 *                 deactivated:
 *                   type: array
 *                   items: { $ref: '#/components/schemas/QuotaConfigResponseDTO' }
 */
router.patch('/activate/:id', ...adminOnly, (req, res) => controller.activate(req, res));

/**
 * @swagger
 * /api/quotaConfigs/deactivate/{id}:
 *   patch:
 *     summary: Desactiva una QuotaConfig
 *     tags: [QuotaConfig]
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200: { description: QuotaConfig desactivada correctament }
 */
router.patch('/deactivate/:id', ...adminOnly, (req, res) => controller.deactivate(req, res));

/**
 * @swagger
 * /api/quotaConfigs/byId/{id}:
 *   get:
 *     summary: Obté una QuotaConfig pel seu id
 *     tags: [QuotaConfig]
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200: { description: QuotaConfig trobada }
 */
router.get('/byId/:id', ...adminOnly, (req, res) => controller.getById(req, res));

/**
 * @swagger
 * /api/quotaConfigs/byName/{nom}:
 *   get:
 *     summary: Obté una QuotaConfig pel seu nom
 *     tags: [QuotaConfig]
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: nom
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200: { description: QuotaConfig trobada }
 */
router.get('/byName/:nom', ...adminOnly, (req, res) => controller.getByName(req, res));

/**
 * @swagger
 * /api/quotaConfigs/byType/{type}:
 *   get:
 *     summary: Obté les QuotaConfig d'un tipus
 *     tags: [QuotaConfig]
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: type
 *         required: true
 *         schema: { type: string, enum: [LLICENCIA, ACTIVITAT, COMPETICIO, SOCI] }
 *     responses:
 *       200: { description: Llista de QuotaConfig }
 */
router.get('/byType/:type', ...adminOnly, (req, res) => controller.getByType(req, res));

export default router;
