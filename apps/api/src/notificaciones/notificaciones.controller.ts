import { Controller, Get, Query, Req, UnauthorizedException } from "@nestjs/common"
import { z } from "zod"
import {
  ConsultaNotificacionesEntrenadorSchema,
  type ConsultaNotificacionesEntrenador,
  type ContadorNotificaciones,
  type PaginaNotificacionesEntrenador,
} from "@alpha-omega/shared"
import { EntradaApiPipe } from "../comun/entrada-api.pipe.js"
import type { PeticionAutenticada } from "../identity/peticion.js"
import { Roles } from "../identity/roles.decorator.js"
import { NotificacionesService } from "./notificaciones.service.js"

@Controller("notificaciones/entrenador")
@Roles("entrenador")
export class NotificacionesController {
  constructor(private readonly servicio: NotificacionesService) {}

  @Get("sin-leer")
  contador(
    @Req() peticion: PeticionAutenticada,
    @Query(new EntradaApiPipe(z.strictObject({}))) _consulta: object,
  ): Promise<ContadorNotificaciones> {
    if (!peticion.usuario) throw new UnauthorizedException()
    return this.servicio.contador(peticion.usuario)
  }

  @Get()
  pagina(
    @Req() peticion: PeticionAutenticada,
    @Query(new EntradaApiPipe(ConsultaNotificacionesEntrenadorSchema))
    consulta: ConsultaNotificacionesEntrenador,
  ): Promise<PaginaNotificacionesEntrenador> {
    if (!peticion.usuario) throw new UnauthorizedException()
    return this.servicio.pagina(peticion.usuario, consulta)
  }
}
