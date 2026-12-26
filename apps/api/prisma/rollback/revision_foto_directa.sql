-- Revertir antes de fotos_progreso_directas.sql. La revisión también es información del cliente.
BEGIN;
LOCK TABLE "medios_fotos" IN ACCESS EXCLUSIVE MODE;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "medios_fotos" WHERE "revisadaDirectaEn" IS NOT NULL) THEN
    RAISE EXCEPTION 'Ya se han revisado fotos directas. Conserva el historial antes de revertir.';
  END IF;
END $$;
DROP INDEX "medios_fotos_directas_pendientes_idx";
ALTER TABLE "medios_fotos" DROP CONSTRAINT "medio_foto_revision_directa_coherente",
  DROP COLUMN "revisadaDirectaEn";
COMMIT;
