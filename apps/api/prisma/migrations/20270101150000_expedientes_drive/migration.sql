-- CreateTable
CREATE TABLE "expedientes_drive" (
    "id" TEXT NOT NULL,
    "autorId" TEXT NOT NULL,
    "clienteId" TEXT,
    "clave" TEXT NOT NULL,
    "archivos" TEXT[],
    "contenido" JSONB NOT NULL,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "expedientes_drive_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "expedientes_drive_clienteId_idx" ON "expedientes_drive"("clienteId");

-- CreateIndex
CREATE INDEX "expedientes_drive_archivos_idx" ON "expedientes_drive" USING GIN ("archivos");

-- CreateIndex
CREATE UNIQUE INDEX "expedientes_drive_autorId_clave_key" ON "expedientes_drive"("autorId", "clave");

-- AddForeignKey
ALTER TABLE "expedientes_drive" ADD CONSTRAINT "expedientes_drive_autorId_fkey" FOREIGN KEY ("autorId") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expedientes_drive" ADD CONSTRAINT "expedientes_drive_clienteId_fkey" FOREIGN KEY ("clienteId") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;
