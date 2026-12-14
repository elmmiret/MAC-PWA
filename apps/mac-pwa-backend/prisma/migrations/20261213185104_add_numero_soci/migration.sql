/*
  Warnings:

  - A unique constraint covering the columns `[numeroSoci]` on the table `Usuari` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE "Usuari" ADD COLUMN     "numeroSoci" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Usuari_numeroSoci_key" ON "Usuari"("numeroSoci");
