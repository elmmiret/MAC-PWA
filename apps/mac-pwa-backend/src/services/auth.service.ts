import { Prisma, TEstat } from '@prisma/client';
import 'dotenv/config';
import { firebaseAdmin } from '../config/firebase.js';
import { UsuariRepository, type UsuariWithPayments } from '../repositories/usuari.repository.js';
import { CategoriaRepository } from '../repositories/categoria.repository.js';
import type { IAuthService } from '../interfaces/auth.interface.js';
import type {
    GoogleLoginDTO,
    OperacioUsuariResponseDTO,
    RegisterUsuariDTO,
    SetAdminDTO,
    UsuariResponseDTO,
} from 'shared';

export class AuthService implements IAuthService {
    private repository: UsuariRepository;
    private categoriaRepository: CategoriaRepository;

    constructor() {
        this.repository = new UsuariRepository();
        this.categoriaRepository = new CategoriaRepository();
    }

    private mapToUsuariResponseDTO(usuari: UsuariWithPayments, admin = false): UsuariResponseDTO {
        return {
            id: usuari.id,
            firebaseUid: usuari.firebaseUid,
            numeroSoci: usuari.numeroSoci,
            entrenador: usuari.entrenador,
            admin,
            usuariFamiliarId: usuari.usuariFamiliarId,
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
            tipusDocumentTutor: usuari.tipusDocumentTutor,
            numeroDocumentTutor: usuari.numeroDocumentTutor,
            numAbPatronat: usuari.numAbPatronat,
            dataInscripcio: usuari.dataInscripcio?.toISOString() ?? null,
            dataBaixa: usuari.dataBaixa?.toISOString() ?? null,
            dataAltaProva: usuari.dataAltaProva?.toISOString() ?? null,
            iban: usuari.iban,
            categoriaId: usuari.categoriaId,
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

    private mapRegisterDTOToPrisma(dto: RegisterUsuariDTO): Prisma.UsuariCreateInput {
        return {
            firebaseUid: null,
            numeroSoci: dto.numeroSoci.trim(),
            emailPrincipal: dto.emailPrincipal,
            dataNaixement: new Date(dto.dataNaixement),
            nom: dto.nom,
            cognom1: dto.cognom1,
            cognom2: dto.cognom2,
            iban: dto.iban?.trim() || null,
        };
    }

    // Comprova si l'error és un error de Prisma amb el codi indicat
    // (P2002: unicitat).
    private isPrismaError(error: unknown, code: string): boolean {
        return typeof error === 'object' && error !== null && 'code' in error && error.code === code;
    }

    private parseDataNaixement(value: string): Date {
        const date = new Date(value);
        if (Number.isNaN(date.getTime())) {
            throw new Error('La data de naixement no té un format vàlid.');
        }
        return date;
    }

    async registrarUsuari(dto: RegisterUsuariDTO): Promise<UsuariResponseDTO> {
        if (!dto.emailPrincipal?.trim()) {
            throw new Error('El correu electrònic és obligatori.');
        }
        if (!dto.numeroSoci?.trim()) {
            throw new Error('El número de soci és obligatori.');
        }
        if (!dto.iban?.trim()) {
            throw new Error("L'IBAN és obligatori.");
        }
        if (!dto.dataNaixement) {
            throw new Error('La data de naixement és obligatòria.');
        }
        if (!dto.nom?.trim() || !dto.cognom1?.trim() || !dto.cognom2?.trim()) {
            throw new Error('El nom, el primer cognom i el segon cognom són obligatoris.');
        }

        const dataNaixement = this.parseDataNaixement(dto.dataNaixement);
        const existingUser = await this.repository.findByEmail(dto.emailPrincipal);
        if (existingUser) {
            throw new Error('Ja existeix un usuari amb aquest correu electrònic.');
        }

        // El número de soci és únic: es comprova abans de crear per poder
        // retornar un missatge llegible en lloc d'un error tècnic de Prisma.
        const existingNumeroSoci = await this.repository.findByNumeroSoci(dto.numeroSoci.trim());
        if (existingNumeroSoci) {
            throw new Error(`Ja existeix un usuari amb el número de soci «${dto.numeroSoci.trim()}».`);
        }

        let usuariDB: UsuariWithPayments;
        try {
            usuariDB = await this.repository.create(this.mapRegisterDTOToPrisma(dto));
        } catch (error: unknown) {
            // P2002: el número de soci (o el correu) ja existeix (carrera entre
            // dos registres simultanis). Es tradueix a un missatge llegible.
            if (this.isPrismaError(error, 'P2002')) {
                throw new Error(`Ja existeix un usuari amb el número de soci «${dto.numeroSoci.trim()}».`);
            }
            throw error;
        }

        const categoria = await this.categoriaRepository.findByBirthYear(dataNaixement.getFullYear());
        if (categoria) {
            usuariDB = await this.repository.updateById(usuariDB.id, {
                categoria: { connect: { id: categoria.id } },
            });
        }

        return this.mapToUsuariResponseDTO(usuariDB, false);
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

    async setAdmin(dto: SetAdminDTO): Promise<void> {
        if (!dto.firebaseUid) {
            throw new Error('El firebaseUid és obligatori.');
        }

        await firebaseAdmin.auth().setCustomUserClaims(dto.firebaseUid, { admin: true });
    }
}
