import { type RequestHandler, Router } from 'express';
import { RemesaController } from '../controllers/remesa.controller.js';
import { isAdmin, verifyFirebaseToken } from '../middlewares/auth.middleware.js';

const router = Router();
const controller = new RemesaController();
const adminOnly: RequestHandler[] = [verifyFirebaseToken, isAdmin];

/**
 * @swagger
 * /api/remeses/preview:
 *   post:
 *     summary: Previsualitza els rebuts d'una remesa SEPA
 *     description: >
 *       No crea res: indica quins rebuts poden entrar a la remesa, quins queden
 *       fora i el motiu exacte de cada exclusió (IBAN invàlid, falta el DNI/NIE del
 *       titular, falta el mandat, data de signatura futura, etc.).
 *       Si no s'envien ids concrets, es consideren tots els rebuts pendents i
 *       amb mètode SEPA; si se n'envien, es retornen tal qual perquè l'administrador
 *       vegi per què no hi podem entrar.
 *     tags: [Remeses]
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/RemesaFiltresDTO' }
 *     responses:
 *       200:
 *         description: Previsualització en format RemesaPreviewResponseDTO
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/RemesaPreviewResponseDTO'
 *       400: { description: Filtres invàlids }
 */
router.post('/preview', ...adminOnly, (req, res) => controller.preview(req, res));

/**
 * @swagger
 * /api/remeses:
 *   post:
 *     summary: Crea una remesa SEPA
 *     description: >
 *       Crea la remesa i hi mou els rebuts elegibles dins d'una transacció: o es
 *       crea tota la remesa amb els seus rebuts, o no es crea res. Els rebuts
 *       passen a l'estat EN_REMESA. El fitxer XML es genera a partir de les
 *       dades desades (vegeu GET /api/remeses/{id}/xml).
 *     tags: [Remeses]
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/CreateRemesaDTO' }
 *     responses:
 *       201:
 *         description: Remesa creada en format RemesaResponseDTO
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/RemesaResponseDTO'
 *       400: { description: Dades invàlids, no hi ha rebuts elegibles o falta la configuració SEPA del club }
 */
router.post('/', ...adminOnly, (req, res) => controller.create(req, res));

/**
 * @swagger
 * /api/remeses/paginated:
 *   get:
 *     summary: Obté les remeses de manera paginada i filtrada
 *     description: >
 *       Retorna una pàgina de remeses per carregar-les progressivament amb scroll.
 *       La resposta inclou el cursor de la pàgina següent per continuar la càrrega
 *       sense tornar a demanar les remeses ja carregades.
 *     tags: [Remeses]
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
 *         description: Nombre màxim de remeses per pàgina
 *       - in: query
 *         name: cursor
 *         required: false
 *         schema:
 *           type: string
 *         description: Cursor de la pàgina anterior (nextCursor de la resposta anterior)
 *       - in: query
 *         name: cerca
 *         required: false
 *         schema:
 *           type: string
 *         description: Text buscat al nom de la remesa o al seu identificador de missatge
 *       - in: query
 *         name: estat
 *         required: false
 *         schema:
 *           type: string
 *           enum: [GENERADA, ENVIADA, CONCILIADA, ANULLADA]
 *         description: Només les remeses amb l'estat indicat
 *       - in: query
 *         name: dataCobramentInici
 *         required: false
 *         schema:
 *           type: string
 *           example: "2026-12-01"
 *         description: Només remeses amb data de cobrament a partir d'aquesta data (AAAA-MM-DD)
 *       - in: query
 *         name: dataCobramentFi
 *         required: false
 *         schema:
 *           type: string
 *           example: "2026-12-31"
 *         description: Només remeses amb data de cobrament fins aquesta data (AAAA-MM-DD)
 *       - in: query
 *         name: createdAtInici
 *         required: false
 *         schema:
 *           type: string
 *           example: "2026-01-01"
 *         description: Només remeses creades a partir d'aquesta data (AAAA-MM-DD)
 *       - in: query
 *         name: createdAtFi
 *         required: false
 *         schema:
 *           type: string
 *           example: "2026-12-31"
 *         description: Només remeses creades fins aquesta data (AAAA-MM-DD)
 *       - in: query
 *         name: enviatElInici
 *         required: false
 *         schema:
 *           type: string
 *           example: "2026-01-01"
 *         description: Només remeses enviades al banc a partir d'aquesta data (AAAA-MM-DD)
 *       - in: query
 *         name: enviatElFi
 *         required: false
 *         schema:
 *           type: string
 *           example: "2026-12-31"
 *         description: Només remeses enviades al banc fins aquesta data (AAAA-MM-DD)
 *     responses:
 *       200:
 *         description: Pàgina de remeses en format PaginatedRemesesResponseDTO
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/PaginatedRemesesResponseDTO'
 *       400:
 *         description: El paràmetre limit, cursor o algun filtre no és vàlid
 *       403:
 *         description: Es requereixen permisos d'administrador
 */
router.get('/paginated', ...adminOnly, (req, res) => controller.getAllPaginated(req, res));

/**
 * @swagger
 * /api/remeses/{id}/xml:
 *   get:
 *     summary: Descarrega el fitxer XML de la remesa (pain.008.001.02)
 *     description: >
 *       El fitxer es genera a partir de les dades desades, de manera que el que
 *       s'envia al banc i el que es torna a descarregar són sempre el mateix.
 *     tags: [Remeses]
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Fitxer XML de la remesa
 *         content:
 *           application/xml:
 *             schema: { type: string }
 *       400: { description: Falta la configuració SEPA del club }
 *       404: { description: La remesa no existeix }
 */
router.get('/:id/xml', ...adminOnly, (req, res) => controller.getXml(req, res));

/**
 * @swagger
 * /api/remeses/{id}/marcar-enviada:
 *   patch:
 *     summary: Marca la remesa com a enviada al banc
 *     description: >
 *       Només es pot marcar com a enviada una remesa que encara no s'ha enviat.
 *       Els rebuts no canvien d'estat: continuen en EN_REMESA fins que la remesa
 *       es concilia.
 *     tags: [Remeses]
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Remesa actualitzada en format RemesaResponseDTO
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/RemesaResponseDTO'
 *       400: { description: La remesa no es pot marcar com a enviada }
 *       404: { description: La remesa no existeix }
 */
router.patch('/:id/marcar-enviada', ...adminOnly, (req, res) => controller.marcarEnviada(req, res));

/**
 * @swagger
 * /api/remeses/{id}/anullar:
 *   post:
 *     summary: Anul·la la remesa i allibera els rebuts
 *     description: >
 *       Els rebuts de la remesa tornen a l'estat PENDENT i es deslliguen, de manera
 *       que es poden tornar a facturar en una altra remesa. Una remesa conciliada
 *       no es pot anul·lar.
 *     tags: [Remeses]
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Remesa anul·lada en format RemesaResponseDTO
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/RemesaResponseDTO'
 *       400: { description: La remesa no es pot anul·lar }
 *       404: { description: La remesa no existeix }
 */
router.post('/:id/anullar', ...adminOnly, (req, res) => controller.anular(req, res));

/**
 * @swagger
 * /api/remeses/{id}/conciliar:
 *   post:
 *     summary: Concilia la remesa amb el resultat del banc
 *     description: >
 *       Els rebuts que el banc ha retornat passen a RETORNAT (amb la data del retorn
 *       i el motiu) i la resta passen a PAGAT amb la data de pagament.
 *       Només es pot conciliar una remesa que ja s'ha enviat al banc.
 *     tags: [Remeses]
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
 *           schema: { $ref: '#/components/schemas/ConciliarRemesaDTO' }
 *     responses:
 *       200:
 *         description: Remesa conciliada amb el recompte de rebuts pagats i retornats
 *       400: { description: La remesa no es pot conciliar o algun rebut no li pertany }
 *       404: { description: La remesa no existeix }
 */
router.post('/:id/conciliar', ...adminOnly, (req, res) => controller.conciliar(req, res));

/**
 * @swagger
 * /api/remeses/{id}:
 *   get:
 *     summary: Obté el detall d'una remesa amb els seus rebuts
 *     tags: [Remeses]
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Remesa amb els rebuts en format RemesaDetallDTO
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/RemesaDetallDTO'
 *       404: { description: La remesa no existeix }
 */
router.get('/:id', ...adminOnly, (req, res) => controller.getById(req, res));

export default router;
