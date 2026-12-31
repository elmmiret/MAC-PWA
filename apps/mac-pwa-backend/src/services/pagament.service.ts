import { randomUUID } from 'node:crypto';
import { Prisma, TEstat, TMetodePagament, TQuota, TTipusSequencia } from '@prisma/client';
import type {
    CombinacioFaltantDTO,
    CreatePagamentsByCategoriesDTO,
    DeletePagamentsDTO,
    GeneracioPagamentsResponseDTO,
    MarcarRetornatDTO,
    MePagamentResponseDTO,
    PagamentDetallDTO,
    PagamentListResponseDTO,
    PagamentResponseDTO,
    PagamentsPaginatsFiltersDTO,
    PagamentsPreviewResponseDTO,
    PaginatedMePagamentsResponseDTO,
    PaginatedPagamentsResponseDTO,
    ReintentarPagamentDTO,
    ResumCategoriaDTO,
    UpdatePagamentDTO,
    UpdatePagamentsEstatDTO,
} from 'shared';
import type { IPagamentService } from '../interfaces/pagament.interface.js';
import {
    decodePagamentCursor,
    PagamentRepository,
    type PagamentWithListRelations,
    type PagamentWithRelations,
} from '../repositories/pagament.repository.js';
import { UsuariRepository } from '../repositories/usuari.repository.js';
import { adminClaimsService, type AdminClaimsService } from './adminClaims.service.js';
import { RemesaSearchService } from './remesaSearch.service.js';
import { buildPagamentWhere, hasActivePagamentFilters, parsePagamentFilters } from './pagamentFilters.service.js';
import { QUOTA_TIPUS_LABELS } from '../config/quota-tipos.js';
import { MAX_CONCEPTE_LENGTH } from '../config/sepa.js';
import { InvalidCursorError } from '../utils/errors.js';
import { validatePeriodeFacturacio } from '../utils/periodes.js';
import { buildEndToEndId } from '../utils/sepa/identifiers.js';

// Categoria preparada per generar pagaments: la quota config activa (si n'hi ha)
// i els usuaris als que se'ls generarà un pagament.
type PreparedCategory = {
    id: string;
    tipus: string;
    quotaConfig: {
        id: string;
        nom: string;
        preuBase: number;
        tipusSequenciaDefecte: TTipusSequencia;
    } | null;
    usuaris: { id: string; metodePagamentDefecte: TMetodePagament }[];
};

export class PagamentService implements IPagamentService {
    private pagamentRepository: PagamentRepository;
    private usuariRepository: UsuariRepository;
    private adminClaimsService: AdminClaimsService;
    private remesaSearchService: RemesaSearchService;

    constructor() {
        this.pagamentRepository = new PagamentRepository();
        this.usuariRepository = new UsuariRepository();
        this.adminClaimsService = adminClaimsService;
        this.remesaSearchService = new RemesaSearchService();
    }

    private parseType(value: string): TQuota {
        if (!Object.values(TQuota).includes(value as TQuota)) {
            throw new Error(`Tipus de quota invàlid: ${value}.`);
        }
        return value as TQuota;
    }

    private computeDataLimit(): Date {
        const limit = new Date();
        limit.setMonth(limit.getMonth() + 2);
        return limit;
    }

    // Motiu del pagament: el tipus de quota (en català), la categoria i el període
    // facturat. És el text que veu el soci a l'extracte bancari.
    private formatConcepte(tipus: TQuota, categoriaTipus: string, periodeFacturacio: string): string {
        const concepte = `Quota «${QUOTA_TIPUS_LABELS[tipus]}» · ${categoriaTipus} · ${periodeFacturacio}`;
        return concepte.slice(0, MAX_CONCEPTE_LENGTH);
    }

    private async computePreu(preuBase: number, id: string): Promise<number> {
        let discount = 0;
        const usuariData = await this.usuariRepository.findById(id);
        if (!usuariData) {
            throw new Error(`Usuari no trobat: ${id}`);
        }

        // Aplicar descompte si és entrenador
        if(usuariData.entrenador) discount += 0.3;
        // Aplicar descompte si té un familiar associat
        if(usuariData.usuariFamiliarId) discount += 0.1;

        const finalPrice = preuBase * (1 - discount);
        return Math.round(finalPrice * 100) / 100;
    }

    private mapToDTO(pagament: PagamentWithRelations): PagamentResponseDTO {
        return {
            id: pagament.id,
            preu: pagament.preu,
            estat: pagament.estat,
            dataPagament: pagament.dataPagament?.toISOString() ?? null,
            dataLimit: pagament.dataLimit.toISOString(),
            concepte: pagament.concepte,
            metodePagament: pagament.metodePagament,
            periodeFacturacio: pagament.periodeFacturacio,
            numeroIntent: pagament.numeroIntent,
            remesaId: pagament.remesaId,
            idExtremAExtrem: pagament.idExtremAExtrem,
            pagamentReintentatId: pagament.pagamentReintentatId,
            usuariId: pagament.usuari.id,
            quotaConfigId: pagament.quotaConfig.id,
            createdAt: pagament.createdAt.toISOString(),
            updatedAt: pagament.updatedAt.toISOString(),
        };
    }

    private mapToMeDTO(pagament: PagamentWithRelations): MePagamentResponseDTO {
        return {
            id: pagament.id,
            preu: pagament.preu,
            estat: pagament.estat,
            dataPagament: pagament.dataPagament?.toISOString() ?? null,
            dataLimit: pagament.dataLimit.toISOString(),
            concepte: pagament.concepte,
            metodePagament: pagament.metodePagament,
            periodeFacturacio: pagament.periodeFacturacio,
            // Data de creació del pagament: s'exposa explícitament perquè el llistat
            // de l'usuari la pugui mostrar.
            createdAt: pagament.createdAt.toISOString(),
        };
    }

    // DTO del llistat administratiu: afegeix les dades de l'usuari i de la quota config.
    private mapToListDTO(pagament: PagamentWithListRelations): PagamentListResponseDTO {
        const usuariNom = [pagament.usuari.nom, pagament.usuari.cognom1, pagament.usuari.cognom2]
            .filter((part): part is string => Boolean(part && part.trim()))
            .join(' ');

        return {
            id: pagament.id,
            preu: pagament.preu,
            estat: pagament.estat,
            dataPagament: pagament.dataPagament?.toISOString() ?? null,
            dataLimit: pagament.dataLimit.toISOString(),
            concepte: pagament.concepte,
            metodePagament: pagament.metodePagament,
            tipusSequencia: pagament.tipusSequencia,
            periodeFacturacio: pagament.periodeFacturacio,
            numeroIntent: pagament.numeroIntent,
            idExtremAExtrem: pagament.idExtremAExtrem,
            remesaId: pagament.remesaId,
            remesaNom: pagament.remesa?.nom ?? null,
            pagamentReintentatId: pagament.pagamentReintentatId,
            retornatEl: pagament.retornatEl?.toISOString() ?? null,
            motiuRetorn: pagament.motiuRetorn,
            usuariId: pagament.usuari.id,
            usuariNumeroSoci: pagament.usuari.numeroSoci,
            usuariEmail: pagament.usuari.emailPrincipal,
            usuariNom: usuariNom || null,
            quotaConfigId: pagament.quotaConfig.id,
            quotaConfigNom: pagament.quotaConfig.nom,
            quotaConfigTipus: pagament.quotaConfig.tipus,
            categoriaId: pagament.quotaConfig.categoria.id,
            categoriaTipus: pagament.quotaConfig.categoria.tipus,
            createdAt: pagament.createdAt.toISOString(),
            updatedAt: pagament.updatedAt.toISOString(),
        };
    }

    async createByCategories(
        type: string,
        dto: CreatePagamentsByCategoriesDTO,
    ): Promise<GeneracioPagamentsResponseDTO> {
        const tipus = this.parseType(type);
        const categoriaIds = [...new Set(dto.categoriaIds ?? [])];

        if (categoriaIds.length === 0) {
            throw new Error('Cal indicar almenys una categoria.');
        }

        // Període facturat dels rebuts que es creuen.
        const periodeFacturacio = validatePeriodeFacturacio(dto.periodeFacturacio);

        const { categories, faltants } = await this.prepareCategories(categoriaIds, tipus);

        // Les categories sense quota config activa no es facturen: s'ometen i
        // s'informa del motiu, en lloc d'impedir la generació de la resta.
        const categoriesFacturables = categories.filter((categoria) => categoria.quotaConfig !== null);

        // Si no hi ha cap usuari elegible (per exemple, perquè tots són
        // administradors), no hi ha res a generar. Si en canvi les categories no
        // tenen quota activa, no és un error: es reporten a la resposta.
        const usuarisElegibles = categoriesFacturables.reduce(
            (total, categoria) => total + categoria.usuaris.length,
            0,
        );
        if (usuarisElegibles === 0 && faltants.length === 0) {
            throw new Error('No hi ha usuaris no administradors associats a les categories indicades.');
        }

        const dataLimit = this.computeDataLimit();
        const createInputs: {
            id: string;
            usuariId: string;
            quotaConfigId: string;
            preu: number;
            dataLimit: Date;
            concepte: string;
            periodeFacturacio: string;
            numeroIntent: number;
            metodePagament: TMetodePagament;
            tipusSequencia: TTipusSequencia;
            idExtremAExtrem: string;
        }[] = [];

        let omesosJaExistents = 0;

        for (const categoria of categoriesFacturables) {
            // Aquí ja se sap que totes les categories tenen quota config activa.
            const quotaConfig = categoria.quotaConfig!;
            const concepte = this.formatConcepte(tipus, categoria.tipus, periodeFacturacio);

            // Idempotència: si l'usuari ja té un rebut del mateix període (amb un
            // estat diferent d'ANULLAT), no se li'n crea un altre.
            const usuariIds = categoria.usuaris.map((usuari) => usuari.id);
            const jaTenenPagament = new Set(
                await this.pagamentRepository.findUsuarisAmbPagamentDelPeriode(
                    usuariIds,
                    quotaConfig.id,
                    periodeFacturacio,
                ),
            );

            // Intent que correspon a cada usuari: si ja té rebuts del mateix
            // període (per exemple, un d'anul·lat, que no bloqueja el cobrament),
            // el rebut nou ha de dur un intent nou. L'índex únic
            // (usuariId, quotaConfigId, periodeFacturacio, numeroIntent) ho exigeix.
            const intentsPerUsuari = await this.pagamentRepository.findMaxNumeroIntentPerUsuari(
                categoria.usuaris.map((usuari) => usuari.id),
                quotaConfig.id,
                periodeFacturacio,
            );

            for (const usuari of categoria.usuaris) {
                if (jaTenenPagament.has(usuari.id)) {
                    omesosJaExistents++;
                    continue;
                }

                // L'id es genera aquí per poder calcular l'EndToEndId del rebut
                // (l'identificador únic dins de la remesa SEPA).
                const id = randomUUID();

                createInputs.push({
                    id,
                    usuariId: usuari.id,
                    quotaConfigId: quotaConfig.id,
                    preu: await this.computePreu(quotaConfig.preuBase, usuari.id),
                    dataLimit,
                    concepte,
                    periodeFacturacio,
                    numeroIntent: (intentsPerUsuari.get(usuari.id) ?? 0) + 1,
                    // El mètode de pagament el mana l'usuari i la seqüència, la quota.
                    metodePagament: usuari.metodePagamentDefecte,
                    tipusSequencia: quotaConfig.tipusSequenciaDefecte,
                    idExtremAExtrem: buildEndToEndId(id),
                });
            }
        }

        if (createInputs.length === 0) {
            // Tots els rebuts elegibles ja existien per al mateix període: no és
            // un error, sinó que no hi ha res nou a crear.
            return {
                creats: 0,
                omesosJaExistents,
                omesosSenseQuotaActiva: faltants,
            };
        }

        await this.pagamentRepository.createMany(createInputs);

        return {
            creats: createInputs.length,
            omesosJaExistents,
            omesosSenseQuotaActiva: faltants,
        };
    }

    // Previsualització de la generació: diu quines combinacions tipus + categoria
    // no tenen quota config activa i quantos pagaments es crearien per categoria.
    async previewByCategories(
        type: string,
        dto: CreatePagamentsByCategoriesDTO,
    ): Promise<PagamentsPreviewResponseDTO> {
        const tipus = this.parseType(type);
        const categoriaIds = [...new Set(dto.categoriaIds ?? [])];

        if (categoriaIds.length === 0) {
            throw new Error('Cal indicar almenys una categoria.');
        }

        const periodeFacturacio = validatePeriodeFacturacio(dto.periodeFacturacio);

        const { categories, faltants } = await this.prepareCategories(categoriaIds, tipus);

        const resum: ResumCategoriaDTO[] = [];

        for (const categoria of categories) {
            if (!categoria.quotaConfig) continue;

            // Usuaris que ja tenen un rebut del mateix període: no se'ls generarà
            // un altre (idempotència).
            const jaTenenPagament = new Set(
                await this.pagamentRepository.findUsuarisAmbPagamentDelPeriode(
                    categoria.usuaris.map((usuari) => usuari.id),
                    categoria.quotaConfig.id,
                    periodeFacturacio,
                ),
            );

            resum.push({
                categoriaId: categoria.id,
                categoriaTipus: categoria.tipus,
                quotaConfigId: categoria.quotaConfig.id,
                quotaConfigNom: categoria.quotaConfig.nom,
                preuBase: categoria.quotaConfig.preuBase,
                numUsuaris: categoria.usuaris.length,
                numUsuarisJaExistents: jaTenenPagament.size,
            });
        }

        return {
            tipus,
            combinacionsFaltants: faltants,
            resum,
        };
    }

    // Prepara les categories per generar pagaments: comprova que existeixen, queda
    // només la quota config activa del tipus demanat i descarta els usuaris
    // administradors (que no es facturen).
    private async prepareCategories(
        categoriaIds: string[],
        tipus: TQuota,
    ): Promise<{ categories: PreparedCategory[]; faltants: CombinacioFaltantDTO[] }> {
        const categories = await this.pagamentRepository.findCategoriesWithUsersAndConfigs(categoriaIds, tipus);
        const foundIds = new Set(categories.map((c) => c.id));
        const missingIds = categoriaIds.filter((id) => !foundIds.has(id));
        if (missingIds.length > 0) {
            throw new Error(`Categoria/s no trobada/s: ${missingIds.join(', ')}.`);
        }

        // Els usuaris administradors no han de generar pagaments. L'estat d'admin només
        // viu al claim `admin` de Firebase, així que es consulta la llista de UIDs admin
        // (cachejada) i es descarten els usuaris que en formen part. Un usuari sense
        // firebaseUid no ha iniciat mai sessió i, per tant, no pot ser administrador.
        const adminUids = await this.adminClaimsService.getAdminUids();

        const prepared: PreparedCategory[] = [];
        const faltants: CombinacioFaltantDTO[] = [];

        for (const categoria of categories) {
            const quotaConfig = categoria.quotaConfigs[0] ?? null;

            if (!quotaConfig) {
                faltants.push({
                    categoriaId: categoria.id,
                    categoriaTipus: categoria.tipus,
                    tipus,
                });
            }

            prepared.push({
                id: categoria.id,
                tipus: categoria.tipus,
                quotaConfig,
                usuaris: categoria.usuaris
                    .filter((usuari) => !usuari.firebaseUid || !adminUids.has(usuari.firebaseUid))
                    .map((usuari) => ({
                        id: usuari.id,
                        metodePagamentDefecte: usuari.metodePagamentDefecte,
                    })),
            });
        }

        return { categories: prepared, faltants };
    }

    async markPaid(dto: UpdatePagamentsEstatDTO): Promise<number> {
        const { where, ids } = await this.resolveSelection(dto);

        await this.assertAllPending(where, ids);

        // En marcar el pagament com a pagat s'assigna la data actual: així queda
        // reflectit quan s'ha pagat.
        return this.pagamentRepository.updateEstatByWhere(where, TEstat.PAGAT, new Date());
    }

    async markCanceled(dto: UpdatePagamentsEstatDTO): Promise<number> {
        const { where, ids } = await this.resolveSelection(dto);

        await this.assertAllPending(where, ids);

        // Un pagament cancel·lat no té data de pagament: només es canvia l'estat.
        return this.pagamentRepository.updateEstatByWhere(where, TEstat.ANULLAT);
    }

    async deleteMany(dto: DeletePagamentsDTO): Promise<{ deleted: number; ambRemesa: number }> {
        const { where, ids, filters } = await this.resolveSelection(dto);

        // Per seguretat no es permet esborrar tota la taula: si la selecció ve de
        // filtres, com a mínim un ha de ser actiu. Una llista explícita d'ids sí que
        // es pot esborrar sense filtres.
        if (!ids && (!filters || !hasActivePagamentFilters(filters))) {
            throw new Error('Cal filtrar la llista per poder eliminar els pagaments.');
        }

        // Els pagaments que ja formen part d'una remesa no s'esborren.
        const ambRemesa = await this.pagamentRepository.countAmbRemesa(where);
        const deleted = await this.pagamentRepository.deleteByWhere(where);

        return { deleted, ambRemesa };
    }

    // Edita un rebut pendent: l'import i el mètode de pagament (per exemple, un
    // descompte o un canvi a efectiu).
    // Detall complet d'un rebut: tota la informació que necessita l'administrador
    // per decidir què fer amb el pagament.
    async getDetall(id: string): Promise<PagamentDetallDTO> {
        const pagament = await this.pagamentRepository.findByIdWithDetall(id);
        if (!pagament) {
            throw new Error('El pagament no existeix.');
        }

        const reintents = await this.pagamentRepository.findReintents(pagament.id);

        const usuariNom = [pagament.usuari.nom, pagament.usuari.cognom1, pagament.usuari.cognom2]
            .filter((part): part is string => Boolean(part && part.trim()))
            .join(' ');

        return {
            id: pagament.id,
            preu: pagament.preu,
            estat: pagament.estat,
            dataPagament: pagament.dataPagament?.toISOString() ?? null,
            dataLimit: pagament.dataLimit.toISOString(),
            concepte: pagament.concepte,
            metodePagament: pagament.metodePagament,
            tipusSequencia: pagament.tipusSequencia,
            periodeFacturacio: pagament.periodeFacturacio,
            numeroIntent: pagament.numeroIntent,
            idExtremAExtrem: pagament.idExtremAExtrem,
            remesaId: pagament.remesaId,
            remesaNom: pagament.remesa?.nom ?? null,
            remesaIdMissatge: pagament.remesa?.idMissatge ?? null,
            remesaEstat: pagament.remesa?.estat ?? null,
            pagamentReintentatId: pagament.pagamentReintentatId,
            retornatEl: pagament.retornatEl?.toISOString() ?? null,
            motiuRetorn: pagament.motiuRetorn,
            usuariId: pagament.usuari.id,
            usuariNumeroSoci: pagament.usuari.numeroSoci,
            usuariEmail: pagament.usuari.emailPrincipal,
            usuariNom: usuariNom || null,
            usuariIban: pagament.usuari.iban,
            usuariNomTitularCompte: pagament.usuari.nomTitularCompte,
            usuariDniTitularCompte: pagament.usuari.dniTitularCompte,
            usuariMetodePagamentDefecte: pagament.usuari.metodePagamentDefecte,
            quotaConfigId: pagament.quotaConfig.id,
            quotaConfigNom: pagament.quotaConfig.nom,
            quotaConfigTipus: pagament.quotaConfig.tipus,
            quotaConfigPreuBase: pagament.quotaConfig.preuBase,
            categoriaId: pagament.quotaConfig.categoria.id,
            categoriaTipus: pagament.quotaConfig.categoria.tipus,
            reintents,
            createdAt: pagament.createdAt.toISOString(),
            updatedAt: pagament.updatedAt.toISOString(),
        };
    }

    async update(id: string, dto: UpdatePagamentDTO): Promise<PagamentListResponseDTO> {
        const pagament = await this.pagamentRepository.findByIdWithRelations(id);
        if (!pagament) {
            throw new Error('El pagament no existeix.');
        }

        if (pagament.estat !== TEstat.PENDENT) {
            throw new Error('Només es pot editar un pagament en estat PENDENT.');
        }

        const data: Prisma.PagamentUpdateInput = {};

        if (dto.preu !== undefined) {
            if (!Number.isFinite(dto.preu) || dto.preu <= 0) {
                throw new Error('L’import del pagament ha de ser un número major que zero.');
            }
            data.preu = Math.round((dto.preu + Number.EPSILON) * 100) / 100;
        }

        if (dto.metodePagament !== undefined) {
            data.metodePagament = dto.metodePagament as TMetodePagament;
        }

        if (Object.keys(data).length === 0) {
            throw new Error('No s’ha indicat cap camp per editar.');
        }

        const actualitzat = await this.pagamentRepository.update(id, data);
        return this.mapToListDTO(actualitzat);
    }

    // Marca un rebut com a retornat pel banc. Un rebut retornat conserva la
    // remesa a la què pertanyia (traçabilitat) i deixa de tenir data de pagament.
    async marcarRetornat(id: string, dto: MarcarRetornatDTO): Promise<PagamentListResponseDTO> {
        const pagament = await this.pagamentRepository.findByIdWithRelations(id);
        if (!pagament) {
            throw new Error('El pagament no existeix.');
        }

        if (pagament.estat !== TEstat.PAGAT) {
            throw new Error('Només es pot marcar com a retornat un pagament que estigui pagat.');
        }

        const actualitzat = await this.pagamentRepository.update(id, {
            estat: TEstat.RETORNAT,
            retornatEl: new Date(),
            dataPagament: null,
            motiuRetorn: dto.motiu?.trim() || null,
        });

        return this.mapToListDTO(actualitzat);
    }

    // Reintenta el cobrament d'un rebut retornat. El rebut nou és una fila
    // nova (amb el seu propi EndToEndId), perquè el mateix rebut no es pot
    // tornar a enviar a la banca.
    async reintentar(id: string, dto: ReintentarPagamentDTO): Promise<PagamentListResponseDTO> {
        const original = await this.pagamentRepository.findByIdWithRelations(id);
        if (!original) {
            throw new Error('El pagament no existeix.');
        }

        if (original.estat !== TEstat.RETORNAT) {
            throw new Error('Només es pot reintentar el cobrament d’un pagament retornat.');
        }

        const reintentActiu = await this.pagamentRepository.findReintentActiu(original.id);
        if (reintentActiu) {
            throw new Error('Aquest pagament ja té un reintent actiu.');
        }

        const numeroIntent = await this.pagamentRepository.findMaxNumeroIntent(
            original.usuariId,
            original.quotaConfigId,
            original.periodeFacturacio,
        ) + 1;

        // El concepte indica que és un reintent i, si escau, la comissió.
        let concepte = `Reintent - ${original.concepte}`;
        if (dto.notaComissio?.trim()) {
            concepte = `${concepte} (${dto.notaComissio.trim()})`;
        }
        concepte = concepte.slice(0, MAX_CONCEPTE_LENGTH);

        const preu = dto.preu !== undefined ? dto.preu : original.preu;
        if (!Number.isFinite(preu) || preu <= 0) {
            throw new Error('L’import del pagament ha de ser un número major que zero.');
        }

        const jaPagat = dto.jaPagat === true;
        const nouId = randomUUID();

        // El mètode de pagament del reintent ha de ser un dels del mètode SEPA.
        if (!Object.values(TMetodePagament).includes(dto.metodePagament as TMetodePagament)) {
            throw new Error(`Mètode de pagament invàlid: ${dto.metodePagament}.`);
        }

        const nou = await this.pagamentRepository.create({
            id: nouId,
            usuariId: original.usuariId,
            quotaConfigId: original.quotaConfigId,
            preu: Math.round((preu + Number.EPSILON) * 100) / 100,
            dataLimit: original.dataLimit,
            concepte,
            periodeFacturacio: original.periodeFacturacio,
            numeroIntent,
            metodePagament: dto.metodePagament as TMetodePagament,
            tipusSequencia: original.tipusSequencia,
            idExtremAExtrem: buildEndToEndId(nouId),
            pagamentReintentatId: original.id,
            estat: jaPagat ? TEstat.PAGAT : TEstat.PENDENT,
            ...(jaPagat ? { dataPagament: new Date() } : {}),
        });

        return this.mapToListDTO(nou);
    }

    // Resol la selecció del client: o bé uns ids concrets, o bé un filtre (per
    // exemple, tots els pagaments que hi ha a la llista filtrada, encara que no
    // estiguin carregats). Els filtres rebuts es validen abans d'aplicar-los.
    private async resolveSelection(dto: {
        ids?: string[] | undefined;
        filtres?: PagamentsPaginatsFiltersDTO | undefined;
    }): Promise<{ where: Prisma.PagamentWhereInput; ids?: string[]; filters?: PagamentsPaginatsFiltersDTO }> {
        const ids = [...new Set(dto.ids ?? [])];
        if (ids.length > 0) {
            return { where: { id: { in: ids } }, ids };
        }

        if (dto.filtres) {
            const filters = parsePagamentFilters(dto.filtres as Record<string, unknown>);
            return { where: await this.buildWhere(filters), filters };
        }

        throw new Error('Cal indicar almenys un pagament.');
    }

    /**
     * Construeix el filtre de Prisma dels pagaments.
     *
     * El filtre pel nom de la remesa («remesaNom») no es pot aplicar a la base
     * de dades perquè ha de ser insensible als accents: es calculen els ids de
     * les remeses que coincideixen (RemesaSearchService) i es filtra per ells.
     */
    // Construeix el filtre de Prisma. La condició base (per exemple, «només els
    // pagaments d'aquest usuari») s'uneix amb els filtres: mai es pot saltar.
    private async buildWhere(
        filters: PagamentsPaginatsFiltersDTO,
        base?: Prisma.PagamentWhereInput,
    ): Promise<Prisma.PagamentWhereInput> {
        const where = buildPagamentWhere(filters);
        const conditions: Prisma.PagamentWhereInput[] = [];

        if (base) conditions.push(base);

        // El filtre «remesaNom» NO es resol aquí: ha de ser insensible als accents i la
        // base de dades no ho pot fer. El resol RemesaSearchService.
        if (filters.remesaNom) {
            const remesaIds = await this.remesaSearchService.idsAmbNom(filters.remesaNom);
            conditions.push({ remesaId: { in: remesaIds } });
        }

        if (conditions.length === 0) return where;

        return { AND: [where, ...conditions] };
    }

    // Comprova que tots els pagaments indicats existeixin i estiguin en estat PENDENT.
    // Si n'hi ha algun que no, no es canvia cap: l'error es tradueix a HTTP 400.
    private async assertAllPending(where: Prisma.PagamentWhereInput, ids?: string[]): Promise<void> {
        if (ids) {
            const existents = await this.pagamentRepository.findByIds(ids);
            const found = new Set(existents.map((pagament) => pagament.id));

            const missing = ids.filter((id) => !found.has(id));
            if (missing.length > 0) {
                const shown = missing.slice(0, 5).join(', ');
                const suffix = missing.length > 5 ? ` (i ${missing.length - 5} més)` : '';
                throw new Error(`Aquests pagaments no existeixen: ${shown}${suffix}.`);
            }
        }

        const notPending = await this.pagamentRepository.countNotPending(where);
        if (notPending > 0) {
            throw new Error(
                `Tots els pagaments han d'estar en estat PENDENT: ${notPending} no ho estan.`,
            );
        }
    }

    async getByUsuariId(usuariId: string): Promise<PagamentResponseDTO[]> {
        const pagaments = await this.pagamentRepository.findByUsuariId(usuariId);
        return pagaments.map((p) => this.mapToDTO(p));
    }

    async getCurrentPagaments(firebaseUid: string): Promise<MePagamentResponseDTO[]> {
        const pagaments = await this.pagamentRepository.findByFirebaseUid(firebaseUid);
        return pagaments.map((p) => this.mapToMeDTO(p));
    }

    // Els pagaments de l'usuari autenticat, paginats i filtrats («els meus
    // pagaments»). La condició de l'usuari s'uneix amb els filtres, de manera
    // que un soci només veu els seus rebuts mai els d'un altre.
    async obtenirMePagamentsPaginats(params: {
        limit: number;
        cursor?: string | undefined;
        filters: PagamentsPaginatsFiltersDTO;
        firebaseUid: string;
    }): Promise<PaginatedMePagamentsResponseDTO> {
        const where = await this.buildWhere(params.filters, { usuari: { firebaseUid: params.firebaseUid } });

        let cursor = undefined;
        if (params.cursor) {
            const decoded = decodePagamentCursor(params.cursor);
            // Un cursor amb un format invàlid o que ja no forma part del filtre
            // es tradueix a HTTP 400 perquè el client reiniciï la llista.
            if (!decoded || !(await this.pagamentRepository.cursorExists(where, decoded))) {
                throw new InvalidCursorError();
            }
            cursor = decoded;
        }

        const { items, nextCursor } = await this.pagamentRepository.findPaginated({
            limit: params.limit,
            cursor,
            where,
        });

        const total = await this.pagamentRepository.count(where);

        return {
            data: items.map((pagament) => this.mapToMeDTO(pagament)),
            nextCursor,
            total,
        };
    }

    async obtenirPagamentsPaginats(params: {
        limit: number;
        cursor?: string | undefined;
        filters: PagamentsPaginatsFiltersDTO;
    }): Promise<PaginatedPagamentsResponseDTO> {
        const where = await this.buildWhere(params.filters);

        let cursor = undefined;
        if (params.cursor) {
            const decoded = decodePagamentCursor(params.cursor);
            // Un cursor amb un format invàlid o que ja no forma part del filtre
            // es tradueix a HTTP 400 perquè el client reiniciï la llista.
            if (!decoded || !(await this.pagamentRepository.cursorExists(where, decoded))) {
                throw new InvalidCursorError();
            }
            cursor = decoded;
        }

        const { items, nextCursor } = await this.pagamentRepository.findPaginated({
            limit: params.limit,
            cursor,
            where,
        });

        const total = await this.pagamentRepository.count(where);

        return {
            data: items.map((pagament) => this.mapToListDTO(pagament)),
            nextCursor,
            total,
        };
    }
}
