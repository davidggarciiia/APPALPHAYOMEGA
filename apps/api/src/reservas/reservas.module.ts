import { Module } from "@nestjs/common"
import { BonosModule } from "../bonos/bonos.module.js"
import { ReservasController } from "./reservas.controller.js"
import { ReservasService } from "./reservas.service.js"
import { SolicitudesEntrenoController } from "./solicitudes-entreno.controller.js"
import { SolicitudesEntrenoService } from "./solicitudes-entreno.service.js"

@Module({
  imports: [BonosModule],
  controllers: [ReservasController, SolicitudesEntrenoController],
  providers: [ReservasService, SolicitudesEntrenoService],
})
export class ReservasModule {}
