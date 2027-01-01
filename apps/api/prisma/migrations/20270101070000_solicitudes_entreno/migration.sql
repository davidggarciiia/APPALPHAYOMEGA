CREATE TYPE "FranjaEntreno" AS ENUM ('manana', 'mediodia', 'tarde', 'cualquiera');
CREATE TYPE "EstadoSolicitudEntreno" AS ENUM ('pendiente', 'aceptada', 'rechazada', 'retirada');

CREATE TABLE "solicitudes_entreno" (
  "id" TEXT NOT NULL,
  "clienteId" TEXT NOT NULL,
  "operacionId" TEXT NOT NULL,
  "fecha" DATE NOT NULL,
  "franja" "FranjaEntreno" NOT NULL,
  "nota" VARCHAR(300),
  "estado" "EstadoSolicitudEntreno" NOT NULL DEFAULT 'pendiente',
  "respuesta" VARCHAR(300),
  "resueltaPorId" TEXT,
  "reservaId" TEXT,
  "creadaEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "resueltaEn" TIMESTAMP(3),
  CONSTRAINT "solicitudes_entreno_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "solicitudes_entreno_resuelta_check" CHECK (("estado" = 'pendiente') = ("resueltaEn" IS NULL)),
  CONSTRAINT "solicitudes_entreno_reserva_check" CHECK (("estado" = 'aceptada') = ("reservaId" IS NOT NULL))
);
CREATE UNIQUE INDEX "solicitudes_entreno_clienteId_operacionId_key" ON "solicitudes_entreno"("clienteId", "operacionId");
CREATE UNIQUE INDEX "solicitudes_entreno_reservaId_key" ON "solicitudes_entreno"("reservaId");
CREATE INDEX "solicitudes_entreno_estado_creadaEn_id_idx" ON "solicitudes_entreno"("estado", "creadaEn", "id");
CREATE INDEX "solicitudes_entreno_clienteId_creadaEn_id_idx" ON "solicitudes_entreno"("clienteId", "creadaEn", "id");
ALTER TABLE "solicitudes_entreno" ADD CONSTRAINT "solicitudes_entreno_clienteId_fkey" FOREIGN KEY ("clienteId") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "solicitudes_entreno" ADD CONSTRAINT "solicitudes_entreno_resueltaPorId_fkey" FOREIGN KEY ("resueltaPorId") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "solicitudes_entreno" ADD CONSTRAINT "solicitudes_entreno_reservaId_fkey" FOREIGN KEY ("reservaId") REFERENCES "reservas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Una cita puede cambiar de hora y el cliente recibe su aviso.
ALTER TABLE "avisos_reserva" DROP CONSTRAINT "avisos_reserva_tipo_check";
ALTER TABLE "avisos_reserva" ADD CONSTRAINT "avisos_reserva_tipo_check" CHECK ("tipo" IN ('asignada', 'cancelada', 'cambiada'));
