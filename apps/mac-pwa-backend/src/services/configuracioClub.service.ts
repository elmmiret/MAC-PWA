import type { ConfiguracioClubResponseDTO, UpdateConfiguracioClubDTO } from 'shared';
import { ConfiguracioClubRepository } from '../repositories/configuracioClub.repository.js';
import {
    MAX_BIC_LENGTH,
    MAX_IBAN_LENGTH,
    MAX_NOM_LENGTH,
    MAX_SEPA_ID_LENGTH,
} from '../config/sepa.js';
import { normalizeIban, validarIban } from '../utils/sepa/iban.js';
import { camiDeUrl } from '../config/storage.js';
import { ImatgesService } from './imidges.service.js';

export class ConfiguracioClubService {
    private repository: ConfiguracioClubRepository;
    private imatges: ImatgesService;

    constructor() {
        this.repository = new ConfiguracioClubRepository();
        this.imatges = new ImatgesService();
    }

    // Configuració SEPA del club. Retorna null si encara no s'ha configurat.
    async get(): Promise<ConfiguracioClubResponseDTO | null> {
        const configuracio = await this.repository.findFirst();
        return configuracio ? this.mapToDTO(configuracio) : null;
    }

    // El logotip del club, per a tothom (el sidebar el mostra a tots els
    // usuaris). Retorna null si el club encara no en té.
    async getLogotip(): Promise<string | null> {
        const configuracio = await this.repository.findFirst();
        return configuracio?.logotip ?? null;
    }

    // Crea o actualitza la configuració SEPA del club (n'hi ha només una).
    async update(dto: UpdateConfiguracioClubDTO): Promise<ConfiguracioClubResponseDTO> {
        const nomPresentador = this.assertText(dto.nomPresentador, 'El nom del presentador', MAX_NOM_LENGTH);
        const idPresentador = this.assertText(dto.idPresentador, 'L’identificador del presentador', MAX_SEPA_ID_LENGTH);
        const nomCreditor = this.assertText(dto.nomCreditor, 'El nom del creditor', MAX_NOM_LENGTH);
        const paisCreditor = this.assertText(dto.paisCreditor, 'El país del creditor', 2).toUpperCase();
        const adrecaCreditor = this.assertText(dto.adrecaCreditor, 'L’adreça del creditor', MAX_NOM_LENGTH);
        const idCreditorSepa = this.assertText(dto.idCreditorSepa, 'L’identificador de creditor SEPA', MAX_SEPA_ID_LENGTH);
        const nomCreditorFinal = this.assertText(dto.nomCreditorFinal, 'El nom del creditor final', MAX_NOM_LENGTH);
        const idCreditorFinal = this.assertText(dto.idCreditorFinal, 'L’identificador del creditor final', MAX_SEPA_ID_LENGTH);
        const bicCreditor = this.assertText(dto.bicCreditor, 'El BIC del creditor', MAX_BIC_LENGTH);

        if (!/^[A-Z]{2}$/.test(paisCreditor)) {
            throw new Error('El país del creditor ha de ser un codi ISO de dues lletres (p. ex. «ES»).');
        }

        const ibanCreditor = normalizeIban(dto.ibanCreditor?.trim() ?? '');
        if (!ibanCreditor) {
            throw new Error('Cal indicar l’IBAN del creditor.');
        }
        if (ibanCreditor.length > MAX_IBAN_LENGTH) {
            throw new Error(`L’IBAN del creditor no pot tenir més de ${MAX_IBAN_LENGTH} caràcters.`);
        }
        if (!validarIban(ibanCreditor)) {
            throw new Error('L’IBAN del creditor no és vàlid.');
        }

        const actual = await this.repository.findFirst();
        const logotip = this.parseLogotip(dto.logotip);

        const configuracio = await this.repository.upsert({
            nomPresentador,
            idPresentador,
            nomCreditor,
            paisCreditor,
            adrecaCreditor,
            ibanCreditor,
            bicCreditor,
            idCreditorSepa,
            nomCreditorFinal,
            idCreditorFinal,
            apuntamentAgrupat: dto.apuntamentAgrupat === true,
            ...(logotip !== undefined ? { logotip } : {}),
        });

        // El logotip anterior s'esborra del Storage si ja no es fa servir: si no,
        // quedaria un fitxer orfe al bucket.
        if (logotip !== undefined && logotip !== actual?.logotip) {
            await this.netejaLogotip(actual?.logotip ?? null);
        }

        return this.mapToDTO(configuracio);
    }

    // El logotip ha de ser una URL del nostre bucket (o buit, per poder-lo
    // treure). La resta d'URLs no es toquen perquè el servei només gestiona
    // els fitxers del club.
    private parseLogotip(value: string | null | undefined): string | null | undefined {
        if (value === undefined) return undefined;

        const url = value?.trim() ?? '';

        if (!url) return null;

        if (!/^https?:\/\//i.test(url)) {
            throw new Error('El logotip ha de ser una URL.');
        }

        return url;
    }

    // Esborra el logotip anterior del Storage. Si no es pot esborrar, s'avisa
    // per consola però no es fa fallar l'operació.
    private async netejaLogotip(url: string | null): Promise<void> {
        if (!url) return;

        const cami = camiDeUrl(url);
        if (!cami) return;

        try {
            await this.imatges.esborra(cami);
        } catch (error: unknown) {
            console.warn(
                `No s'ha pogut esborrar el logotip «${url}»:`,
                error instanceof Error ? error.message : error,
            );
        }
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

    private mapToDTO(configuracio: {
        id: string;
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
        logotip: string | null;
        createdAt: Date;
        updatedAt: Date;
    }): ConfiguracioClubResponseDTO {
        return {
            id: configuracio.id,
            nomPresentador: configuracio.nomPresentador,
            idPresentador: configuracio.idPresentador,
            nomCreditor: configuracio.nomCreditor,
            paisCreditor: configuracio.paisCreditor,
            adrecaCreditor: configuracio.adrecaCreditor,
            ibanCreditor: configuracio.ibanCreditor,
            bicCreditor: configuracio.bicCreditor,
            idCreditorSepa: configuracio.idCreditorSepa,
            nomCreditorFinal: configuracio.nomCreditorFinal,
            idCreditorFinal: configuracio.idCreditorFinal,
            apuntamentAgrupat: configuracio.apuntamentAgrupat,
            logotip: configuracio.logotip,
            createdAt: configuracio.createdAt.toISOString(),
            updatedAt: configuracio.updatedAt.toISOString(),
        };
    }
}
