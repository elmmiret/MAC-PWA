import { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma.js';

export class ConfiguracioClubRepository {
    // La configuració SEPA del club és un únic registre: es retorna el primer.
    async findFirst(): Promise<Prisma.ConfiguracioClubGetPayload<Record<string, never>> | null> {
        return prisma.configuracioClub.findFirst();
    }

    // Crea la configuració si no existeix o, si ja existeix, l'actualitza.
    async upsert(data: Prisma.ConfiguracioClubUncheckedCreateInput): Promise<Prisma.ConfiguracioClubGetPayload<Record<string, never>>> {
        const existent = await prisma.configuracioClub.findFirst({ select: { id: true } });

        if (existent) {
            return prisma.configuracioClub.update({
                where: { id: existent.id },
                data,
            });
        }

        return prisma.configuracioClub.create({ data });
    }
}
