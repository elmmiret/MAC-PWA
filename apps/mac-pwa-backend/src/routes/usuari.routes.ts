import { Router } from 'express';
import { UsuariController } from '../controllers/usuari.controller.js';
import { isAdmin, verifyFirebaseToken } from '../middlewares/auth.middleware.js';

const router = Router();
const usuariController = new UsuariController();
const adminOnly = [verifyFirebaseToken, isAdmin];
const authenticated = [verifyFirebaseToken];

/**
 * @swagger
 * tags:
 *   name: Usuaris
 *   description: Gestió de perfils d'usuari
 */

/**
 * @swagger
 * /api/usuaris/register:
 *   post:
 *     summary: Registra un usuari nou
 *     description: >
 *       Crea el pre-registre de l'usuari a PostgreSQL, li assigna la categoria
 *       oficial segons l'any de naixement i desa les dades del tutor legal
 *       quan n'hi ha: si l'usuari és menor d'edat el tutor és obligatori, i
 *       també s'accepta quan l'administrador decideix que el titular del compte
 *       és el tutor legal (també per a un adult). En tots dos casos l'IBAN és
 *       el del tutor. L'usuari i la categoria es creen en una sola transacció.
 *     tags: [Usuaris]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/RegistrarUsuariDTO'
 *     responses:
 *       201:
 *         description: Usuari registrat correctament
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *                 usuari:
 *                   $ref: '#/components/schemas/UsuariResponseDTO'
 *       400:
 *         description: Dades invàlides o número de soci/correu duplicats
 */
router.post('/register', ...adminOnly, (req, res) => usuariController.registrar(req, res));

/**
 * @swagger
 * /api/usuaris/update/{id}:
 *   patch:
 *     summary: Actualitza les dades d'un usuari
 *     tags: [Usuaris]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: UUID intern de l'usuari a PostgreSQL
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/UpdateUsuariDTO'
 *     responses:
 *       200:
 *         description: Usuari actualitzat correctament
 *       403:
 *         description: Es requereixen permisos d'administrador
 */
router.patch('/update/:id', ...adminOnly, (req, res) => usuariController.update(req, res));

/**
 * @swagger
 * /api/usuaris/allUsuaris:
 *   get:
 *     summary: Obté tots els usuaris no administradors
 *     tags: [Usuaris]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Llista d'usuaris en format UsuariResponseDTO
 *       403:
 *         description: Es requereixen permisos d'administrador
 */
router.get('/allUsuaris', ...adminOnly, (req, res) => usuariController.getAll(req, res));

/**
 * @swagger
 * /api/usuaris/allUsuaris/paginated:
 *   get:
 *     summary: Obté els usuaris no administradors de manera paginada
 *     description: >
 *       Retorna una pàgina d'usuaris no administradors per carregar-los progressivament
 *       amb scroll. La resposta inclou el cursor de la pàgina següent per continuar la càrrega
 *       sense tornar a demanar els usuaris ja carregats.
 *     tags: [Usuaris]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: limit
 *         required: false
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 100
 *           default: 10
 *         description: Nombre màxim d'usuaris per pàgina
 *       - in: query
 *         name: cursor
 *         required: false
 *         schema:
 *           type: string
 *         description: >
 *           Cursor de la pàgina anterior (nextCursor de la resposta anterior).
 *           Si s'omet, es retorna la primera pàgina.
 *       - in: query
 *         name: categoriaId
 *         required: false
 *         schema:
 *           type: string
 *           format: uuid
 *         description: Només usuaris de la categoria indicada
 *       - in: query
 *         name: cerca
 *         required: false
 *         schema:
 *           type: string
 *           maxLength: 100
 *         description: >
 *           Text lliure. Totes les paraules han d'aparèixer al nom o als cognoms
 *           (cerca no sensible a majúscules i minúscules).
 *       - in: query
 *         name: numeroSoci
 *         required: false
 *         schema:
 *           type: string
 *           maxLength: 100
 *         description: >
 *           Número de soci exacte: tota la cadena ha de coincidir amb el número,
 *           de manera que «2» no retorna ni el «12» ni el «22».
 *           És un filtre apart del de cerca, perquè aquí no hi ha cap solapament.
 *       - in: query
 *         name: numeroSociCerca
 *         required: false
 *         schema:
 *           type: string
 *           maxLength: 100
 *         description: >
 *           Cerca parcial al número de soci: la cadena només ha d'aparèixer
 *           dins del número («1» troba el «1», el «11» i el «201»).
 *           És el filtre que fa servir l'administrador per triar un atleta.
 *       - in: query
 *         name: entrenador
 *         required: false
 *         schema:
 *           type: boolean
 *         description: >
 *           true només retorna entrenadors. Si s'omet o és false no es filtra per aquest camp.
 *       - in: query
 *         name: senseCategoria
 *         required: false
 *         schema:
 *           type: boolean
 *         description: >
 *           true només retorna usuaris sense categoria. Si s'omet o és false no es filtra per aquest camp.
 *       - in: query
 *         name: admin
 *         required: false
 *         schema:
 *           type: string
 *           enum: ['true', 'false', 'all']
 *         description: >
 *           Filtre d'administradors: «true» només els administradors, «false» només
 *           els que no ho són (per defecte) i «all» tots.
 *       - in: query
 *         name: dataInscripcioInici
 *         required: false
 *         schema:
 *           type: string
 *           format: date
 *         description: Data mínima d'inscripció (AAAA-MM-DD, inclosa)
 *       - in: query
 *         name: dataInscripcioFi
 *         required: false
 *         schema:
 *           type: string
 *           format: date
 *         description: Data màxima d'inscripció (AAAA-MM-DD, inclosa; no pot ser futura)
 *       - in: query
 *         name: dataBaixaInici
 *         required: false
 *         schema:
 *           type: string
 *           format: date
 *         description: Data mínima de baixa (AAAA-MM-DD, inclosa)
 *       - in: query
 *         name: dataBaixaFi
 *         required: false
 *         schema:
 *           type: string
 *           format: date
 *         description: Data màxima de baixa (AAAA-MM-DD, inclosa; no pot ser futura)
 *       - in: query
 *         name: dataAltaProvaInici
 *         required: false
 *         schema:
 *           type: string
 *           format: date
 *         description: Data mínima d'alta a la prova (AAAA-MM-DD, inclosa)
 *       - in: query
 *         name: dataAltaProvaFi
 *         required: false
 *         schema:
 *           type: string
 *           format: date
 *         description: Data màxima d'alta a la prova (AAAA-MM-DD, inclosa; no pot ser futura)
 *       - in: query
 *         name: dataNaixementInici
 *         required: false
 *         schema:
 *           type: string
 *           format: date
 *         description: Data mínima de naixement (AAAA-MM-DD, inclosa)
 *       - in: query
 *         name: dataNaixementFi
 *         required: false
 *         schema:
 *           type: string
 *           format: date
 *         description: Data màxima de naixement (AAAA-MM-DD, inclosa; no pot ser futura)
 *       - in: query
 *         name: email
 *         required: false
 *         schema:
 *           type: string
 *         description: Text buscat al correu principal de l'usuari
 *       - in: query
 *         name: metodePagamentDefecte
 *         required: false
 *         schema:
 *           type: string
 *           enum: [SEPA, EFECTIU, BIZUM, TRANSFERENCIA]
 *         description: Només els usuaris amb aquest mètode de pagament per defecte
 *     responses:
 *       200:
 *         description: Pàgina d'usuaris en format PaginatedUsuarisResponseDTO
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/PaginatedUsuarisResponseDTO'
 *       400:
 *         description: El paràmetre limit, cursor o algun filtre no és vàlid
 *       403:
 *         description: Es requereixen permisos d'administrador
 */
router.get('/allUsuaris/paginated', ...adminOnly, (req, res) => usuariController.getAllPaginated(req, res));

/**
 * @swagger
 * /api/usuaris/setEntrenador/{id}:
 *   patch:
 *     summary: Marca un usuari com a entrenador
 *     tags: [Usuaris]
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200: { description: Usuari marcat com a entrenador }
 */
router.patch('/setEntrenador/:id', ...adminOnly, (req, res) => usuariController.setEntrenador(req, res));

/**
 * @swagger
 * /api/usuaris/unsetEntrenador/{id}:
 *   patch:
 *     summary: Desmarca un usuari com a entrenador
 *     tags: [Usuaris]
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200: { description: Usuari desmarcat com a entrenador }
 */
router.patch('/unsetEntrenador/:id', ...adminOnly, (req, res) => usuariController.unsetEntrenador(req, res));

/**
 * @swagger
 * /api/usuaris/setFamiliar/{id}:
 *   patch:
 *     summary: Assigna un usuari familiar a diversos usuaris
 *     tags: [Usuaris]
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *         description: Usuari que serà el familiar comú
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [usuariIds]
 *             properties:
 *               usuariIds:
 *                 type: array
 *                 minItems: 1
 *                 items: { type: string }
 *     responses:
 *       200: { description: Familiar assignat correctament }
 *       400: { description: Relació circular o usuaris inexistents }
 */
router.patch('/setFamiliar/:id', ...adminOnly, (req, res) => usuariController.setFamiliar(req, res));

/**
 * @swagger
 * /api/usuaris/me:
 *   get:
 *     summary: Obté les dades de l'usuari autenticat
 *     tags: [Usuaris]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Retorna les dades de l'usuari autenticat sense camps interns
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/MeUsuariResponseDTO'
 *       401:
 *         description: Usuari no autenticat
 */
router.get('/me', ...authenticated, (req, res) => usuariController.getCurrent(req, res));

/**
 * @swagger
 * /api/usuaris/{id}:
 *   get:
 *     summary: Obté un usuari pel seu ID intern de PostgreSQL
 *     tags: [Usuaris]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: UUID intern de l'usuari a la base de dades
 *     responses:
 *       200:
 *         description: Retorna les dades de l'usuari en format DTO
 *       404:
 *         description: L'usuari no existeix
 */
router.get('/:id',  ...adminOnly, (req, res) => usuariController.getById(req, res));

/**
 * @swagger
 * /api/usuaris/firebase/{firebaseUid}:
 *   get:
 *     summary: Obté un usuari pel seu Firebase UID
 *     tags: [Usuaris]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: firebaseUid
 *         required: true
 *         schema:
 *           type: string
 *         description: UID de l'usuari a Firebase Authentication
 *     responses:
 *       200:
 *         description: Retorna l'usuari en format UsuariResponseDTO
 *       404:
 *         description: L'usuari no existeix
 */
router.get('/firebase/:firebaseUid',  ...adminOnly, (req, res) => usuariController.getByFirebaseUid(req, res));

/**
 * @swagger
 * /api/usuaris/{id}:
 *   delete:
 *     summary: Elimina un usuari. Només accessible per administradors
 *     tags: [Usuaris]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: UUID intern de l'usuari a la base de dades
 *     responses:
 *       200:
 *         description: Usuari eliminat correctament
 *       403:
 *         description: L'usuari no té permisos
 */
router.delete('/:id',  ...adminOnly, (req, res) => usuariController.delete(req, res));


export default router;
