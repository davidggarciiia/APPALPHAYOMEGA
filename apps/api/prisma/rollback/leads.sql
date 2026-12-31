-- Reversión de 20261231210000_leads. Se niega si hay personas guardadas: exporta o
-- borra antes sus datos. Quita el registro de la migración para poder reaplicarla.
BEGIN;
LOCK TABLE "leads" IN ACCESS EXCLUSIVE MODE;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM "leads") THEN
    RAISE EXCEPTION 'Hay leads guardados: no se permite esta reversión';
  END IF;
END $$;
DROP TABLE "leads";
DROP TYPE "InteresLead";
DROP TYPE "NivelLead";
DROP TYPE "EstadoLead";
DELETE FROM "_prisma_migrations" WHERE "migration_name" = '20261231210000_leads';
COMMIT;
