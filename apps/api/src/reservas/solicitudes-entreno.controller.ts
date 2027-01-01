import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Req,
  UnauthorizedException,
} from "@nestjs/common"
import { z } from "zod"
import {
  AceptarSolicitudEntrenoSchema,
  PedirEntrenoSchema,
  RechazarSolicitudEntrenoSchema,
  type AceptarSolicitudEntreno,
  type ListadoSolicitudesEntreno,
  type MisEntrenosPersonales,
  type PedirEntreno,
  type RechazarSolicitudEntreno,
  type Reserva,
  type SolicitudEntreno,
} from "@alpha-omega/shared"
import { EntradaApiPipe } from "../comun/entrada-api.pipe.js"
import type { IdentidadVerificada, PeticionAutenticada } from "../identity/peticion.js"
import { Roles } from "../identity/roles.decorator.js"
import { SolicitudesEntrenoService } from "./solicitudes-entreno.service.js"

@Controller("solicitudes-entreno")
@Roles("cliente", "entrenador")
export class SolicitudesEntrenoController {
  constructor(private readonly solicitudes: SolicitudesEntrenoService) {}
  private actor(peticion: PeticionAutenticada): IdentidadVerificada {
    if (!peticion.usuario) throw new UnauthorizedException()
    return peticion.usuario
  }
  @Get()
  @Roles("entrenador")
  pendientes(@Req() peticion: PeticionAutenticada): Promise<ListadoSolicitudesEntreno> {
    return this.solicitudes.pendientes(this.actor(peticion))
  }
  @Get("mias")
  @Roles("cliente")
  mias(@Req() peticion: PeticionAutenticada): Promise<MisEntrenosPersonales> {
    return this.solicitudes.mias(this.actor(peticion))
  }
  @Post()
  @Roles("cliente")
  pedir(
    @Req() peticion: PeticionAutenticada,
    @Body(new EntradaApiPipe(PedirEntrenoSchema)) datos: PedirEntreno,
  ): Promise<SolicitudEntreno> {
    return this.solicitudes.pedir(this.actor(peticion), datos)
  }
  @Patch(":id/retirada")
  @Roles("cliente")
  retirar(
    @Req() peticion: PeticionAutenticada,
    @Param("id", new EntradaApiPipe(z.uuid())) id: string,
  ): Promise<SolicitudEntreno> {
    return this.solicitudes.retirar(this.actor(peticion), id)
  }
  @Patch(":id/aceptacion")
  @Roles("entrenador")
  aceptar(
    @Req() peticion: PeticionAutenticada,
    @Param("id", new EntradaApiPipe(z.uuid())) id: string,
    @Body(new EntradaApiPipe(AceptarSolicitudEntrenoSchema)) datos: AceptarSolicitudEntreno,
  ): Promise<Reserva> {
    return this.solicitudes.aceptar(this.actor(peticion), id, datos)
  }
  @Patch(":id/rechazo")
  @Roles("entrenador")
  rechazar(
    @Req() peticion: PeticionAutenticada,
    @Param("id", new EntradaApiPipe(z.uuid())) id: string,
    @Body(new EntradaApiPipe(RechazarSolicitudEntrenoSchema)) datos: RechazarSolicitudEntreno,
  ): Promise<SolicitudEntreno> {
    return this.solicitudes.rechazar(this.actor(peticion), id, datos)
  }
}
