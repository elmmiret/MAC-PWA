import { type RequestHandler, Router } from 'express';
import { ConfiguracioClubController } from '../controllers/configuracioClub.controller.js';
import { isAdmin, verifyFirebaseToken } from '../middlewares/auth.middleware.js';

const router = Router();
const controller = new ConfiguracioClubController();
const adminOnly: RequestHandler[] = [verifyFirebaseToken, isAdmin];

/**
 * @swagger
 * /api/configuracioClub:
 *   get:
 *     summary: Obté la configuració SEPA del club (creditor)
 *     description: >
 *       El club és el creditor de les remeses: les dades d'aquest registre surten
 *       al fitxer XML (GrpHdr/InitgPty, PmtInf/Cdtr, CdtrAcct, CdtrAgt i UltmtCdtr).
 *       Retorna null si encara no s'ha configurat.
 *     tags: [Configuració]
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200:
 *         description: Configuració SEPA del club
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ConfiguracioClubResponseDTO'
 *       403:
 *         description: Es requereixen permisos d'administrador
 */
router.get('/', ...adminOnly, (req, res) => controller.get(req, res));

/**
 * @swagger
 * /api/configuracioClub/logotip:
 *   get:
 *     summary: Obté el logotip del club
 *     description: >
 *       El logotip es mostra al sidebar a tots els usuaris i a la pantalla
 *       d'inici de sessió, on encara no hi ha sessió: per això aquest
 *       endpoint és públic (a diferència de la resta de la configuració, que
 *       és el creditor SEPA del club i requereix permisos d'administrador).
 *     tags: [Configuració]
 *     responses:
 *       200:
 *         description: Logotip del club
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/LogotipClubResponseDTO'
 */
router.get('/logotip', (req, res) => controller.getLogotip(req, res));

/**
 * @swagger
 * /api/configuracioClub:
 *   put:
 *     summary: Crea o actualitza la configuració SEPA del club
 *     description: >
 *       L'IBAN es desa normalitzat (sense espais i en majúscules) i ha de ser
 *       vàlid (checksum MOD 97-10). El país ha de ser un codi ISO de dues lletres.
 *     tags: [Configuració]
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/UpdateConfiguracioClubDTO' }
 *     responses:
 *       200:
 *         description: Configuració SEPA del club desada
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ConfiguracioClubResponseDTO'
 *       400: { description: Algun camp és invàlid }
 *       403:
 *         description: Es requereixen permisos d'administrador
 */
router.put('/', ...adminOnly, (req, res) => controller.update(req, res));

export default router;
