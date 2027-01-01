-- El quiromasaje estaba previsto y nunca se ofreció: ninguna fila lo usa. Pasa a ser el masaje
-- deportivo, con su propio bono y un crédito por cita, igual que el entreno personal.
ALTER TYPE "ServicioReserva" RENAME VALUE 'quiromasaje' TO 'masajeDeportivo';

ALTER TABLE "reservas" DROP CONSTRAINT "reservas_servicio_cantidad_check";
ALTER TABLE "reservas" ADD CONSTRAINT "reservas_servicio_cantidad_check" CHECK (
  ("servicio" IN ('entrenoPersonal', 'masajeDeportivo') AND "cantidadConsumida" = 1 AND "mesCupo" IS NULL)
  OR ("servicio" = 'seguimiento' AND "cantidadConsumida" BETWEEN 1 AND 480 AND "mesCupo" IS NOT NULL AND "mesCupo" ~ '^(?!0000)[0-9]{4}-(0[1-9]|1[0-2])$')
);

-- Las solicitudes que ya existen son de entreno personal. El seguimiento no se pide: lo pone el entrenador.
ALTER TABLE "solicitudes_entreno" ADD COLUMN "servicio" "ServicioReserva" NOT NULL DEFAULT 'entrenoPersonal';
ALTER TABLE "solicitudes_entreno" ADD CONSTRAINT "solicitudes_entreno_servicio_check" CHECK ("servicio" <> 'seguimiento');

-- También se puede marcar en el formulario público.
ALTER TYPE "InteresLead" ADD VALUE 'masaje' AFTER 'readaptacion';
