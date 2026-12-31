/*
  El document del titular del compte passa de «NIF» a «NIE».

  L'enum «TDocument» només admetia «DNI» i «NIF», però el «NIF» es feia servir
  per als documents de gent que no té DNI (els NIE, amb prefix X/Y/Z). Es
  reanomena el valor de l'enum perquè el codi i la base de dades diguin la
  mateixa cosa: «DNI» o «NIE».

  La migració és data-preserving: «ALTER TYPE ... RENAME VALUE» conserva les
  files existents (els usuaris amb «NIF» passen a tenir «NIE»).
*/

-- AlterEnum
ALTER TYPE "TDocument" RENAME VALUE 'NIF' TO 'NIE';

-- AlterTable: el camp del DNI/NIE del titular del compte.
ALTER TABLE "Usuari" RENAME COLUMN "nifTitularCompte" TO "dniTitularCompte";
