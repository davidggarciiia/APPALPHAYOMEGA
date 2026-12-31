-- La API anterior no conoce estos avisos. Se detiene si ya hay alguno, para no borrar historial.
BEGIN;
LOCK TABLE "novedades_entrenamiento" IN ACCESS EXCLUSIVE MODE;
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM "novedades_entrenamiento" WHERE "tipo" IN ('plan_publicado', 'sesion_ajustada')
  ) THEN
    RAISE EXCEPTION 'Ya hay avisos de plan. Conserva el historial antes de revertir.';
  END IF;
END $$;
ALTER TABLE "novedades_entrenamiento" DROP CONSTRAINT "novedades_entrenamiento_tipo_check";
ALTER TABLE "novedades_entrenamiento" ADD CONSTRAINT "novedades_entrenamiento_tipo_check"
  CHECK ("tipo" IN ('entrenamiento_enviado', 'sesion_revisada', 'comentario', 'molestia',
    'molestia_atendida', 'fecha_cambiada'));
COMMIT;
