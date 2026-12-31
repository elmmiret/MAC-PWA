import { Router } from 'express';
import { AuthController } from '../controllers/auth.controller.js';
import { isAdmin, verifyFirebaseToken } from '../middlewares/auth.middleware.js';

const router = Router();
const authController = new AuthController();
const adminOnly = [verifyFirebaseToken, isAdmin];
const authenticated = [verifyFirebaseToken];

/**
 * @swagger
 * tags:
 *   name: Auth
 *   description: Endpoints d'autenticació i sincronització
 */

/**
 * @swagger
 * /api/auth/google:
 *   post:
 *     summary: Inicia sessió amb Google mitjançant Firebase
 *     tags: [Auth]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/GoogleLoginDTO'
 *     responses:
 *       200:
 *         description: Usuari autenticat amb Google
 *       401:
 *         description: Token de Google invàlid
 */
router.post('/google', (req, res) => authController.google(req, res));

/**
 * @swagger
 * /api/auth/logout:
 *   post:
 *     summary: Tanca la sessió de l'usuari autenticat
 *     tags: [Auth]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Sessió tancada correctament
 *       401:
 *         description: Token absent o invàlid
 */
router.post('/logout', ...authenticated, (req, res) => authController.logout(req, res));

/**
 * @swagger
 * /api/auth/set-admin:
 *   post:
 *     summary: Assigna o treu el rol d'administrador a un usuari de Firebase
 *     description: >
 *       Amb `admin: true` (per defecte) l'usuari es promou: ha d'existir a la base
 *       de dades, no pot tenir pagaments (un administrador no cobra rebuts) ni
 *       categoria (no apareix a les llistes). Amb `admin: false` se li treu el
 *       claim: la degradació no té restriccions i l'usuari torna a la llista
 *       d'usuaris com un soci més.
 *     tags: [Auth]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/SetAdminDTO'
 *     responses:
 *       200:
 *         description: Rol d'administrador assignat o retirat
 *       400:
 *         description: L'usuari no existeix, té pagaments o categoria, o l'error de Firebase
 *       403:
 *         description: Es requereixen permisos d'administrador
 */
router.post('/set-admin', ...adminOnly, (req, res) => authController.setAdmin(req, res));

export default router;
