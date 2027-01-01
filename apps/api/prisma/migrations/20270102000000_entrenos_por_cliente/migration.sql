-- Aditiva. Sin él, leer los últimos entrenos de una persona recorre los de todos los clientes.
BEGIN;
SET LOCAL lock_timeout = '5s';
CREATE INDEX "sesiones_entrenamiento_clienteId_enviadoEn_idx" ON "sesiones_entrenamiento"("clienteId", "enviadoEn" DESC);
COMMIT;
