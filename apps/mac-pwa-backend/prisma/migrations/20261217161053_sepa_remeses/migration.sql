/*
  Remeses SEPA Core (pain.008.001.02).

  El fitxer és data-preserving: no es peren les dades existents en cap pas.
  Els avisos que genera Prisma (es perdrà la columna «motiu», es canviarà el
  tipus de l'enum «TEstat»...) no s'apliquen perquè el SQL ho fa de manera
  controlada: «motiu» es reanomena com «concepte» i «CANCELAT» es reanomena
  «ANULLAT» abans de reconstruir l'enum.
*/

-- La seqüència dels números de mandat la gestiona el PostgreSQL: Prisma no crea
-- seqüències, només n'utilitza el default. S'ha de crear abans d'utilitzar-la.
CREATE SEQUENCE IF NOT EXISTS "Usuari_idMandat_seq" START WITH 1 INCREMENT BY 1;

-- CreateEnum
CREATE TYPE "TMetodePagament" AS ENUM ('SEPA', 'EFECTIU', 'BIZUM', 'TRANSFERENCIA');

-- CreateEnum
CREATE TYPE "TTipusSequencia" AS ENUM ('RCUR', 'OOFF', 'FRST', 'FNAL');

-- CreateEnum
CREATE TYPE "TEstatRemesa" AS ENUM ('GENERADA', 'ENVIADA', 'CONCILIADA', 'ANULLADA');

-- AlterEnum: es reanomena «CANCELAT» com «ANULLAT» (mateix significat) i
-- s'afegeixen «EN_REMESA» i «RETORNAT». El tipus es reconstrueix perquè
-- l'ordre del schema i el de la base de dades coincideixin.
BEGIN;
ALTER TABLE "Pagament" ALTER COLUMN "estat" DROP DEFAULT;
ALTER TYPE "TEstat" RENAME TO "TEstat_old";
ALTER TYPE "TEstat_old" RENAME VALUE 'CANCELAT' TO 'ANULLAT';
CREATE TYPE "TEstat" AS ENUM ('PENDENT', 'EN_REMESA', 'PAGAT', 'RETORNAT', 'ANULLAT');
ALTER TABLE "Pagament" ALTER COLUMN "estat" TYPE "TEstat" USING ("estat"::text::"TEstat");
ALTER TABLE "Pagament" ALTER COLUMN "estat" SET DEFAULT 'PENDENT';
DROP TYPE "TEstat_old";
COMMIT;

-- AlterTable: el «motiu» es reanomena «concepte» (és el text que veu el soci a
-- l'extracte bancari) i s'hi afegeixen les columnes de la remesa SEPA.
ALTER TABLE "Pagament"
    ADD COLUMN     "idExtremAExtrem" VARCHAR(35),
    ADD COLUMN     "metodePagament" "TMetodePagament" NOT NULL DEFAULT 'SEPA',
    ADD COLUMN     "motiuRetorn" VARCHAR(255),
    ADD COLUMN     "numeroIntent" INTEGER NOT NULL DEFAULT 1,
    ADD COLUMN     "pagamentReintentatId" TEXT,
    ADD COLUMN     "remesaId" TEXT,
    ADD COLUMN     "retornatEl" TIMESTAMP(3),
    ADD COLUMN     "tipusSequencia" "TTipusSequencia" NOT NULL DEFAULT 'RCUR',
    ADD COLUMN     "periodeFacturacio" VARCHAR(20);

-- El concepte conserva les dades del motiu antic (es retallen a 140 caràcters).
UPDATE "Pagament" SET "motiu" = left("motiu", 140) WHERE length("motiu") > 140;
ALTER TABLE "Pagament" RENAME COLUMN "motiu" TO "concepte";
ALTER TABLE "Pagament" ALTER COLUMN "concepte" TYPE VARCHAR(140);

-- Període facturat dels pagaments existents: el mes de creació.
UPDATE "Pagament"
    SET "periodeFacturacio" = to_char("createdAt" AT TIME ZONE 'Europe/Madrid', 'YYYY-MM')
    WHERE "periodeFacturacio" IS NULL;

-- Els pagaments que comparteixen usuari, quota i període reben números d'intent
-- diferents (1, 2, 3...) per no violar l'índex únic.
WITH intents AS (
    SELECT "id",
           row_number() OVER (
               PARTITION BY "usuariId", "quotaConfigId", "periodeFacturacio"
               ORDER BY "createdAt", "id"
           ) AS intent
    FROM "Pagament"
)
UPDATE "Pagament" p
    SET "numeroIntent" = i.intent
    FROM intents i
    WHERE p."id" = i."id";

ALTER TABLE "Pagament" ALTER COLUMN "concepte" SET NOT NULL;
ALTER TABLE "Pagament" ALTER COLUMN "periodeFacturacio" SET NOT NULL;

-- AlterTable
ALTER TABLE "QuotaConfig" ADD COLUMN     "tipusSequenciaDefecte" "TTipusSequencia" NOT NULL DEFAULT 'RCUR';

-- AlterTable: dades bancàries de l'usuari per a la domiciliació SEPA.
ALTER TABLE "Usuari"
    ADD COLUMN     "dataSignaturaMandat" DATE,
    ADD COLUMN     "idMandat" VARCHAR(35),
    ADD COLUMN     "metodePagamentDefecte" "TMetodePagament" NOT NULL DEFAULT 'SEPA',
    ADD COLUMN     "nifTitularCompte" VARCHAR(20),
    ADD COLUMN     "nomTitularCompte" VARCHAR(70);

-- L'IBAN passa a VARCHAR(34) (es retallen els valors que hi hagués).
UPDATE "Usuari" SET "iban" = left("iban", 34) WHERE length("iban") > 34;
ALTER TABLE "Usuari" ALTER COLUMN "iban" TYPE VARCHAR(34);

-- Els usuaris sense IBAN no es domicilien: paguen per un altre mètode.
UPDATE "Usuari" SET "metodePagamentDefecte" = 'EFECTIU'
    WHERE "iban" IS NULL OR btrim("iban") = '';

-- Número de mandat per als usuaris que encara no en tenen.
UPDATE "Usuari" SET "idMandat" = nextval('"Usuari_idMandat_seq"'::regclass)
    WHERE "idMandat" IS NULL;

ALTER TABLE "Usuari" ALTER COLUMN "idMandat" SET DEFAULT nextval('"Usuari_idMandat_seq"'::regclass);

-- CreateTable
CREATE TABLE "Remesa" (
    "id" TEXT NOT NULL,
    "idMissatge" VARCHAR(35) NOT NULL,
    "nom" VARCHAR(120) NOT NULL,
    "dataCobrament" DATE NOT NULL,
    "estat" "TEstatRemesa" NOT NULL DEFAULT 'GENERADA',
    "importTotal" DOUBLE PRECISION NOT NULL,
    "nombrePagaments" INTEGER NOT NULL,
    "enviatEl" TIMESTAMP(3),
    "conciliatEl" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Remesa_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ConfiguracioClub" (
    "id" TEXT NOT NULL,
    "nomPresentador" VARCHAR(70) NOT NULL,
    "idPresentador" VARCHAR(35) NOT NULL,
    "nomCreditor" VARCHAR(70) NOT NULL,
    "paisCreditor" CHAR(2) NOT NULL,
    "adrecaCreditor" VARCHAR(70) NOT NULL,
    "ibanCreditor" VARCHAR(34) NOT NULL,
    "bicCreditor" VARCHAR(11) NOT NULL,
    "idCreditorSepa" VARCHAR(35) NOT NULL,
    "nomCreditorFinal" VARCHAR(70) NOT NULL,
    "idCreditorFinal" VARCHAR(35) NOT NULL,
    "apuntamentAgrupat" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ConfiguracioClub_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Remesa_idMissatge_key" ON "Remesa"("idMissatge");

-- CreateIndex
CREATE UNIQUE INDEX "Pagament_idExtremAExtrem_key" ON "Pagament"("idExtremAExtrem");

-- CreateIndex
CREATE UNIQUE INDEX "Pagament_usuariId_quotaConfigId_periodeFacturacio_numeroInt_key" ON "Pagament"("usuariId", "quotaConfigId", "periodeFacturacio", "numeroIntent");

-- CreateIndex
CREATE UNIQUE INDEX "Usuari_idMandat_key" ON "Usuari"("idMandat");

-- AddForeignKey
ALTER TABLE "Pagament" ADD CONSTRAINT "Pagament_remesaId_fkey" FOREIGN KEY ("remesaId") REFERENCES "Remesa"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Pagament" ADD CONSTRAINT "Pagament_pagamentReintentatId_fkey" FOREIGN KEY ("pagamentReintentatId") REFERENCES "Pagament"("id") ON DELETE SET NULL ON UPDATE CASCADE;
