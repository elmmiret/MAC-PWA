import { Prisma } from '@prisma/client';
import type {
    CreateNoticiaDTO,
    NoticiaListResponseDTO,
    NoticiaResponseDTO,
    NoticiesPaginatsFiltersDTO,
    PaginatedNoticiesResponseDTO,
    UpdateNoticiaDTO,
} from 'shared';
import { camiDeUrl } from '../config/storage.js';
import type { INoticiaService } from '../interfaces/noticia.interface.js';
import { NoticiaRepository, decodeNoticiaCursor, type NoticiaCursor } from '../repositories/noticia.repository.js';
import { InvalidCursorError, NotFoundError } from '../utils/errors.js';
import { ImatgesService } from './imidges.service.js';
import { buildNoticiaWhere } from './noticiaFilters.service.js';

// Longitud màxima del títol (és el que diu el camp del model).
export const MAX_TITOL = 160;

// Longitud màxima del text de la notícia.
export const MAX_TEXT = 20_000;

// Nombre màxim d'imatges que poden acompanyar una notícia (a part de la portada).
export const MAX_IMATGES = 5;

export class NoticiaService implements INoticiaService {
    private repository: NoticiaRepository;
    private imatges: ImatgesService;

    constructor() {
        this.repository = new NoticiaRepository();
        this.imatges = new ImatgesService();
    }

    // Crea una notícia.
    async create(dto: CreateNoticiaDTO): Promise<NoticiaResponseDTO> {
        const titol = this.assertText(dto.titol, 'El títol', MAX_TITOL);
        const text = this.assertText(dto.text, 'El text', MAX_TEXT);
        const portada = this.parseUrl(dto.portada, 'La portada');
        const imatges = this.parseImatges(dto.imatges);

        const noticia = await this.repository.create({ titol, text, portada, imatges });

        return this.mapToDTO(noticia);
    }

    // Actualitza una notícia. Els camps que no s'enviën no es toquen.
    async update(id: string, dto: UpdateNoticiaDTO): Promise<NoticiaResponseDTO> {
        const actual = await this.repository.findById(id);

        if (!actual) {
            throw new NotFoundError('La notícia no existeix.');
        }

        const data: Prisma.NoticiaUpdateInput = {};

        if (dto.titol !== undefined) {
            data.titol = this.assertText(dto.titol, 'El títol', MAX_TITOL);
        }

        if (dto.text !== undefined) {
            data.text = this.assertText(dto.text, 'El text', MAX_TEXT);
        }

        if (dto.portada !== undefined) {
            data.portada = this.parseUrl(dto.portada, 'La portada');
        }

        if (dto.imatges !== undefined) {
            data.imatges = this.parseImatges(dto.imatges);
        }

        const noticia = await this.repository.update(id, data);

        // Les imatges que ja no es fan servir s'esborren del Storage: si no,
        // quedarien fitxers orfes al bucket.
        await this.netejaImatges(
            this.imatgesObsoletes(
                [actual.portada, ...actual.imatges],
                [noticia.portada, ...noticia.imatges],
            ),
        );

        return this.mapToDTO(noticia);
    }

    // Una notícia concretada.
    async getById(id: string): Promise<NoticiaResponseDTO> {
        const noticia = await this.repository.findById(id);

        if (!noticia) {
            throw new NotFoundError('La notícia no existeix.');
        }

        return this.mapToDTO(noticia);
    }

    // Esborra una notícia i les seves imatges del Storage.
    async delete(id: string): Promise<void> {
        const noticia = await this.repository.findById(id);

        if (!noticia) {
            throw new NotFoundError('La notícia no existeix.');
        }

        await this.repository.delete(id);
        await this.netejaImatges([noticia.portada, ...noticia.imatges]);
    }

    // Les notícies de la pàgina, paginades i filtrades.
    async obtenirNoticiesPaginats(params: {
        limit: number;
        cursor?: string | undefined;
        filters: NoticiesPaginatsFiltersDTO;
    }): Promise<PaginatedNoticiesResponseDTO> {
        const where = buildNoticiaWhere(params.filters);

        // Un cursor que ja no forma part del filtre es tradueix a HTTP 400 perquè
        // el client reiniciï la llista en lloc de truncar-la en silenci.
        let cursor: NoticiaCursor | undefined;

        if (params.cursor) {
            const decodificat = decodeNoticiaCursor(params.cursor);

            if (!decodificat || !(await this.repository.cursorExists(where, decodificat))) {
                throw new InvalidCursorError();
            }

            cursor = decodificat;
        }

        const { items, nextCursor } = await this.repository.findPaginated({
            limit: params.limit,
            cursor,
            where,
        });

        const total = await this.repository.count(where);

        return {
            data: items.map((noticia) => this.mapToListDTO(noticia)),
            nextCursor,
            total,
        };
    }

    // Comprova que un text sigui obligatori i que no superi la longitud màxima.
    private assertText(value: string | undefined, label: string, maxLength: number): string {
        const text = value?.trim() ?? '';

        if (!text) {
            throw new Error(`${label} és obligatori.`);
        }

        if (text.length > maxLength) {
            throw new Error(`${label} no pot tenir més de ${maxLength} caràcters.`);
        }

        return text;
    }

    // Comprova que el valor sigui una URL (de la imatge pujada al Storage).
    private parseUrl(value: string | null | undefined, label: string): string | null {
        if (value === undefined || value === null || value.trim() === '') return null;

        const url = value.trim();

        if (!/^https?:\/\//i.test(url)) {
            throw new Error(`${label} no és una URL vàlida.`);
        }

        if (url.length > 2048) {
            throw new Error(`${label} no pot tenir més de 2048 caràcters.`);
        }

        return url;
    }

    // Comprova la llista d'imatges: com a molt cinc i totes amb URL.
    private parseImatges(values: string[] | undefined): string[] {
        if (!values) return [];

        if (values.length > MAX_IMATGES) {
            throw new Error(`Una notícia pot tenir com a molt ${MAX_IMATGES} imatges.`);
        }

        return values.map((url, index) => {
            const validated = this.parseUrl(url, `L'imatge ${index + 1}`);

            if (!validated) {
                throw new Error(`L'imatge ${index + 1} no és vàlida.`);
            }

            return validated;
        });
    }

    // Les imatges que hi eren i ara no es fan servir.
    private imatgesObsoletes(antigues: (string | null)[], noves: (string | null)[]): string[] {
        const nous = new Set(noves.filter((url): url is string => url !== null));

        return antigues.filter((url): url is string => url !== null && !nous.has(url));
    }

    // Esborra del Storage les imatges que ja no es fan servir. Si no es pot
    // esborrar, s'avisa per consola però no es fa fallar l'operació: el fitxer
    // orfe no afecta la notícia.
    private async netejaImatges(urls: (string | null)[]): Promise<void> {
        for (const url of urls) {
            if (!url) continue;

            const cami = camiDeUrl(url);
            if (!cami) continue;

            try {
                await this.imatges.esborra(cami);
            } catch (error: unknown) {
                console.warn(
                    `No s'ha pogut esborrar la imatge «${url}»:`,
                    error instanceof Error ? error.message : error,
                );
            }
        }
    }

    private mapToDTO(noticia: {
        id: string;
        titol: string;
        text: string;
        portada: string | null;
        imatges: string[];
        createdAt: Date;
        updatedAt: Date;
    }): NoticiaResponseDTO {
        return {
            id: noticia.id,
            titol: noticia.titol,
            text: noticia.text,
            portada: noticia.portada,
            imatges: noticia.imatges,
            createdAt: noticia.createdAt.toISOString(),
            updatedAt: noticia.updatedAt.toISOString(),
        };
    }

    private mapToListDTO(noticia: {
        id: string;
        titol: string;
        portada: string | null;
        imatges: string[];
        createdAt: Date;
    }): NoticiaListResponseDTO {
        return {
            id: noticia.id,
            titol: noticia.titol,
            portada: noticia.portada,
            numImatges: noticia.imatges.length,
            createdAt: noticia.createdAt.toISOString(),
        };
    }
}
