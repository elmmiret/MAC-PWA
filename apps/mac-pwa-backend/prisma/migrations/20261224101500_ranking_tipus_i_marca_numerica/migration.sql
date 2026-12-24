-- Tipus de prova (curses, salts, llançaments, combinades) i marca numèrica.
--
-- 1) Es crea l'enum TProva.
-- 2) Prova i Ranking reben el tipus (el Ranking el copia de la seva Prova).
--    Les columnes s'afegeixen sense NOT NULL, s'omplen i després es bloquegen,
--    així no es perden les files existents.
-- 3) La marca passa de text a enter amb el valor canònic segons el tipus:
--    centisegundos (curses), centímetres (salts i llançaments) o punts
--    (combinades). No hi ha cap AtletaRanking al moment de la migració, així
--    que la columna es recrea buida (amb un default temporal per no trencar
--    si algún entorn tingués files).
-- 4) La data de la marca és una data sense hora.
-- 5) Com a molt un ranking per (prova, categoria, sexe): una prova i una
--    categoria poden tenir com a molt dos rankings, un per cada sexe.
-- 6) Esborrar un ranking esborra els seus AtletaRanking.

-- CreateEnum
CREATE TYPE "TProva" AS ENUM ('CURSES_PISTA', 'CURSES_FORA_PISTA', 'SALTS', 'LLANÇAMENTS', 'COMBINADES');

-- AlterTable: el tipus de la prova
ALTER TABLE "Prova" ADD COLUMN "tipus" "TProva";

UPDATE "Prova" SET "tipus" = 'SALTS' WHERE "nom" = 'Salt d''Alçada';
UPDATE "Prova" SET "tipus" = 'LLANÇAMENTS' WHERE "nom" = 'Salt de Llargada';
-- Les proves que quedin sense tipus assignat es consideren curses de pista.
UPDATE "Prova" SET "tipus" = 'CURSES_PISTA' WHERE "tipus" IS NULL;

ALTER TABLE "Prova" ALTER COLUMN "tipus" SET NOT NULL;

-- AlterTable: el tipus del ranking (heretat de la prova)
ALTER TABLE "Ranking" ADD COLUMN "tipus" "TProva";

UPDATE "Ranking" r SET "tipus" = p."tipus" FROM "Prova" p WHERE p."id" = r."provaId";

ALTER TABLE "Ranking" ALTER COLUMN "tipus" SET NOT NULL;

-- AlterTable: la marca passa a ser numèrica
ALTER TABLE "AtletaRanking" DROP COLUMN "marca";
ALTER TABLE "AtletaRanking" ADD COLUMN "marca" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "AtletaRanking" ALTER COLUMN "marca" DROP DEFAULT;

-- AlterTable: la data de la marca és una data sense hora
ALTER TABLE "AtletaRanking" ALTER COLUMN "dataMarca" SET DATA TYPE DATE USING "dataMarca"::date;

-- CreateIndex
CREATE UNIQUE INDEX "Ranking_provaId_categoriaId_sexe_key" ON "Ranking"("provaId", "categoriaId", "sexe");

-- AddForeignKey
ALTER TABLE "AtletaRanking" DROP CONSTRAINT "AtletaRanking_rankingId_fkey";
ALTER TABLE "AtletaRanking" ADD CONSTRAINT "AtletaRanking_rankingId_fkey" FOREIGN KEY ("rankingId") REFERENCES "Ranking"("id") ON DELETE CASCADE ON UPDATE CASCADE;
