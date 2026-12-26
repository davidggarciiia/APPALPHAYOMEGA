-- Las fotos de visitas y solicitudes conservan sus reglas y privacidad originales.
-- La autoría y el destino de las tomas directas no cambian al adjuntar una foto a una visita.
BEGIN;
ALTER TABLE "medios_fotos"
  ADD COLUMN "progresoDirecto" BOOLEAN NOT NULL DEFAULT false,
  DROP CONSTRAINT "medio_foto_origen_coherente",
  DROP CONSTRAINT "medio_foto_estado_coherente";
ALTER TABLE "medios_fotos"
  ADD CONSTRAINT "medio_foto_origen_coherente" CHECK (
    CASE WHEN "progresoDirecto" THEN
      "solicitudId" IS NULL AND (("origen" = 'cliente') = ("autorId" = "clienteId"))
    ELSE
      (("origen" = 'cliente') = ("solicitudId" IS NOT NULL))
      AND ("origen" <> 'profesional' OR "valoracionId" IS NOT NULL)
    END
  ),
  ADD CONSTRAINT "medio_foto_estado_coherente" CHECK (
    ("estado" <> 'disponible' OR "confirmadoEn" IS NOT NULL)
    AND (("estado" = 'eliminado') = ("eliminadoEn" IS NOT NULL))
    AND ("publicadaEn" IS NULL OR "valoracionId" IS NOT NULL
      OR ("progresoDirecto" AND "origen" = 'profesional' AND "confirmadoEn" IS NOT NULL))
  );
COMMIT;
