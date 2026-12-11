import { type RequestHandler, Router } from 'express';
import { PagamentController } from '../controllers/pagament.controller.js';
import { isAdmin, verifyFirebaseToken } from '../middlewares/auth.middleware.js';

const router = Router();
const controller = new PagamentController();
const adminOnly: RequestHandler[] = [verifyFirebaseToken, isAdmin];
const authenticated: RequestHandler[] = [verifyFirebaseToken];

/**
 * @swagger
 * /api/pagaments/preview/{type}:
 *   post:
 *     summary: Previsualitza la generació de pagaments per categories
 *     description: >
 *       No crea res: indica quines combinacions de tipus de quota i categoria no tenen
 *       cap quota config activa (i, per tant, no es poden facturar) i quants pagaments
 *       es crearien per cada categoria que sí que en té.
 *     tags: [Pagaments]
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: type
 *         required: true
 *         schema: { type: string, enum: [LLICENCIA, ACTIVITAT, COMPETICIO, SOCI] }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/CreatePagamentsByCategoriesDTO' }
 *     responses:
 *       200:
 *         description: Previsualització en format PagamentsPreviewResponseDTO
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/PagamentsPreviewResponseDTO'
 *       400: { description: Tipus de quota o categoria invàlids }
 */
router.post('/preview/:type', ...adminOnly, (req, res) => controller.previewByCategories(req, res));

/**
 * @swagger
 * /api/pagaments/byCategories/{type}:
 *   post:
 *     summary: Crea pagaments per cada usuari no administrador de les categories indicades
 *     description: >
 *       Es crea un pagament per a cada usuari de les categories indicades que no sigui
 *       administrador. L'estat d'admin només viu al claim `admin` de Firebase, de manera
 *       que els usuaris administradors es descarten i no generen cap pagament.
 *       Si alguna combinació de tipus i categoria no té quota config activa, no es crea
 *       res i la resposta (HTTP 400) inclou la llista completa de combinacions que falten.
 *     tags: [Pagaments]
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: type
 *         required: true
 *         schema: { type: string, enum: [LLICENCIA, ACTIVITAT, COMPETICIO, SOCI] }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/CreatePagamentsByCategoriesDTO' }
 *     responses:
 *       201: { description: Pagaments creats }
 *       400: { description: Dades invàlides o QuotaConfig activa absent }
 */
router.post('/byCategories/:type', ...adminOnly, (req, res) => controller.createByCategories(req, res));

/**
 * @swagger
 * /api/pagaments/paid:
 *   patch:
 *     summary: Marca com a PAGAT els pagaments indicats (només si estan PENDENTS)
 *     description: >
 *       Assigna la data actual al camp dataPagament de cada pagament, de manera que
 *       queda reflectit quan s'ha pagat. Tots els pagaments han d'estar en estat PENDENT:
 *       si n'hi ha algun que no, no es canvia cap i es respon amb HTTP 400.
 *     tags: [Pagaments]
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/UpdatePagamentsEstatDTO' }
 *     responses:
 *       200: { description: Pagaments actualitzats }
 *       400: { description: Algun pagament no existeix o no està en estat PENDENT }
 */
router.patch('/paid', ...adminOnly, (req, res) => controller.markPaid(req, res));

/**
 * @swagger
 * /api/pagaments/canceled:
 *   patch:
 *     summary: Marca com a CANCELAT els pagaments indicats (només si estan PENDENTS)
 *     description: >
 *       Un pagament cancel·lat no té data de pagament: només es canvia l'estat.
 *       Tots els pagaments han d'estar en estat PENDENT: si n'hi ha algun que no,
 *       no es canvia cap i es respon amb HTTP 400.
 *     tags: [Pagaments]
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/UpdatePagamentsEstatDTO' }
 *     responses:
 *       200: { description: Pagaments actualitzats }
 *       400: { description: Algun pagament no existeix o no està en estat PENDENT }
 */
router.patch('/canceled', ...adminOnly, (req, res) => controller.markCanceled(req, res));

/**
 * @swagger
 * /api/pagaments:
 *   delete:
 *     summary: Elimina els pagaments indicats
 *     description: >
 *       Es pot enviar una llista d'ids o bé uns filtres. Si s'envien filtres, com a mínim
 *       un ha de ser actiu: no es permet esborrar tota la taula sense filtrar-la.
 *     tags: [Pagaments]
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/DeletePagamentsDTO' }
 *     responses:
 *       200: { description: Pagaments eliminats }
 *       400: { description: No s'ha indicat cap pagament o no hi ha cap filtre actiu }
 */
router.delete('/', ...adminOnly, (req, res) => controller.deleteMany(req, res));

/**
 * @swagger
 * /api/pagaments/me:
 *   get:
 *     summary: Obté els pagaments de l'usuari autenticat
 *     tags: [Pagaments]
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200:
 *         description: Llista de pagaments de l'usuari autenticat
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 $ref: '#/components/schemas/MePagamentResponseDTO'
 *       401: { description: Usuari no autenticat }
 */
router.get('/me', ...authenticated, (req, res) => controller.getCurrent(req, res));

/**
 * @swagger
 * /api/pagaments/paginated:
 *   get:
 *     summary: Obté els pagaments de manera paginada i filtrada
 *     description: >
 *       Retorna una pàgina de pagaments per carregar-los progressivament amb scroll.
 *       La resposta inclou el cursor de la pàgina següent per continuar la càrrega
 *       sense tornar a demanar els pagaments ja carregats.
 *     tags: [Pagaments]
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
 *         description: Nombre màxim de pagaments per pàgina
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
 *           Text buscat al nom, cognoms i correu principal de l'usuari del pagament.
 *           Totes les paraules han d'aparèixer.
 *       - in: query
 *         name: categoriaId
 *         required: false
 *         schema:
 *           type: string
 *           format: uuid
 *         description: Només pagaments de la categoria de la quota config indicada
 *       - in: query
 *         name: tipus
 *         required: false
 *         schema:
 *           type: string
 *           enum: [LLICENCIA, ACTIVITAT, COMPETICIO, SOCI]
 *         description: Només pagaments del tipus de quota indicat
 *       - in: query
 *         name: estat
 *         required: false
 *         schema:
 *           type: string
 *           enum: [PENDENT, PAGAT, CANCELAT]
 *         description: Només pagaments amb l'estat indicat
 *       - in: query
 *         name: preuMinim
 *         required: false
 *         schema:
 *           type: number
 *         description: Només pagaments amb preu igual o superior
 *       - in: query
 *         name: preuMaxim
 *         required: false
 *         schema:
 *           type: number
 *         description: Només pagaments amb preu igual o inferior
 *       - in: query
 *         name: dataCreacioInici
 *         required: false
 *         schema:
 *           type: string
 *           example: "2026-01-01"
 *         description: Només pagaments creats a partir d'aquesta data (AAAA-MM-DD)
 *       - in: query
 *         name: dataCreacioFi
 *         required: false
 *         schema:
 *           type: string
 *           example: "2026-12-31"
 *         description: Només pagaments creats fins aquesta data (AAAA-MM-DD)
 *       - in: query
 *         name: dataPagamentInici
 *         required: false
 *         schema:
 *           type: string
 *           example: "2026-01-01"
 *         description: Només pagaments pagats a partir d'aquesta data (AAAA-MM-DD)
 *       - in: query
 *         name: dataPagamentFi
 *         required: false
 *         schema:
 *           type: string
 *           example: "2026-12-31"
 *         description: Només pagaments pagats fins aquesta data (AAAA-MM-DD)
 *       - in: query
 *         name: vencuts
 *         required: false
 *         schema:
 *           type: boolean
 *           example: "true"
 *         description: >
 *           Només pagaments el venciment dels quals ja ha passat (dataLimit anterior
 *           a l'inici del dia d'avui a la zona horaria de l'aplicació).
 *       - in: query
 *         name: usuariId
 *         required: false
 *         schema:
 *           type: string
 *           format: uuid
 *         description: Només els pagaments de l'usuari amb aquest id.
 *     responses:
 *       200:
 *         description: Pàgina de pagaments en format PaginatedPagamentsResponseDTO
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/PaginatedPagamentsResponseDTO'
 *       400:
 *         description: El paràmetre limit, cursor o algun filtre no és vàlid
 *       403:
 *         description: Es requereixen permisos d'administrador
 */
router.get('/paginated', ...adminOnly, (req, res) => controller.getAllPaginated(req, res));

/**
 * @swagger
 * /api/pagaments/{ususariId}:
 *   get:
 *     summary: Obté els pagaments d'un usuari amb la informació completa
 *     tags: [Pagaments]
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: ususariId
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200: { description: Llista de pagaments }
 */
router.get('/:ususariId', ...adminOnly, (req, res) => controller.getByUsuariId(req, res));

export default router;
