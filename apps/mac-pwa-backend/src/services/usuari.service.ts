import { Prisma, TDocument, TEstat, TMetodePagament, TSexe } from '@prisma/client';
import { UsuariRepository, type UsuariWithPayments } from '../repositories/usuari.repository.js';
import { CategoriaRepository } from '../repositories/categoria.repository.js';
import { adminClaimsService, type AdminClaimsService } from './adminClaims.service.js';
import { buildUsuariWhere } from './usuariFilters.service.js';
import { InvalidCursorError } from '../utils/errors.js';
import { isValidDateOnly, todayInAppTimeZone } from '../utils/zoned-date.js';
import { isMinor } from '../utils/age.js';
import { buildUsuariNom } from '../utils/nom-usuari.js';
import { firebaseAdmin } from '../config/firebase.js';
import { MAX_DNI_LENGTH, MAX_IBAN_LENGTH, MAX_NOM_LENGTH, MAX_SEPA_ID_LENGTH } from '../config/sepa.js';
import { normalizeIban, validarIban } from '../utils/sepa/iban.js';
import { validarNif } from '../utils/sepa/nif.js';
import type {
    MeUsuariResponseDTO,
    OperacioUsuariResponseDTO,
    PaginatedUsuarisResponseDTO,
    RegistrarUsuariDTO,
    SetFamiliarDTO,
    UpdateUsuariDTO,
    UsuarisPaginatsFiltersDTO,
    UsuariResponseDTO,
} from 'shared';
import type { IUsuariService } from '../interfaces/usuari.interface.js';

export class UsuariService implements IUsuariService {
    private repository: UsuariRepository;
    private categoriaRepository: CategoriaRepository;
    private adminClaimsService: AdminClaimsService;

    constructor() {
        this.repository = new UsuariRepository();
        this.categoriaRepository = new CategoriaRepository();
        this.adminClaimsService = adminClaimsService;
    }

    // Exposa només els camps permesos per l'API i evita retornar directament
    // el model Prisma, que pot contenir informació sensible o interna de la base de dades.
    // L'estat d'administrador viu al claim de Firebase: el servei el resol amb
    // la cache d'AdminClaimsService i el passa al mapa del DTO.
    private mapToUsuariResponseDTO(
        usuari: UsuariWithPayments,
        adminUids?: Set<string>,
    ): UsuariResponseDTO {
        return {
            id: usuari.id,
            firebaseUid: usuari.firebaseUid,
            numeroSoci: usuari.numeroSoci,
            entrenador: usuari.entrenador,
            admin: Boolean(usuari.firebaseUid) && Boolean(adminUids?.has(usuari.firebaseUid as string)),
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

    private mapToMeUsuariResponseDTO(usuari: UsuariWithPayments): MeUsuariResponseDTO {
        return {
            numeroSoci: usuari.numeroSoci,
            entrenador: usuari.entrenador,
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
            idMandat: usuari.idMandat,
        };
    }

    // Normalitza les respostes de les operacions que no retornen un usuari complet.
    private mapToOperacioUsuariResponseDTO(message: string, usuariId?: string): OperacioUsuariResponseDTO {
        return {
            message,
            ...(usuariId === undefined ? {} : { usuariId }),
        };
    }

    // Comprova si l'error és un error de Prisma amb el codi indicat (P2002: unicitat).
    private isPrismaError(error: unknown, code: string): boolean {
        return typeof error === 'object' && error !== null && 'code' in error && error.code === code;
    }

    // Valida les dades del tutor legal. Són obligatòries quan l'usuari és
    // menor d'edat o quan el titular del compte és el tutor legal, i han d'anar
    // totes quatre juntes.
    private validateTutor(dto: RegistrarUsuariDTO): {
        nomTutor: string;
        emailTutor: string;
        tipusDocumentTutor: TDocument;
        numeroDocumentTutor: string;
    } {
        const tutor = dto.tutor;
        if (!tutor?.nomTutor?.trim() || !tutor.numeroDocumentTutor?.trim()) {
            throw new Error('Cal indicar el nom i el número de document del tutor legal.');
        }
        if (!tutor.emailTutor?.trim()) {
            throw new Error('Cal indicar el correu electrònic del tutor legal.');
        }
        if (tutor.tipusDocumentTutor !== 'DNI' && tutor.tipusDocumentTutor !== 'NIE') {
            throw new Error("El tipus de document del tutor ha de ser DNI o NIE.");
        }

        return {
            nomTutor: tutor.nomTutor.trim(),
            emailTutor: tutor.emailTutor.trim(),
            tipusDocumentTutor: tutor.tipusDocumentTutor,
            numeroDocumentTutor: tutor.numeroDocumentTutor.trim(),
        };
    }

    // Registra un usuari nou (pre-registre): crea l'usuari, li assigna la categoria
    // oficial segons l'any de naixement i, si és menor d'edat, desa les dades del
    // tutor legal. L'usuari i la categoria es creen en una sola transacció.
    async registrarUsuari(dto: RegistrarUsuariDTO): Promise<UsuariResponseDTO> {
        const numeroSoci = dto.numeroSoci?.trim() ?? '';
        const emailPrincipal = dto.emailPrincipal?.trim() ?? '';
        // L'IBAN es desa normalitzat (majúscules i sense espais).
        const iban = normalizeIban(dto.iban?.trim() ?? '');

        if (!numeroSoci) throw new Error('El número de soci és obligatori.');
        if (!emailPrincipal) throw new Error('El correu electrònic és obligatori.');
        if (!iban) throw new Error("L'IBAN és obligatori.");
        if (!dto.nom?.trim() || !dto.cognom1?.trim() || !dto.cognom2?.trim()) {
            throw new Error('El nom, el primer cognom i el segon cognom són obligatoris.');
        }
        if (!dto.dataNaixement || !isValidDateOnly(dto.dataNaixement)) {
            throw new Error('La data de naixement és obligatòria i ha de tenir el format AAAA-MM-DD.');
        }

        // El número de soci i el correu electrònic han de ser únics.
        const existingNumeroSoci = await this.repository.findByNumeroSoci(numeroSoci);
        if (existingNumeroSoci) {
            throw new Error(`Ja existeix un usuari amb el número de soci «${numeroSoci}».`);
        }
        const existingUser = await this.repository.findByEmail(emailPrincipal);
        if (existingUser) {
            throw new Error('Ja existeix un usuari amb aquest correu electrònic.');
        }

        // Les dades del tutor legal s'envien quan l'usuari és menor d'edat
        // (llavors són obligatòries) o quan l'administrador decideix que el
        // titular del compte és el tutor legal (també per a un adult). Si no
        // s'envien, l'usuari és el titular del compte.
        const esMenor = isMinor(dto.dataNaixement);
        if (esMenor && !dto.tutor) {
            throw new Error("Un usuari menor d'edat necessita les dades del tutor legal.");
        }
        const tutor = dto.tutor ? this.validateTutor(dto) : null;

        // El paquet de dades bancàries ha d'anar sencer: l'IBAN és obligatori i
        // el titular del compte en són el DNI/NIE (el de l'usuari o, si el compte
        // és del tutor legal, el del tutor). El número de mandat el genera la
        // base de dades.
        const nomTitularCompte = dto.nomTitularCompte?.trim()
            || tutor?.nomTutor
            || `${dto.nom.trim()} ${dto.cognom1.trim()} ${dto.cognom2.trim()}`;
        const dniTitularCompte = dto.dniTitularCompte?.trim() || tutor?.numeroDocumentTutor || '';

        if (!dniTitularCompte) {
            throw new Error("Cal indicar el DNI/NIE del titular del compte (el de l'usuari).");
        }

        const categoria = await this.categoriaRepository.findByBirthYear(Number(dto.dataNaixement.slice(0, 4)));

        try {
            const usuari = await this.repository.createWithCategory({
                firebaseUid: null,
                numeroSoci,
                emailPrincipal,
                dataNaixement: new Date(dto.dataNaixement),
                nom: dto.nom.trim(),
                cognom1: dto.cognom1.trim(),
                cognom2: dto.cognom2.trim(),
                iban,
                ...(tutor ?? {}),
                // Dades bancàries per a la domiciliació SEPA. El titular del compte
                // és l'usuari, o el tutor legal si és menor d'edat.
                metodePagamentDefecte: dto.metodePagamentDefecte ?? TMetodePagament.SEPA,
                nomTitularCompte,
                dniTitularCompte,
                // El full d'inscripció es signa el dia del registre.
                dataSignaturaMandat: dto.dataSignaturaMandat
                    ? new Date(dto.dataSignaturaMandat)
                    : new Date(todayInAppTimeZone()),
            }, categoria?.id ?? null);

            return this.mapToUsuariResponseDTO(usuari);
        } catch (error: unknown) {
            // P2002: el número de soci o el correu ja existeixen (carrera entre
            // dos registres simultanis). Es tradueix a un missatge llegible.
            if (this.isPrismaError(error, 'P2002')) {
                throw new Error(`Ja existeix un usuari amb el número de soci «${numeroSoci}».`);
            }
            throw error;
        }
    }

    // Indica si l'usuari és l'administrador (l'estat d'admin viu només en el
    // claim de Firebase). L'admin és l'únic usuari que pot quedar sense IBAN.
    private async isAdminUser(usuari: UsuariWithPayments): Promise<boolean> {
        if (!usuari.firebaseUid) return false;
        const adminUids = await this.adminClaimsService.getAdminUids();
        return adminUids.has(usuari.firebaseUid);
    }

    // Normalitza una data de naixement a AAAA-MM-DD. Les dates s'emmagatzemen
    // a la mediana nit UTC, així que la part de la data en UTC és la del calendari.
    private toDateOnly(value: string | Date | null | undefined): string | null {
        if (!value) return null;
        if (typeof value === 'string') {
            if (isValidDateOnly(value)) return value;
            const parsed = new Date(value);
            if (Number.isNaN(parsed.getTime())) return null;
            return parsed.toISOString().slice(0, 10);
        }
        return value.toISOString().slice(0, 10);
    }

    private parseDate(value: string | null | undefined): Date | null {
        if (value === null || value === undefined) return null;
        const date = new Date(value);
        if (Number.isNaN(date.getTime())) {
            throw new Error('Format de data invàlid.');
        }
        return date;
    }

    // Converteix el DTO parcial d'actualització en l'input Prisma equivalent
    // i adapta els enums compartits als enums generats per Prisma.
    private mapUpdateDTOToPrisma(dto: UpdateUsuariDTO): Prisma.UsuariUpdateInput {
        const {
            dataNaixement,
            dataInscripcio,
            dataBaixa,
            dataAltaProva,
            sexe,
            tipusDocument,
            tipusDocumentTutor,
            metodePagamentDefecte,
            dataSignaturaMandat,
            iban,
            ...rest
        } = dto;
        const data: Prisma.UsuariUpdateInput = { ...rest };

        if (iban !== undefined) {
            // L'IBAN es desa normalitzat (majúscules i sense espais), que és el
            // format amb què surt al fitxer SEPA.
            data.iban = iban === null ? null : normalizeIban(iban);
        }

        if (sexe !== undefined) data.sexe = sexe as TSexe | null;
        if (tipusDocument !== undefined) data.tipusDocument = tipusDocument as TDocument | null;
        if (tipusDocumentTutor !== undefined) data.tipusDocumentTutor = tipusDocumentTutor as TDocument | null;
        if (metodePagamentDefecte !== undefined) {
            data.metodePagamentDefecte = metodePagamentDefecte as TMetodePagament;
        }
        if (dataSignaturaMandat !== undefined) {
            data.dataSignaturaMandat = dataSignaturaMandat === null
                ? null
                : this.parseDate(dataSignaturaMandat);
        }
        if (dataNaixement !== undefined) {
            if (dataNaixement === null) {
                throw new Error('La data de naixement no pot ser buida.');
            }
            data.dataNaixement = new Date(dataNaixement);
        }
        if (dataInscripcio !== undefined) data.dataInscripcio = { set: this.parseDate(dataInscripcio) };
        if (dataBaixa !== undefined) data.dataBaixa = { set: this.parseDate(dataBaixa) };
        if (dataAltaProva !== undefined) data.dataAltaProva = { set: this.parseDate(dataAltaProva) };

        return data;
    }

    private async validateUpdateUsuari(existing: UsuariWithPayments, dto: UpdateUsuariDTO): Promise<void> {
        const finalTipusDocument = dto.tipusDocument !== undefined ? dto.tipusDocument : existing.tipusDocument;
        const finalNumeroDocument = dto.numeroDocument !== undefined ? dto.numeroDocument : existing.numeroDocument;
        if ((finalTipusDocument !== null) !== (finalNumeroDocument !== null)) {
            throw new Error('tipusDocument i numeroDocument han d\'anar junts.');
        }

        const finalNomTutor = dto.nomTutor !== undefined ? dto.nomTutor : existing.nomTutor;
        const finalEmailTutor = dto.emailTutor !== undefined ? dto.emailTutor : existing.emailTutor;
        const finalTipusDocumentTutor = dto.tipusDocumentTutor !== undefined
            ? dto.tipusDocumentTutor
            : existing.tipusDocumentTutor;
        const finalNumeroDocumentTutor = dto.numeroDocumentTutor !== undefined
            ? dto.numeroDocumentTutor
            : existing.numeroDocumentTutor;
        const tutorFields = [finalNomTutor, finalEmailTutor, finalTipusDocumentTutor, finalNumeroDocumentTutor];
        if (tutorFields.some((value) => value !== null) && !tutorFields.every((value) => value !== null)) {
            throw new Error('nomTutor, emailTutor, tipusDocumentTutor i numeroDocumentTutor han d\'anar junts.');
        }

        // L'IBAN no es pot buidar. L'admin és l'única excepció: no en té.
        const isAdmin = await this.isAdminUser(existing);
        const finalIban = dto.iban !== undefined ? dto.iban : existing.iban;
        if (!isAdmin && dto.iban !== undefined && !dto.iban?.trim()) {
            throw new Error('L\'IBAN no es pot deixar buit.');
        }

        // Un menor d'edat sempre ha de tenir les dades del tutor legal i l'IBAN.
        const finalDataNaixement = this.toDateOnly(dto.dataNaixement ?? existing.dataNaixement);
        if (finalDataNaixement && isMinor(finalDataNaixement)) {
            const tutorComplet = tutorFields.every(
                (value) => typeof value === 'string' && value.trim() !== '',
            );
            if (!tutorComplet) {
                throw new Error("Un usuari menor d'edat necessita les dades del tutor legal.");
            }
            if (!finalIban?.trim()) {
                throw new Error("Un usuari menor d'edat necessita un IBAN.");
            }
        }

        // Validació de les dades bancàries per a la domiciliació SEPA.
        this.validateDadesBancaries(existing, dto, isAdmin);

        const finalDataInscripcio = dto.dataInscripcio !== undefined
            ? this.parseDate(dto.dataInscripcio)
            : existing.dataInscripcio;
        const finalDataBaixa = dto.dataBaixa !== undefined ? this.parseDate(dto.dataBaixa) : existing.dataBaixa;
        const finalDataAltaProva = dto.dataAltaProva !== undefined
            ? this.parseDate(dto.dataAltaProva)
            : existing.dataAltaProva;

        if (finalDataBaixa && finalDataInscripcio && finalDataBaixa <= finalDataInscripcio) {
            throw new Error('dataBaixa ha de ser posterior a dataInscripcio.');
        }
        if (finalDataBaixa && finalDataAltaProva && finalDataBaixa <= finalDataAltaProva) {
            throw new Error('dataBaixa ha de ser posterior a dataAltaProva.');
        }
        if (finalDataInscripcio && finalDataAltaProva && finalDataInscripcio < finalDataAltaProva) {
            throw new Error('dataInscripcio ha de ser igual o posterior a dataAltaProva.');
        }
    }

    // Valida les dades bancàries de la domiciliació SEPA.
    //
    // Les dades poden quedar incompletes si el mètode de pagament no és SEPA
    // (l'administrador les pot completar més endavant); el que sí que es
    // comprova sempre és que els valors enviats tinguin un format vàlid i que,
    // si l'usuari es domicilia per SEPA, les dades del compte estiguin completes.
    private validateDadesBancaries(existing: UsuariWithPayments, dto: UpdateUsuariDTO, isAdmin: boolean): void {
        if (
            dto.metodePagamentDefecte !== undefined
            && !Object.values(TMetodePagament).includes(dto.metodePagamentDefecte as TMetodePagament)
        ) {
            throw new Error(`Mètode de pagament invàlid: ${dto.metodePagamentDefecte}.`);
        }

        // Les dades completes del compte només s'exigeixen quan l'usuari passa a
        //-SEPA. Si no, un usuari que ja és SEPA però encara li falten dades
        // (per exemple, un DNI/NIE per completar) quedaria bloquejat per sempre.
        const canviaASepa = dto.metodePagamentDefecte === TMetodePagament.SEPA
            && existing.metodePagamentDefecte !== TMetodePagament.SEPA;

        const finalIban = dto.iban !== undefined
            ? (dto.iban === null ? '' : normalizeIban(dto.iban))
            : normalizeIban(existing.iban ?? '');
        const finalTitular = dto.nomTitularCompte !== undefined
            ? dto.nomTitularCompte
            : existing.nomTitularCompte;
        const finalDni = dto.dniTitularCompte !== undefined
            ? dto.dniTitularCompte
            : existing.dniTitularCompte;
        const finalMandat = dto.idMandat !== undefined ? dto.idMandat : existing.idMandat;
        const finalSignatura = dto.dataSignaturaMandat !== undefined
            ? (dto.dataSignaturaMandat === null ? null : this.parseDate(dto.dataSignaturaMandat))
            : existing.dataSignaturaMandat;

        // Longituds màximes (les mateixes que a la base de dades).
        if (finalIban.length > MAX_IBAN_LENGTH) {
            throw new Error(`L'IBAN no pot tenir més de ${MAX_IBAN_LENGTH} caràcters.`);
        }
        if ((finalTitular?.length ?? 0) > MAX_NOM_LENGTH) {
            throw new Error(`El nom del titular del compte no pot tenir més de ${MAX_NOM_LENGTH} caràcters.`);
        }
        if ((finalDni?.trim().length ?? 0) > MAX_DNI_LENGTH) {
            throw new Error(`El DNI/NIE del titular del compte no pot tenir més de ${MAX_DNI_LENGTH} caràcters.`);
        }
        if ((finalMandat?.trim().length ?? 0) > MAX_SEPA_ID_LENGTH) {
            throw new Error(`L'identificador del mandat no pot tenir més de ${MAX_SEPA_ID_LENGTH} caràcters.`);
        }

        // La data de signatura del mandat és una data real: no pot ser futura.
        if (finalSignatura && finalSignatura.getTime() > Date.now()) {
            throw new Error('La data de signatura del mandat no pot ser futura.');
        }

        // El paquet de dades bancàries (IBAN, titular del compte, DNI/NIE del titular
        // i número de mandat) s'ha de mantenir sencer: o hi ha tot, o no hi ha
        // res. La data de signatura del mandat no en forma part perquè pot
        // variar amb el temps.
        // Els comptes d'administració queden fora: només gestionen el club i no
        // es domicilien, així que les seves dades bancàries són irrelevants.
        const campsDelPaquet = [finalIban, finalTitular?.trim() ?? '', finalDni?.trim() ?? '', finalMandat?.trim() ?? ''];
        const campsEmplenats = campsDelPaquet.filter((valor) => valor !== '').length;
        if (!isAdmin && campsEmplenats !== 0 && campsEmplenats !== campsDelPaquet.length) {
            throw new Error(
                'Les dades bancàries (IBAN, titular del compte, DNI/NIE del titular i número de mandat) s’han d’emplenar totes o cap.',
            );
        }

        // Un usuari que passa a-SEPA necessita les dades del compte completes.
        if (canviaASepa) {
            if (!finalIban) {
                throw new Error('Un usuari amb domiciliació SEPA necessita un IBAN.');
            }
            if (!finalTitular?.trim()) {
                throw new Error('Un usuari amb domiciliació SEPA necessita el nom del titular del compte.');
            }
            if (!finalDni?.trim()) {
                throw new Error('Un usuari amb domiciliació SEPA necessita el DNI/NIE del titular del compte.');
            }
            if (!finalMandat?.trim()) {
                throw new Error('Un usuari amb domiciliació SEPA necessita el número de mandat.');
            }
            if (!finalSignatura) {
                throw new Error('Un usuari amb domiciliació SEPA necessita la data de signatura del mandat.');
            }
        }

        // El format de l'IBAN i del DNI/NIE es comprova quan el valor canvia o quan
        // l'usuari passa a-SEPA: les dades antigues no bloquegen altres
        // edicions, però no s'accepta cap IBAN ni cap DNI/NIE nou amb format erroni.
        const ibanCanviat = finalIban !== normalizeIban(existing.iban ?? '');
        if (finalIban && (ibanCanviat || canviaASepa) && !validarIban(finalIban)) {
            throw new Error("L'IBAN no és vàlid.");
        }

        const dniCanviat = (finalDni?.trim() ?? '') !== (existing.dniTitularCompte?.trim() ?? '');
        if (finalDni?.trim() && (dniCanviat || canviaASepa) && !validarNif(finalDni.trim())) {
            throw new Error('El DNI/NIE del titular del compte no és vàlid.');
        }
    }

    async actualitzarUsuari(id: string, dto: UpdateUsuariDTO): Promise<UsuariResponseDTO> {
        const usuariExistent = await this.repository.findById(id);
        if (!usuariExistent) {
            throw new Error("L'usuari no existeix a la base de dades.");
        }

        await this.validateUpdateUsuari(usuariExistent, dto);

        const usuariActualitzat = await this.repository.updateById(
            id,
            this.mapUpdateDTOToPrisma(dto),
        );

        return this.mapToUsuariResponseDTO(usuariActualitzat);
    }

    async obtenirUsuariPerId(id: string): Promise<UsuariResponseDTO> {
        const usuariDB = await this.repository.findById(id);
        if (!usuariDB) {
            throw new Error("L'usuari no existeix.");
        }
        return this.mapToUsuariResponseDTO(usuariDB);
    }

    async obtenirUsuariPerFirebaseId(firebaseId: string): Promise<UsuariResponseDTO> {
        const usuariDB = await this.repository.findByFirebaseUid(firebaseId);
        if(!usuariDB) {
            throw new Error("L'usuair no existeix.");
        }
        return this.mapToUsuariResponseDTO(usuariDB);
    }

    async obtenirUsuariAutenticat(firebaseUid: string): Promise<MeUsuariResponseDTO> {
        const usuariDB = await this.repository.findByFirebaseUid(firebaseUid);
        if (!usuariDB) {
            throw new Error("L'usuari no existeix.");
        }
        return this.mapToMeUsuariResponseDTO(usuariDB);
    }

    // Construeix el filtre que exclou els administradors.
    // firebaseUid és nullable: en SQL, NULL NOT IN (...) és NULL, per això els usuaris
    // que encara no han iniciat sessió amb Google s'inclouen explícitament.
    private buildWhereExcludingAdmins(adminUids: Set<string>): Prisma.UsuariWhereInput {
        if (adminUids.size === 0) {
            return {};
        }

        return {
            OR: [
                { firebaseUid: null },
                { firebaseUid: { notIn: [...adminUids] } },
            ],
        };
    }

    // Construeix el filtre que només deixa passar els administradors.
    private buildWhereOnlyAdmins(adminUids: Set<string>): Prisma.UsuariWhereInput {
        if (adminUids.size === 0) {
            // No hi ha cap administrador: la llista seria buida.
            return { id: '__sense_administradors__' };
        }

        return { firebaseUid: { in: [...adminUids] } };
    }

    // El filtre d'administradors segons el paràmetre «admin»: true només els
    // administradors, false (per defecte) només els que no ho són i 'all' tots.
    private buildWhereByAdmin(
        adminUids: Set<string>,
        filter: boolean | 'all' | undefined,
    ): Prisma.UsuariWhereInput {
        if (filter === 'all') return {};
        if (filter === true) return this.buildWhereOnlyAdmins(adminUids);
        return this.buildWhereExcludingAdmins(adminUids);
    }

    async obtenirTotsElsUsuaris(): Promise<UsuariResponseDTO[]> {
        const adminUids = await this.adminClaimsService.getAdminUids();

        const usuaris = await this.repository.findAll();
        return usuaris
            .filter((usuari) => !usuari.firebaseUid || !adminUids.has(usuari.firebaseUid))
            .map((usuari) => this.mapToUsuariResponseDTO(usuari));
    }

    async obtenirUsuarisPaginats(params: {
        limit: number;
        cursor?: string | undefined;
        filters: UsuarisPaginatsFiltersDTO;
    }): Promise<PaginatedUsuarisResponseDTO> {
        const adminUids = await this.adminClaimsService.getAdminUids();

        // El filtre d'administradors i els filtres de l'usuari s'han de combinar amb AND:
        // no es poden fusionar amb un spread perquè el filtre d'administradors és un OR.
        const where: Prisma.UsuariWhereInput = {
            AND: [
                this.buildWhereByAdmin(adminUids, params.filters.admin),
                buildUsuariWhere(params.filters),
            ],
        };

        // Prisma devuelve una página vacía si el cursor no existe; se valida explícitamente
        // para poder avisar al cliente y reiniciar la lista en lugar de truncarla en silencio.
        if (params.cursor && !(await this.repository.cursorExists(where, params.cursor))) {
            throw new InvalidCursorError();
        }

        const { items, nextCursor } = await this.repository.findPaginated({
            limit: params.limit,
            cursor: params.cursor,
            where,
        });

        const total = await this.repository.count(where);

        return {
            data: items.map((usuari) => this.mapToUsuariResponseDTO(usuari, adminUids)),
            nextCursor,
            total,
        };
    }

    async setEntrenador(id: string, entrenador: boolean): Promise<UsuariResponseDTO> {
        return this.mapToUsuariResponseDTO(await this.repository.setEntrenador(id, entrenador));
    }

    async setFamiliar(familiarId: string, dto: SetFamiliarDTO): Promise<OperacioUsuariResponseDTO> {
        const usuariIds = [...new Set(dto.usuariIds ?? [])];
        if (usuariIds.length === 0) {
            throw new Error('Cal indicar almenys un usuari.');
        }

        await this.repository.setFamiliar(familiarId, usuariIds);
        return this.mapToOperacioUsuariResponseDTO(
            'Usuari familiar assignat correctament.',
            familiarId,
        );
    }

    async eliminarUsuari(targetId: string, actorIsAdmin: boolean): Promise<OperacioUsuariResponseDTO> {
        const target = await this.repository.findById(targetId);

        if (!actorIsAdmin) {
            throw new Error('Només els administradors poden eliminar usuaris.');
        }

        if (!target) {
            throw new Error('L\'usuari que es vol eliminar no existeix.');
        }

        if (target.firebaseUid) {
            await firebaseAdmin.auth().deleteUser(target.firebaseUid);
        }
        await this.repository.deleteById(target.id);

        return this.mapToOperacioUsuariResponseDTO(
            'Usuari eliminat correctament.',
            target.id,
        );
    }
}
