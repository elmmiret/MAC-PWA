import { randomUUID } from 'node:crypto';
import { Prisma, TEstat, TEstatRemesa, TMetodePagament, TQuota } from '@prisma/client';
import type {
    ConciliarRemesaDTO,
    CreateRemesaDTO,
    PaginatedRemesesResponseDTO,
    RemesaDetallDTO,
    RemesaFiltresDTO,
    RemesaPagamentDTO,
    RemesaPagamentExclosDTO,
    RemesaPreviewResponseDTO,
    RemesaResponseDTO,
    RemesesPaginatsFiltersDTO,
} from 'shared';
import {
    RemesaRepository,
    decodeRemesaCursor,
    type RemesaPagamentRow,
} from '../repositories/remesa.repository.js';
import { ConfiguracioClubService } from './configuracioClub.service.js';
import { RemesaSearchService } from './remesaSearch.service.js';
import { buildRemesaWhere } from './remesaFilters.service.js';
import { InvalidCursorError, NotFoundError } from '../utils/errors.js';
import { MAX_REMESA_NOM_LENGTH } from '../config/sepa.js';
import { isValidDateOnly, formatTimestampInAppTimeZone } from '../utils/zoned-date.js';
import { sumCents } from '../utils/sepa/amount.js';
import { MOTIUS_EXCLUSIO, motiusExclusio, normalitzaDadesBancaries } from '../utils/sepa/elegibilitat.js';
import { buildMsgId } from '../utils/sepa/identifiers.js';
import { buildPain008, type RemesaClub, type RemesaPagament } from '../utils/sepa/pain008.js';

export class RemesaService {
    private remesaRepository: RemesaRepository;
    private configuracioClubService: ConfiguracioClubService;
    private remesaSearchService: RemesaSearchService;

    constructor() {
        this.remesaRepository = new RemesaRepository();
        this.configuracioClubService = new ConfiguracioClubService();
        this.remesaSearchService = new RemesaSearchService();
    }

    /**
     * Previsualització d'una remesa: quins rebuts hi entren, quins queden fora
     * i per què. No crea res.
     */
    async preview(dto: RemesaFiltresDTO): Promise<RemesaPreviewResponseDTO> {
        const { valids, exclusos } = await this.prepararCandidats(dto);

        return {
            pagamentsValids: valids,
            pagamentsExclusos: exclusos,
            // L'import es calcula en cèntims perquè la suma del fitxer XML (CtrlSum)
            // sigui exacta.
            importTotal: sumCents(valids.map((pagament) => pagament.preu)) / 100,
            nombrePagaments: valids.length,
        };
    }

    /**
     * Crea la remesa: genera el fitxer XML, crea la remesa i hi mou els rebuts
     * dins d'una transacció.
     */
    async create(dto: CreateRemesaDTO): Promise<RemesaResponseDTO> {
        const nom = dto.nom?.trim() ?? '';
        if (!nom) {
            throw new Error('Cal indicar el nom de la remesa.');
        }
        if (nom.length > MAX_REMESA_NOM_LENGTH) {
            throw new Error(`El nom de la remesa no pot tenir més de ${MAX_REMESA_NOM_LENGTH} caràcters.`);
        }

        if (!isValidDateOnly(dto.dataCobrament ?? '')) {
            throw new Error('La data de cobrament ha de ser una data vàlida (AAAA-MM-DD).');
        }

        // Sense les dades del creditor no es pot construir el fitxer XML.
        const configuracio = await this.configuracioClubService.get();
        if (!configuracio) {
            throw new Error('Cal configurar les dades SEPA del club abans de generar una remesa.');
        }

        const { valids } = await this.prepararCandidats(dto);
        if (valids.length === 0) {
            throw new Error('No hi ha cap rebut elegible per a la remesa.');
        }

        const id = randomUUID();
        // El MsgId del fitxer XML: «REM» + la marca de temps + 12 caràcters de l'id.
        const idMissatge = buildMsgId(id, new Date());

        await this.remesaRepository.createWithPagaments({
            id,
            idMissatge,
            nom,
            dataCobrament: new Date(`${dto.dataCobrament}T00:00:00.000Z`),
            importTotal: sumCents(valids.map((pagament) => pagament.preu)) / 100,
            pagamentIds: valids.map((pagament) => pagament.id),
        });

        const remesa = await this.remesaRepository.findByIdResumen(id);
        if (!remesa) {
            throw new Error('No s’ha pogut crear la remesa.');
        }

        return this.mapToDTO(remesa);
    }

    // Detall d'una remesa amb els seus rebuts.
    /**
     * Detall d'una remesa.
     *
     * Els rebuts NO s'inclouen: es demanen a la llista paginada de pagaments
     * filtrada per remesa, de manera que una remesa amb molts rebuts no obliga
     * a carregar-los tots d'un cop.
     */
    async getById(id: string): Promise<RemesaDetallDTO> {
        const remesa = await this.remesaRepository.findByIdResumen(id);
        if (!remesa) {
            throw new NotFoundError('Remesa no trobada.');
        }

        return this.mapToDTO(remesa);
    }

    /**
     * Fitxer XML de la remesa (pain.008.001.02).
     *
     * Es genera a partir de les dades desades, de manera que el fitxer que
     * s'envia al banc i el que es torna a descarregar són sempre el mateix.
     */
    async getXml(id: string): Promise<{ xml: string; idMissatge: string }> {
        // El XML es genera a partir dels rebuts i de les dades bancàries dels
        // socis, així que aquí sí que cal la consulta completa.
        const remesa = await this.remesaRepository.findById(id);
        if (!remesa) {
            throw new NotFoundError('Remesa no trobada.');
        }

        // Una remesa anul·lada ja no té els seus rebuts (s'han alliberat), de
        // manera que el fitxer XML seria buit i no coincidiria amb els totals
        // desats. Per això no es pot tornar a generar.
        if (remesa.estat === TEstatRemesa.ANULLADA) {
            throw new Error('No es pot generar el fitxer XML d’una remesa anul·lada.');
        }

        const configuracio = await this.configuracioClubService.get();
        if (!configuracio) {
            throw new Error('Cal configurar les dades SEPA del club per generar el fitxer XML.');
        }

        const pagaments = remesa.pagaments.map((pagament) => this.toXmlPagament(pagament));

        const xml = buildPain008({
            idMissatge: remesa.idMissatge,
            nombrePagaments: remesa.nombrePagaments,
            importTotal: remesa.importTotal,
            dataCobrament: this.formatDateOnly(remesa.dataCobrament),
            creDtTm: formatTimestampInAppTimeZone(remesa.createdAt),
            pagaments,
            club: this.toClub(configuracio),
        });

        return { xml, idMissatge: remesa.idMissatge };
    }

    // Marca la remesa com a enviada al banc.
    async marcarEnviada(id: string): Promise<RemesaResponseDTO> {
        const remesa = await this.remesaRepository.findByIdResumen(id);
        if (!remesa) {
            throw new NotFoundError('Remesa no trobada.');
        }

        if (remesa.estat !== TEstatRemesa.GENERADA) {
            throw new Error('Només es pot marcar com a enviada una remesa que encara no s’ha enviat.');
        }

        await this.remesaRepository.updateEstat(id, {
            estat: TEstatRemesa.ENVIADA,
            enviatEl: new Date(),
        });

        return this.mapToDTO(await this.requireRemesa(id));
    }

    /**
     * Anul·la la remesa: els rebuts tornen a l'estat PENDENT i es deslliguen,
     * de manera que es poden tornar a facturar en una altra remesa.
     */
    async anular(id: string): Promise<RemesaResponseDTO> {
        const remesa = await this.remesaRepository.findByIdResumen(id);
        if (!remesa) {
            throw new NotFoundError('Remesa no trobada.');
        }

        if (remesa.estat === TEstatRemesa.ANULLADA) {
            throw new Error('La remesa ja està anul·lada.');
        }

        if (remesa.estat === TEstatRemesa.CONCILIADA) {
            throw new Error('No es pot anul·lar una remesa que ja està conciliada.');
        }

        await this.remesaRepository.alliberarPagaments(id);
        await this.remesaRepository.updateEstat(id, { estat: TEstatRemesa.ANULLADA });

        return this.mapToDTO(await this.requireRemesa(id));
    }

    /**
     * Concilia la remesa amb el resultat del banc: els rebuts que el banc ha
     * retornat passen a RETORNAT i la resta a PAGAT.
     */
    async conciliar(
        id: string,
        dto: ConciliarRemesaDTO,
    ): Promise<{ remesa: RemesaResponseDTO; pagats: number; retornats: number }> {
        const remesa = await this.remesaRepository.findByIdResumen(id);
        if (!remesa) {
            throw new NotFoundError('Remesa no trobada.');
        }

        if (remesa.estat !== TEstatRemesa.ENVIADA) {
            throw new Error('Només es pot conciliar una remesa que ja s’ha enviat al banc.');
        }

        const retornats = dto.pagamentsRetornats ?? [];

        // Els rebuts retornats han de pertànyer a la remesa: un rebut d'una altra
        // remesa no es pot conciliar aquí.
        if (retornats.length > 0) {
            const ids = retornats.map((retornat) => retornat.pagamentId);
            const trobats = await this.remesaRepository.countPagamentsDeRemesa(ids, id);
            if (trobats !== ids.length) {
                const desconeguts = ids.length - trobats;
                throw new Error(`Aquests rebuts no pertanyen a la remesa: ${desconeguts}.`);
            }
        }

        const resultat = await this.remesaRepository.conciliarPagaments({ remesaId: id, retornats });

        await this.remesaRepository.updateEstat(id, {
            estat: TEstatRemesa.CONCILIADA,
            conciliatEl: new Date(),
        });

        return {
            remesa: this.mapToDTO(await this.requireRemesa(id)),
            pagats: resultat.pagats,
            retornats: resultat.retornats,
        };
    }

    // Llistat paginat i filtrat de les remeses.
    async obtenirPaginats(params: {
        limit: number;
        cursor?: string | undefined;
        filters: RemesesPaginatsFiltersDTO;
    }): Promise<PaginatedRemesesResponseDTO> {
        const where = await this.buildWhere(params.filters);

        let cursor = undefined;
        if (params.cursor) {
            const decoded = decodeRemesaCursor(params.cursor);
            // Un cursor amb un format invàlid o que ja no forma part del filtre
            // es tradueix a HTTP 400 perquè el client reiniciï la llista.
            if (!decoded || !(await this.remesaRepository.cursorExists(where, decoded))) {
                throw new InvalidCursorError();
            }
            cursor = decoded;
        }

        const { items, nextCursor } = await this.remesaRepository.findPaginated({
            limit: params.limit,
            cursor,
            where,
        });

        const total = await this.remesaRepository.count(where);

        return {
            data: items.map((remesa) => this.mapToDTO(remesa)),
            nextCursor,
            total,
        };
    }

    /**
     * Construeix el filtre de Prisma de les remeses.
     *
     * La cerca textual («cerca») no es pot aplicar a la base de dades perquè ha
     * de ser insensible als accents: es calculen els ids de les remeses que
     * coincideixen (RemesaSearchService) i es filtra per ells.
     */
    private async buildWhere(filters: RemesesPaginatsFiltersDTO): Promise<Prisma.RemesaWhereInput> {
        const where = buildRemesaWhere(filters);

        if (!filters.cerca) return where;

        const remesaIds = await this.remesaSearchService.idsAmbCerca(filters.cerca);
        return { AND: [where, { id: { in: remesaIds } }] };
    }

    /**
     * Reparteix els rebuts candidats entre els que poden entrar a la remesa i
     * els que queden fora, amb el motiu exacte de cada exclusions.
     */
    private async prepararCandidats(filters: RemesaFiltresDTO): Promise<{
        valids: RemesaPagamentDTO[];
        exclusos: RemesaPagamentExclosDTO[];
    }> {
        const candidates = await this.remesaRepository.findCandidates({
            pagamentIds: filters.pagamentIds,
            periodeFacturacio: filters.periodeFacturacio,
            tipus: filters.tipus as TQuota | undefined,
        });

        const valids: RemesaPagamentDTO[] = [];
        const exclusos: RemesaPagamentExclosDTO[] = [];

        for (const candidat of candidates) {
            const motius = this.motiusDelCandidat(candidat);
            const dades = this.mapToPagamentDTO(candidat);

            if (motius.length === 0) {
                valids.push(dades);
            } else {
                exclusos.push({
                    id: dades.id,
                    preu: dades.preu,
                    concepte: dades.concepte,
                    motius,
                    usuariNumeroSoci: dades.usuariNumeroSoci,
                    usuariNom: dades.usuariNom,
                    usuariEmail: dades.usuariEmail,
                });
            }
        }

        return { valids, exclusos };
    }

    // Motius pels quals un rebut no pot entrar a la remesa.
    private motiusDelCandidat(candidat: RemesaPagamentRow): string[] {
        const motius: string[] = [];

        if (candidat.estat !== TEstat.PENDENT) {
            motius.push(MOTIUS_EXCLUSIO.estatNoPendent);
        }

        if (candidat.metodePagament !== TMetodePagament.SEPA) {
            motius.push(MOTIUS_EXCLUSIO.metodeNoSepa);
        }

        motius.push(
            ...motiusExclusio(
                {
                    iban: candidat.usuari.iban,
                    nomTitularCompte: candidat.usuari.nomTitularCompte,
                    nifTitularCompte: candidat.usuari.nifTitularCompte,
                    idMandat: candidat.usuari.idMandat,
                    dataSignaturaMandat: candidat.usuari.dataSignaturaMandat,
                },
                candidat.preu,
                candidat.idExtremAExtrem,
                candidat.remesaId !== null,
            ),
        );

        return motius;
    }

    // Rebut amb les dades que surten al fitxer XML i a la previsualització.
    private mapToPagamentDTO(pagament: RemesaPagamentRow): RemesaPagamentDTO {
        const dades = normalitzaDadesBancaries({
            iban: pagament.usuari.iban,
            nomTitularCompte: pagament.usuari.nomTitularCompte,
            nifTitularCompte: pagament.usuari.nifTitularCompte,
            idMandat: pagament.usuari.idMandat,
            dataSignaturaMandat: pagament.usuari.dataSignaturaMandat,
        });

        const nom = [pagament.usuari.nom, pagament.usuari.cognom1, pagament.usuari.cognom2]
            .filter((part): part is string => Boolean(part && part.trim()))
            .join(' ');

        return {
            id: pagament.id,
            preu: pagament.preu,
            concepte: pagament.concepte,
            idExtremAExtrem: pagament.idExtremAExtrem ?? '',
            tipusSequencia: pagament.tipusSequencia,
            estat: pagament.estat,
            retornatEl: pagament.retornatEl?.toISOString() ?? null,
            motiuRetorn: pagament.motiuRetorn,
            usuariNumeroSoci: pagament.usuari.numeroSoci,
            usuariNom: nom || null,
            usuariEmail: pagament.usuari.emailPrincipal,
            nomTitularCompte: dades.nomTitularCompte,
            nifTitularCompte: dades.nifTitularCompte,
            iban: dades.iban,
            idMandat: dades.idMandat,
            dataSignaturaMandat: pagament.usuari.dataSignaturaMandat
                ? this.formatDateOnly(pagament.usuari.dataSignaturaMandat)
                : '',
        };
    }

    // Rebut en el format que espera el constructor del XML.
    private toXmlPagament(pagament: RemesaPagamentRow): RemesaPagament {
        const dades = this.mapToPagamentDTO(pagament);

        return {
            id: dades.id,
            preu: dades.preu,
            concepte: dades.concepte,
            idExtremAExtrem: dades.idExtremAExtrem,
            tipusSequencia: dades.tipusSequencia,
            nomTitularCompte: dades.nomTitularCompte,
            nifTitularCompte: dades.nifTitularCompte,
            iban: dades.iban,
            idMandat: dades.idMandat,
            dataSignaturaMandat: dades.dataSignaturaMandat,
        };
    }

    // Dades del creditor per al fitxer XML.
    private toClub(configuracio: {
        nomPresentador: string;
        idPresentador: string;
        nomCreditor: string;
        paisCreditor: string;
        adrecaCreditor: string;
        ibanCreditor: string;
        bicCreditor: string;
        idCreditorSepa: string;
        nomCreditorFinal: string;
        idCreditorFinal: string;
        apuntamentAgrupat: boolean;
    }): RemesaClub {
        return { ...configuracio };
    }

    private async requireRemesa(id: string) {
        const remesa = await this.remesaRepository.findByIdResumen(id);
        if (!remesa) {
            throw new NotFoundError('Remesa no trobada.');
        }
        return remesa;
    }

    private mapToDTO(remesa: {
        id: string;
        idMissatge: string;
        nom: string;
        dataCobrament: Date;
        estat: TEstatRemesa;
        importTotal: number;
        nombrePagaments: number;
        enviatEl: Date | null;
        conciliatEl: Date | null;
        createdAt: Date;
        updatedAt: Date;
    }): RemesaResponseDTO {
        return {
            id: remesa.id,
            idMissatge: remesa.idMissatge,
            nom: remesa.nom,
            dataCobrament: this.formatDateOnly(remesa.dataCobrament),
            estat: remesa.estat,
            importTotal: remesa.importTotal,
            nombrePagaments: remesa.nombrePagaments,
            enviatEl: remesa.enviatEl?.toISOString() ?? null,
            conciliatEl: remesa.conciliatEl?.toISOString() ?? null,
            createdAt: remesa.createdAt.toISOString(),
            updatedAt: remesa.updatedAt.toISOString(),
        };
    }

    // Data (AAAA-MM-DD) d'una data emmagatzemada com a data sense hora.
    private formatDateOnly(date: Date): string {
        return date.toISOString().slice(0, 10);
    }
}
