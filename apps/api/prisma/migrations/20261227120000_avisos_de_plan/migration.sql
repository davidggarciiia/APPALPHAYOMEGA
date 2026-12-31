-- El cliente recibe un aviso cuando se publica su plan o se ajusta una sesión.
-- Solo amplía los tipos admitidos: ninguna fila existente cambia.
BEGIN;
ALTER TABLE "novedades_entrenamiento" DROP CONSTRAINT "novedades_entrenamiento_tipo_check";
ALTER TABLE "novedades_entrenamiento" ADD CONSTRAINT "novedades_entrenamiento_tipo_check"
  CHECK ("tipo" IN ('entrenamiento_enviado', 'sesion_revisada', 'comentario', 'molestia',
    'molestia_atendida', 'fecha_cambiada', 'plan_publicado', 'sesion_ajustada'));
COMMIT;
