-- Detener las escrituras antes de revertir. Ninguna foto se elimina ni pierde su autor.
BEGIN;
LOCK TABLE "medios_fotos" IN ACCESS EXCLUSIVE MODE;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "medios_fotos" WHERE "progresoDirecto") THEN
    RAISE EXCEPTION 'Hay fotos directas. No se puede revertir sin preservar antes sus datos y vínculos.';
  END IF;
END $$;
ALTER TABLE "medios_fotos"
  DROP CONSTRAINT "medio_foto_origen_coherente",
  DROP CONSTRAINT "medio_foto_estado_coherente",
  DROP COLUMN "progresoDirecto";
ALTER TABLE "medios_fotos"
  ADD CONSTRAINT "medio_foto_origen_coherente" CHECK (
    ("origen" = 'cliente') = ("solicitudId" IS NOT NULL)
    AND ("origen" <> 'profesional' OR "valoracionId" IS NOT NULL)
  ),
  ADD CONSTRAINT "medio_foto_estado_coherente" CHECK (
    ("estado" <> 'disponible' OR "confirmadoEn" IS NOT NULL)
    AND (("estado" = 'eliminado') = ("eliminadoEn" IS NOT NULL))
    AND ("publicadaEn" IS NULL OR "valoracionId" IS NOT NULL)
  );
COMMIT;
