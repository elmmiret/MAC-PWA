import { TEstat } from '@prisma/client';
import 'dotenv/config';
import { firebaseAdmin } from '../config/firebase.js';
import { UsuariRepository, type UsuariWithPayments } from '../repositories/usuari.repository.js';
import { adminClaimsService, type AdminClaimsService } from './adminClaims.service.js';
import { buildUsuariNom } from '../utils/nom-usuari.js';
import type { IAuthService } from '../interfaces/auth.interface.js';
import type {
    GoogleLoginDTO,
    OperacioUsuariResponseDTO,
    SetAdminDTO,
    UsuariResponseDTO,
} from 'shared';

export class AuthService implements IAuthService {
    private repository: UsuariRepository;
    private adminClaimsService: AdminClaimsService;

    constructor() {
        this.repository = new UsuariRepository();
        this.adminClaimsService = adminClaimsService;
    }

    private mapToUsuariResponseDTO(usuari: UsuariWithPayments, admin = false): UsuariResponseDTO {
        return {
            id: usuari.id,
            firebaseUid: usuari.firebaseUid,
            numeroSoci: usuari.numeroSoci,
            entrenador: usuari.entrenador,
            admin,
            usuariFamiliarId: usuari.usuariFamiliarId,
            // Nom del familiar: l'administrador necessita el nom, no l'identificador.
            usuariFamiliarNom: usuari.usuariFamiliar
                ? buildUsuariNom(usuari.usuariFamiliar) ?? usuari.usuariFamiliar.numeroSoci
                : null,
            emailPrincipal: usuari.emailPrincipal,
            imatgePerfil: usuari.imatgePerfil,
            emailSecundari: usuari.emailSecundari,
            telefonPrincipal: usuari.telefonPrincipal,
            telefonSecundari: usuari.telefonSecundari,
            nom: usuari.nom,
            cognom1: usuari.cognom1,
            cognom2: usuari.cognom2,
            sexe: usuari.sexe,
            dataNaixement: usuari.dataNaixement?.toISOString() ?? null,
            LocalitatNaixement: usuari.LocalitatNaixement,
            numeroLlicencia: usuari.numeroLlicencia,
            adreca: usuari.adreca,
            codiPostal: usuari.codiPostal,
            poblacio: usuari.poblacio,
            tipusDocument: usuari.tipusDocument,
            numeroDocument: usuari.numeroDocument,
            nomTutor: usuari.nomTutor,
            emailTutor: usuari.emailTutor,
            tipusDocumentTutor: usuari.tipusDocumentTutor,
            numeroDocumentTutor: usuari.numeroDocumentTutor,
            numAbPatronat: usuari.numAbPatronat,
            dataInscripcio: usuari.dataInscripcio?.toISOString() ?? null,
            dataBaixa: usuari.dataBaixa?.toISOString() ?? null,
            dataAltaProva: usuari.dataAltaProva?.toISOString() ?? null,
            iban: usuari.iban,
            // Dades bancàries per a la domiciliació SEPA.
            metodePagamentDefecte: usuari.metodePagamentDefecte,
            nomTitularCompte: usuari.nomTitularCompte,
            dniTitularCompte: usuari.dniTitularCompte,
            idMandat: usuari.idMandat,
            dataSignaturaMandat: usuari.dataSignaturaMandat?.toISOString() ?? null,
            categoriaId: usuari.categoriaId,
            // Tipus de la categoria (SUB_20…): és el que es mostra a l'administrador.
            categoriaTipus: usuari.categoria?.tipus ?? null,
            pagamentIds: usuari.pagaments.map((pagament) => pagament.id),
            pagamentsPendents: usuari.pagaments.filter((pagament) => pagament.estat === TEstat.PENDENT).length,
            createdAt: usuari.createdAt.toISOString(),
            updatedAt: usuari.updatedAt.toISOString(),
        };
    }

    private mapToOperacioUsuariResponseDTO(message: string, usuariId?: string): OperacioUsuariResponseDTO {
        return {
            message,
            ...(usuariId === undefined ? {} : { usuariId }),
        };
    }

    async iniciarSessioGoogle(dto: GoogleLoginDTO): Promise<UsuariResponseDTO> {
        const decodedToken = await firebaseAdmin.auth().verifyIdToken(dto.firebaseToken);
        const provider = decodedToken.firebase?.sign_in_provider;

        if (provider !== 'google.com') {
            throw new Error('El token no correspon a un inici de sessió amb Google.');
        }

        if (!decodedToken.email) {
            throw new Error('El token de Google no conté un correu electrònic vàlid.');
        }

        const existingByFirebaseUid = await this.repository.findByFirebaseUid(decodedToken.uid);
        if (existingByFirebaseUid) {
            return this.mapToUsuariResponseDTO(existingByFirebaseUid, decodedToken.admin === true);
        }

        const preRegisteredUser = await this.repository.findByEmail(decodedToken.email);
        if (!preRegisteredUser) {
            throw new Error('Aquest correu no ha estat pre-registrat per un administrador.');
        }

        const usuariDB = await this.repository.updateFirebaseUid(
            preRegisteredUser.id,
            decodedToken.uid,
        );

        return this.mapToUsuariResponseDTO(usuariDB, decodedToken.admin === true);
    }

    async tancarSessio(firebaseUid: string): Promise<OperacioUsuariResponseDTO> {
        await firebaseAdmin.auth().revokeRefreshTokens(firebaseUid);
        return this.mapToOperacioUsuariResponseDTO('Sessió tancada correctament.');
    }

    // Promou un usuari a administrador (admin = true, per defecte) o li treu el
    // claim (admin = false). Retorna el missatge per a la resposta.
    async setAdmin(dto: SetAdminDTO): Promise<string> {
        if (!dto.firebaseUid) {
            throw new Error('El firebaseUid és obligatori.');
        }

        // El claim es posa al compte de Firebase, però el que mana a l'aplicació és
        // la fila de la base de dades: l'usuari ha d'existir-hi.
        const usuari = await this.repository.findByFirebaseUid(dto.firebaseUid);
        if (!usuari) {
            throw new Error('No s\'ha trobat cap usuari amb aquest identificador de Firebase.');
        }

        // Degradar un administrador no té restriccions: deixa de ser-ho i torna a
        // la llista d'usuaris com unsoci més (amb els seus rebuts i la seva
        // categoria, si en té).
        if (dto.admin === false) {
            await firebaseAdmin.auth().setCustomUserClaims(dto.firebaseUid, { admin: false });

            // Les llistes filtren els administradors amb aquesta cache: sense
            // invalidar-la, el canvi no es veu fins que passi el temps de vida.
            this.adminClaimsService.invalidate();

            return 'L\'usuari ja no és administrador.';
        }

        // Un administrador no cobra rebuts ni té categoria: es queda fora de les
        // llistes i de la facturació, de manera que no pot tenir-ne cap.
        if (usuari.pagaments.length > 0) {
            throw new Error('Un usuari amb pagaments no es pot convertir en administrador.');
        }

        if (usuari.categoriaId) {
            throw new Error('Un usuari amb categoria no es pot convertir en administrador.');
        }

        await firebaseAdmin.auth().setCustomUserClaims(dto.firebaseUid, { admin: true });

        // Les llistes filtren els administradors amb aquesta cache: sense
        // invalidar-la, el canvi no es veu fins que passi el temps de vida.
        this.adminClaimsService.invalidate();

        return 'L\'usuari s\'ha convertit en administrador.';
    }
}
