-- Aditiva. Las cuentas y las rutinas existentes no cambian de titular.
BEGIN;
SET LOCAL lock_timeout = '5s';
ALTER TABLE "expedientes_drive" ADD COLUMN "revision" INTEGER NOT NULL DEFAULT 0;
CREATE UNIQUE INDEX "expedientes_drive_autorId_clienteId_key" ON "expedientes_drive"("autorId","clienteId");
CREATE TABLE "plantillas_drive" (
  "expedienteId" TEXT NOT NULL REFERENCES "expedientes_drive"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "rutinaId" TEXT NOT NULL REFERENCES "rutinas_guardadas"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "revision" INTEGER NOT NULL,
  "vinculadaEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("expedienteId", "rutinaId")
);
CREATE INDEX "plantillas_drive_rutinaId_idx" ON "plantillas_drive"("rutinaId");
COMMIT;
