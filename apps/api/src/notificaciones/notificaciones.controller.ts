import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Post,
  Query,
  Req,
  UnauthorizedException,
} from "@nestjs/common"
import { z } from "zod"
import {
  ConsultaNotificacionesEntrenadorSchema,
  MarcarBandejaSchema,
  type MarcarBandeja,
  type NovedadesLeidas,
  type ConsultaNotificacionesEntrenador,
  type ContadorNotificaciones,
  type PaginaNotificacionesEntrenador,
  PREFERENCIA_RESUMEN_AVISOS,
  type PaginaResumenAvisos,
} from "@alpha-omega/shared"
import { EntradaApiPipe } from "../comun/entrada-api.pipe.js"
import type { PeticionAutenticada } from "../identity/peticion.js"
import { Roles } from "../identity/roles.decorator.js"
import { NotificacionesService } from "./notificaciones.service.js"

@Controller("notificaciones/entrenador")
@Roles("entrenador")
export class NotificacionesController {
  constructor(private readonly servicio: NotificacionesService) {}

  @Post("lecturas")
  @HttpCode(200)
  marcar(
    @Req() peticion: PeticionAutenticada,
    @Body(new EntradaApiPipe(MarcarBandejaSchema)) datos: MarcarBandeja,
    @Query(new EntradaApiPipe(z.strictObject({}))) _consulta: object,
  ): Promise<NovedadesLeidas> {
    if (!peticion.usuario) throw new UnauthorizedException()
    return this.servicio.marcar(peticion.usuario, datos)
  }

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
    @Headers("prefer") preferencia?: string,
  ): Promise<PaginaNotificacionesEntrenador | PaginaResumenAvisos> {
    if (!peticion.usuario) throw new UnauthorizedException()
    return this.servicio.pagina(
      peticion.usuario,
      consulta,
      preferencia === PREFERENCIA_RESUMEN_AVISOS,
    )
  }
}
