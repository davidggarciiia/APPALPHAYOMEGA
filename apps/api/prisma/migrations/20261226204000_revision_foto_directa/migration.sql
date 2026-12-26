-- La persona puede aportar fotos sin solicitud. Solo esas fotos necesitan revisión individual.
BEGIN;
ALTER TABLE "medios_fotos"
  ADD COLUMN "revisadaDirectaEn" TIMESTAMP(3),
  ADD CONSTRAINT "medio_foto_revision_directa_coherente" CHECK (
    "revisadaDirectaEn" IS NULL OR (
      "progresoDirecto" AND "origen" = 'cliente' AND "autorId" = "clienteId"
      AND "confirmadoEn" IS NOT NULL AND "estado" <> 'pendiente'
    )
  );
-- Solo las pendientes ocupan el índice de la bandeja.
CREATE INDEX "medios_fotos_directas_pendientes_idx"
  ON "medios_fotos" ("clienteId", "confirmadoEn", "id")
  WHERE "progresoDirecto" AND "origen" = 'cliente' AND "estado" = 'disponible'
    AND "revisadaDirectaEn" IS NULL;
COMMIT;
