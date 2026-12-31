import { DiesSetmana, Prisma, TCategoria } from '@prisma/client';
import type {
    CategoriaResponseDTO,
    CreateCategoriaDTO,
    MeCategoriaResponseDTO,
    SetCategoriaDTO,
    UpdateCategoriaDTO,
} from 'shared';
import type { ICategoriaService } from '../interfaces/categoria.interface.js';
import {
    CategoriaRepository,
    CATEGORIES_OFICIALS,
    type CategoriaWithRelations,
} from '../repositories/categoria.repository.js';
import { UsuariRepository } from '../repositories/usuari.repository.js';
import { adminClaimsService, type AdminClaimsService } from './adminClaims.service.js';
import { NotFoundError } from '../utils/errors.js';

export class CategoriaService implements ICategoriaService {
    private repository: CategoriaRepository;
    private usuariRepository: UsuariRepository;
    private adminClaimsService: AdminClaimsService;

    constructor() {
        this.repository = new CategoriaRepository();
        this.usuariRepository = new UsuariRepository();
        this.adminClaimsService = adminClaimsService;
    }

    // Converteix un valor Date a una cadena de temps en format HH:mm:ss,
    // o retorna null si el valor és null.
    private toTime(value: Date | null): string | null {
        return value?.toISOString().slice(11, 19) ?? null;
    }

    private parseTime(value: string | null | undefined): Date | null {
        if (value === null || value === undefined) return null;
        // Valida el format de temps abans de convertir-lo a Date. El format esperat és HH:mm:ss.
        if (!/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(value)) {
            throw new Error(`Hora invàlida: ${value}. Format esperat: HH:mm:ss.`);
        }

        const [hours, minutes, rawSeconds] = value.split(':');
        const seconds = rawSeconds === undefined ? 0 : Number(rawSeconds);
        // Converteix la cadena de temps a un objecte Date amb hora UTC, evitant problemes de zona horària.
        return new Date(Date.UTC(1970, 0, 1, Number(hours), Number(minutes), seconds));
    }

    // L'hora d'entrada ha de ser anterior o igual a la de sortida, sempre que hi siguin
    // totes dues. S'aplica tant en crear com en editar.
    private assertHoresValides(entrada: Date | null, sortida: Date | null): void {
        if (entrada !== null && sortida !== null && entrada > sortida) {
            throw new Error('L\'hora d\'entrada ha de ser anterior o igual a l\'hora de sortida.');
        }
    }

    // Converteix el model Prisma amb relacions en un DTO HTTP, serialitzant dates i
    // adaptant enums i relacions a identificadors.
    // Rep la llista d'UIDs administradors per poder comptar els usuaris que no ho són:
    // l'estat d'administrador viu al claim de Firebase, no a la base de dades.
    private buildDTO(category: CategoriaWithRelations, adminUids: Set<string>): CategoriaResponseDTO {
        return {
            id: category.id,
            tipus: category.tipus,
            anyNaixement: category.anyNaixement,
            diesActivitat: category.diesActivitat,
            horaEntrada: this.toTime(category.horaEntrada),
            horaSortida: this.toTime(category.horaSortida),
            detalls: category.detalls,
            usuaris: category.usuaris.map((user) => user.id),
            numUsuarisNoAdmin: category.usuaris.filter(
                (usuari) => !usuari.firebaseUid || !adminUids.has(usuari.firebaseUid),
            ).length,
            rankings: category.rankings.map((ranking) => ranking.id),
            quotaConfigs: category.quotaConfigs.map((quota) => quota.id),
            createdAt: category.createdAt.toISOString(),
            updatedAt: category.updatedAt.toISOString(),
        };
    }

    private async mapToDTO(category: CategoriaWithRelations): Promise<CategoriaResponseDTO> {
        return this.buildDTO(category, await this.adminClaimsService.getAdminUids());
    }

    private mapToMeDTO(category: CategoriaWithRelations): MeCategoriaResponseDTO {
        return {
            tipus: category.tipus,
            anyNaixement: category.anyNaixement,
            diesActivitat: category.diesActivitat,
            horaEntrada: this.toTime(category.horaEntrada),
            horaSortida: this.toTime(category.horaSortida),
            detalls: category.detalls,
        };
    }

    // Calcula els anys de naixement que corresponen a una categoria oficial
    // segons l'any en curs. Retorna array buit per a categories no oficials.
    private computeAnyNaixement(tipus: TCategoria): number[] {
        const currentYear = new Date().getFullYear();

        switch (tipus) {
            case TCategoria.SUB_8:
                return [currentYear - 7, currentYear - 6];
            case TCategoria.SUB_10:
                return [currentYear - 9, currentYear - 8];
            case TCategoria.SUB_12:
                return [currentYear - 11, currentYear - 10];
            case TCategoria.SUB_14:
                return [currentYear - 13, currentYear - 12];
            case TCategoria.SUB_16:
                return [currentYear - 15, currentYear - 14];
            case TCategoria.SUB_18:
                return [currentYear - 17, currentYear - 16];
            case TCategoria.SUB_20:
                return [currentYear - 19, currentYear - 18];
            case TCategoria.SUB_23:
                return [currentYear - 22, currentYear - 21, currentYear - 20];
            case TCategoria.SENIOR:
                return Array.from({ length: 12 }, (_, i) => currentYear - 34 + i);
            case TCategoria.MASTER:
                return Array.from({ length: 66 }, (_, i) => currentYear - 100 + i);
            default:
                return [];
        }
    }

    private arraysEqual(a: number[], b: number[]): boolean {
        return a.length === b.length && a.every((value, index) => value === b[index]);
    }

    // Normalitza els dies d'activitat rebuts per HTTP:
    //  - accepta qualsevol capitalització (p. ex. «DimeCres» o «dilluns»),
    //  - rebutja amb un missatge clar els valors que no són dies de la setmana,
    //  - elimina duplicats i deixa sempre l'ordre canònic de la setmana
    //    (dilluns, dimarts, dimecres, dijous, divendres).
    private normalizeDiesActivitat(dies: string[]): DiesSetmana[] {
        if (!Array.isArray(dies)) {
            throw new Error('Cal indicar els dies d\'activitat.');
        }

        // L'ordre de l'enum de Prisma ja és l'ordre canònic de la setmana.
        const valors = Object.values(DiesSetmana) as string[];

        const normalitzats = dies.map((dia) => {
            const valor = String(dia).trim().toUpperCase();
            if (!valors.includes(valor)) {
                throw new Error(
                    `El valor «${dia}» no és un dia entre setmana. Els dies d'activitat han de ser: ${valors.join(', ')}.`,
                );
            }
            return valor as DiesSetmana;
        });

        return [...new Set(normalitzats)].sort((a, b) => valors.indexOf(a) - valors.indexOf(b));
    }

    // Comprova si l'error és un error de Prisma amb el codi indicat
    // (P2002: unicitat, P2025: registre inexistent).
    private isPrismaError(error: unknown, code: string): boolean {
        return typeof error === 'object' && error !== null && 'code' in error && error.code === code;
    }

    // Valida que el tipus rebut sigui una categoria de l'enum TCategoria.
    // Accepta espais i qualsevol capitalització, i rebutja amb un missatge clar
    // els valors que no existeixen (fins ara arribaven a Prisma i donaven un error tècnic).
    private validateTipus(tipus: string): TCategoria {
        const valors = Object.values(TCategoria) as string[];
        const valor = typeof tipus === 'string' ? tipus.trim().toUpperCase() : '';

        if (!valors.includes(valor)) {
            throw new Error(
                `El tipus «${tipus}» no és una categoria vàlida. Els tipus vàlids són: ${valors.join(', ')}.`,
            );
        }

        return valor as TCategoria;
    }

    // Converteix el DTO rebut per HTTP en l'input Prisma de creació. 
    // Aquí s'adapten especialment enums, dates i valors nuls.
    private mapCreateDTOToPrisma(dto: CreateCategoriaDTO, tipus: TCategoria): Prisma.CategoriaCreateInput {
        return {
            tipus,
            anyNaixement: [],
            diesActivitat: this.normalizeDiesActivitat(dto.diesActivitat),
            horaEntrada: this.parseTime(dto.horaEntrada),
            horaSortida: this.parseTime(dto.horaSortida),
            detalls: dto.detalls ?? null,
        };
    }

    // Construeix un input Prisma parcial per a que el PATCH només modifiqui els camps
    // enviats i no sobreescrigui accidentalment la resta de la categoria.
    private mapUpdateDTOToPrisma(dto: UpdateCategoriaDTO): Prisma.CategoriaUpdateInput {
        const data: Prisma.CategoriaUpdateInput = {};

        if (dto.diesActivitat !== undefined) {
            data.diesActivitat = this.normalizeDiesActivitat(dto.diesActivitat);
        }
        if (dto.horaEntrada !== undefined) data.horaEntrada = this.parseTime(dto.horaEntrada);
        if (dto.horaSortida !== undefined) data.horaSortida = this.parseTime(dto.horaSortida);
        if (dto.detalls !== undefined) data.detalls = dto.detalls;

        return data;
    }

    async create(dto: CreateCategoriaDTO): Promise<CategoriaResponseDTO> {
        const tipus = this.validateTipus(dto.tipus);
        const input = this.mapCreateDTOToPrisma(dto, tipus);

        this.assertHoresValides(this.parseTime(dto.horaEntrada), this.parseTime(dto.horaSortida));

        if (CATEGORIES_OFICIALS.includes(tipus)) {
            input.anyNaixement = this.computeAnyNaixement(tipus);
        }

        try {
            const created = await this.repository.create(input);
            return this.mapToDTO(created);
        } catch (error: unknown) {
            // P2002: el tipus de la categoria ja existeix (és únic a la base de dades).
            if (this.isPrismaError(error, 'P2002')) {
                throw new Error(`Ja existeix una categoria amb el tipus «${tipus}».`);
            }
            throw error;
        }
    }

    async getById(id: string): Promise<CategoriaResponseDTO> {
        const category = await this.repository.findById(id);
        if (!category) throw new NotFoundError('Categoria no trobada.');
        return this.mapToDTO(category);
    }

    // Ordena les categories segons l'ordre lògic de l'enum TCategoria
    // (SUB_8, SUB_10, SUB_12, …). No es pot delegar a l'ORDER BY de PostgreSQL perquè
    // l'ordre intern de l'enum a la base de dades no coincideix amb l'ordre lògic:
    // SUB_18 s'hi va afegir al final i la base de dades la retorna la darrera.
    private sortByTipus<T extends { tipus: TCategoria }>(categories: T[]): T[] {
        const ordre = Object.values(TCategoria) as string[];
        return [...categories].sort((a, b) => ordre.indexOf(a.tipus) - ordre.indexOf(b.tipus));
    }

    async getAll(): Promise<CategoriaResponseDTO[]> {
        // La llista d'administradors es Demana una sola vegada per a totes les categories.
        const adminUids = await this.adminClaimsService.getAdminUids();
        const categories = await this.repository.findAll();
        return this.sortByTipus(categories).map((c) => this.buildDTO(c, adminUids));
    }

    async getByType(type: string): Promise<CategoriaResponseDTO> {
        const category = await this.repository.findByType(type as TCategoria);
        if (!category) throw new NotFoundError('Categoria no trobada.');
        return this.mapToDTO(category);
    }

    async getCurrentCategoria(firebaseUid: string): Promise<MeCategoriaResponseDTO> {
        const category = await this.repository.findByFirebaseUid(firebaseUid);
        if (!category) throw new NotFoundError('Categoria no trobada.');
        return this.mapToMeDTO(category);
    }

    async update(id: string, dto: UpdateCategoriaDTO): Promise<CategoriaResponseDTO> {
        const current = await this.getById(id);
        const finalEntrada = dto.horaEntrada !== undefined ? dto.horaEntrada : current.horaEntrada;
        const finalSortida = dto.horaSortida !== undefined ? dto.horaSortida : current.horaSortida;

        // Es comparen les hores ja parsejades: així el format (HH:mm o HH:mm:ss) no influeix.
        this.assertHoresValides(this.parseTime(finalEntrada), this.parseTime(finalSortida));

        const updated = await this.repository.update(id, this.mapUpdateDTOToPrisma(dto));
        return this.mapToDTO(updated);
    }

    private async updateUsers(id: string, userIds: string[], set: boolean): Promise<CategoriaResponseDTO> {
        await this.getById(id);

        if (!Array.isArray(userIds) || userIds.length === 0) {
            throw new Error('Cal indicar almenys un usuari.');
        }

        const uniqueIds = [...new Set(userIds)];
        const existingIds = await this.repository.findUsersByIds(uniqueIds);
        if (existingIds.length !== uniqueIds.length) {
            throw new Error('Un o més usuaris no existeixen.');
        }

        if (set) {
            await this.repository.setUsers(id, uniqueIds);
        } else {
            await this.repository.unsetUsers(id, uniqueIds);
        }

        return this.getById(id);
    }

    async setUsers(id: string, dto: SetCategoriaDTO): Promise<CategoriaResponseDTO> {
        return this.updateUsers(id, dto.usuariIds, true);
    }

    async unsetUsers(id: string, dto: SetCategoriaDTO): Promise<CategoriaResponseDTO> {
        return this.updateUsers(id, dto.usuariIds, false);
    }

    // Elimina la categoria. Els usuaris que hi tenen assignada es queden amb
    // categoriaId = null (la clau forana de Usuari és ON DELETE SET NULL), de manera
    // que l'administrador els pot veure i assignar-los una categoria a mà.
    // Les quotes configurades i els rankings, en canvi, ho impedeixen (ON DELETE RESTRICT):
    // es comprova abans perquè l'error de la base de dades no arribi a l'usuari.
    async delete(id: string): Promise<void> {
        const category = await this.getById(id);

        const dependents: string[] = [];
        if (category.quotaConfigs.length > 0) {
            const n = category.quotaConfigs.length;
            dependents.push(`${n} ${n === 1 ? 'quota configurada' : 'quotes configurades'}`);
        }
        if (category.rankings.length > 0) {
            const n = category.rankings.length;
            dependents.push(`${n} ${n === 1 ? 'ranking associat' : 'rankings associats'}`);
        }

        if (dependents.length > 0) {
            throw new Error(
                `No es pot eliminar la categoria «${category.tipus}» perquè té ${dependents.join(' i ')}. Cal eliminar-los primer.`,
            );
        }

        await this.repository.delete(id);
    }

    async updateAnyNaixementOficials(): Promise<{ updated: boolean; message: string; categories: CategoriaResponseDTO[] }> {
        const categories = await this.repository.findOficials();
        if (categories.length === 0) {
            return { updated: false, message: 'No hi ha categories oficials.', categories: [] };
        }

        // Només s'actualitzen les categories que realment tenen els anys desfasats.
        // Abans es comprovava només la primera categoria de la llista: si aquella ja era
        // correcta, l'endpoint responia que ho eren totes i no arreglava les altres.
        const pendents = categories.filter(
            (category) => !this.arraysEqual(category.anyNaixement, this.computeAnyNaixement(category.tipus)),
        );

        if (pendents.length === 0) {
            return {
                updated: false,
                message: 'Les categories ja tenen els anys de naixement correctes.',
                categories: [],
            };
        }

        const updates = pendents.map((category) => ({
            id: category.id,
            anyNaixement: this.computeAnyNaixement(category.tipus),
        }));

        const updated = await this.repository.updateManyAnyNaixement(updates);
        return {
            updated: true,
            message: 'Categories oficials actualitzades correctament.',
            categories: await Promise.all(updated.map((category) => this.mapToDTO(category))),
        };
    }

    // Assigna a cada usuari la categoria oficial que li correspon per edat.
    // Els usuaris d'una categoria no oficial (G_A_S, INDIVIDUAL, NO_ATLETA) s'assignen
    // a mà i no es toquen: ho filtra el repositori.
    // Si cap categoria oficial coincideix amb l'any de naixement, l'usuari es queda sense
    // categoria (categoriaId = null) perquè l'administrador el vegi i l'assigni a mà.
    // Només s'escriuen els usuaris que realment canvien de categoria.
    async assignCategoriesToUsers(): Promise<{ updated: number }> {
        const categories = await this.repository.findOficials();
        const users = await this.usuariRepository.findUsersForCategoriaAssignment();

        const updates: { id: string; categoriaId: string | null }[] = [];
        for (const user of users) {
            const birthYear = user.dataNaixement.getFullYear();
            const category = categories.find((c) => c.anyNaixement.includes(birthYear));
            const categoriaId = category?.id ?? null;

            if (categoriaId === user.categoriaId) continue;
            updates.push({ id: user.id, categoriaId });
        }

        await this.usuariRepository.updateCategoriaIds(updates);
        return { updated: updates.length };
    }
}
