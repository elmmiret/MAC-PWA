-- CreateTable
CREATE TABLE "Noticia" (
    "id" TEXT NOT NULL,
    "titol" VARCHAR(160) NOT NULL,
    "text" TEXT NOT NULL,
    "portada" TEXT,
    "imatges" TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Noticia_pkey" PRIMARY KEY ("id")
);
