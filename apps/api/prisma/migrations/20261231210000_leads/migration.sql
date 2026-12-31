-- Personas interesadas que dejan sus datos en el formulario público (SPEC-leads.md).
-- No tienen cuenta: la tabla no se relaciona con ninguna otra y borrar una fila es definitivo.
BEGIN;
CREATE TYPE "InteresLead" AS ENUM ('prueba', 'personal', 'boxeo', 'preparacion', 'readaptacion', 'mayores', 'nutricion');
CREATE TYPE "NivelLead" AS ENUM ('principiante', 'intermedio', 'avanzado');
CREATE TYPE "EstadoLead" AS ENUM ('nuevo', 'contactado', 'cliente', 'descartado');

CREATE TABLE "leads" (
  "id" TEXT NOT NULL,
  "operacionId" TEXT NOT NULL,
  "nombre" VARCHAR(80) NOT NULL,
  "telefono" VARCHAR(16) NOT NULL,
  "intereses" "InteresLead"[],
  "nivel" "NivelLead",
  "edad" INTEGER,
  "origen" VARCHAR(60),
  "campana" VARCHAR(60),
  "estado" "EstadoLead" NOT NULL DEFAULT 'nuevo',
  "nota" VARCHAR(500),
  "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "contactadoEn" TIMESTAMP(3),
  CONSTRAINT "leads_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "leads_nombre_check" CHECK (btrim("nombre") <> '' AND "nombre" !~ '[<>]'),
  CONSTRAINT "leads_telefono_check" CHECK ("telefono" ~ '^\+[1-9][0-9]{7,14}$'),
  CONSTRAINT "leads_intereses_check" CHECK ("intereses" IS NOT NULL AND cardinality("intereses") BETWEEN 1 AND 7),
  CONSTRAINT "leads_edad_check" CHECK ("edad" BETWEEN 14 AND 99),
  CONSTRAINT "leads_nota_check" CHECK ("nota" <> '' AND "nota" !~ '[<>]'),
  CONSTRAINT "leads_contactado_check" CHECK ("estado" <> 'contactado' OR "contactadoEn" IS NOT NULL)
);
CREATE UNIQUE INDEX "leads_operacionId_key" ON "leads"("operacionId");
-- Un teléfono tiene como mucho una solicitud abierta; las cerradas se conservan.
CREATE UNIQUE INDEX "leads_telefono_abierto_key" ON "leads"("telefono") WHERE "estado" IN ('nuevo', 'contactado');
CREATE INDEX "leads_creadoEn_id_idx" ON "leads"("creadoEn", "id");
COMMIT;
