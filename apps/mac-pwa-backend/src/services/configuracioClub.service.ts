import type { ConfiguracioClubResponseDTO, UpdateConfiguracioClubDTO } from 'shared';
import { ConfiguracioClubRepository } from '../repositories/configuracioClub.repository.js';
import {
    MAX_BIC_LENGTH,
    MAX_IBAN_LENGTH,
    MAX_NOM_LENGTH,
    MAX_SEPA_ID_LENGTH,
} from '../config/sepa.js';
import { normalizeIban, validarIban } from '../utils/sepa/iban.js';

export class ConfiguracioClubService {
    private repository: ConfiguracioClubRepository;

    constructor() {
        this.repository = new ConfiguracioClubRepository();
    }

    // Configuració SEPA del club. Retorna null si encara no s'ha configurat.
    async get(): Promise<ConfiguracioClubResponseDTO | null> {
        const configuracio = await this.repository.findFirst();
        return configuracio ? this.mapToDTO(configuracio) : null;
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
        });

        return this.mapToDTO(configuracio);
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
            createdAt: configuracio.createdAt.toISOString(),
            updatedAt: configuracio.updatedAt.toISOString(),
        };
    }
}
