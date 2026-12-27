import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Param,
  Post,
  Put,
  Query,
  Req,
  UnauthorizedException,
  UseGuards,
} from "@nestjs/common"
import {
  CambiarDiaSchema,
  ConsultarPaginaSeguimientoSchema,
  ConsultarPeriodoSchema,
  FechaAgendaSchema,
  GuardarConfiguracionSeguimientoSchema,
  RegistrarMedidaSchema,
  RegistrarPruebaSchema,
  type CambiarDia,
  type ResumenMedidas,
  type CinturaDia,
  type ConfiguracionSeguimiento,
  type ConsultarPaginaSeguimiento,
  type ConsultarPeriodo,
  type DiaDeSeguimiento,
  type ListadoDias,
  type ListadoMedidas,
  type ListadoPruebas,
  type GuardarConfiguracionSeguimiento,
  type Medida,
  type PaginaMedidas,
  type PaginaPruebas,
  type PruebaFisica,
  type RegistrarMedida,
  type RegistrarPrueba,
} from "@alpha-omega/shared"
import { z } from "zod"

import { EntradaApiPipe } from "../comun/entrada-api.pipe.js"
import { AlcanceClienteGuard } from "../identity/alcance-cliente.guard.js"
import type { IdentidadVerificada, PeticionAutenticada } from "../identity/peticion.js"
import { RequiereConsentimientoDeSalud } from "../identity/consentimiento.guard.js"
import { Roles } from "../identity/roles.decorator.js"
import { SeguimientoService } from "./seguimiento.service.js"

const IdSchema = z.uuid()

/**
 * Seguimiento de un cliente. El día lo apunta solo el cliente; las medidas y
 * las pruebas también las toma su equipo. `AlcanceClienteGuard` limita al
 * cliente a lo suyo y al nutricionista a sus asignados.
 */
@Controller("seguimiento/clientes/:clienteId")
@UseGuards(AlcanceClienteGuard)
export class SeguimientoController {
  constructor(private readonly seguimiento: SeguimientoService) {}

  private actor(peticion: PeticionAutenticada): IdentidadVerificada {
    if (!peticion.usuario) throw new UnauthorizedException()
    return peticion.usuario
  }

  @Roles("cliente", "entrenador", "nutricionista")
  @Get("configuracion")
  configuracion(
    @Param("clienteId", new EntradaApiPipe(IdSchema)) clienteId: string,
  ): Promise<ConfiguracionSeguimiento> {
    return this.seguimiento.configuracion(clienteId)
  }

  @Roles("entrenador")
  @Put("configuracion")
  guardarConfiguracion(
    @Param("clienteId", new EntradaApiPipe(IdSchema)) clienteId: string,
    @Body(new EntradaApiPipe(GuardarConfiguracionSeguimientoSchema))
    datos: GuardarConfiguracionSeguimiento,
  ): Promise<ConfiguracionSeguimiento> {
    return this.seguimiento.guardarConfiguracion(clienteId, datos)
  }

  @Roles("cliente")
  @RequiereConsentimientoDeSalud()
  @Put("dias/:fecha")
  cambiarDia(
    @Param("clienteId", new EntradaApiPipe(IdSchema)) clienteId: string,
    @Param("fecha", new EntradaApiPipe(FechaAgendaSchema)) fecha: string,
    @Body(new EntradaApiPipe(CambiarDiaSchema)) cambio: CambiarDia,
  ): Promise<DiaDeSeguimiento> {
    return this.seguimiento.cambiarDia(clienteId, fecha, cambio)
  }

  @Roles("cliente", "entrenador", "nutricionista")
  @Get("dias")
  dias(
    @Param("clienteId", new EntradaApiPipe(IdSchema)) clienteId: string,
    @Query(new EntradaApiPipe(ConsultarPeriodoSchema)) periodo: ConsultarPeriodo,
  ): Promise<ListadoDias> {
    return this.seguimiento.dias(clienteId, periodo)
  }

  @Roles("cliente", "entrenador", "nutricionista")
  @RequiereConsentimientoDeSalud()
  @Post("medidas")
  registrarMedida(
    @Req() peticion: PeticionAutenticada,
    @Param("clienteId", new EntradaApiPipe(IdSchema)) clienteId: string,
    @Body(new EntradaApiPipe(RegistrarMedidaSchema)) datos: RegistrarMedida,
  ): Promise<Medida> {
    return this.seguimiento.registrarMedida(this.actor(peticion), clienteId, datos)
  }

  @Roles("cliente", "entrenador", "nutricionista")
  @Get("medidas")
  medidas(
    @Param("clienteId", new EntradaApiPipe(IdSchema)) clienteId: string,
  ): Promise<ListadoMedidas> {
    return this.seguimiento.medidas(clienteId)
  }

  /** El cliente borra una medida que tomó él mismo; las de su equipo no. */
  @Roles("cliente")
  @Delete("medidas/:medidaId")
  borrarMedida(
    @Req() peticion: PeticionAutenticada,
    @Param("clienteId", new EntradaApiPipe(IdSchema)) clienteId: string,
    @Param("medidaId", new EntradaApiPipe(IdSchema)) medidaId: string,
  ): Promise<Medida> {
    return this.seguimiento.borrarMedida(this.actor(peticion), clienteId, medidaId)
  }

  @Roles("entrenador")
  @Get("medidas/resumen")
  @Header("Cache-Control", "private, no-store")
  resumenMedidas(
    @Param("clienteId", new EntradaApiPipe(IdSchema)) clienteId: string,
  ): Promise<ResumenMedidas> {
    return this.seguimiento.resumenMedidas(clienteId)
  }

  @Roles("cliente")
  @Get("medidas/cintura/:fecha")
  @Header("Cache-Control", "private, no-store")
  cinturaDia(
    @Param("clienteId", new EntradaApiPipe(IdSchema)) clienteId: string,
    @Param("fecha", new EntradaApiPipe(FechaAgendaSchema)) fecha: string,
  ): Promise<CinturaDia> {
    return this.seguimiento.cinturaDia(clienteId, fecha)
  }

  /** Histórico completo, de la más reciente a la más antigua, página a página. */
  @Roles("cliente", "entrenador", "nutricionista")
  @Get("medidas/pagina")
  paginaMedidas(
    @Param("clienteId", new EntradaApiPipe(IdSchema)) clienteId: string,
    @Query(new EntradaApiPipe(ConsultarPaginaSeguimientoSchema))
    consulta: ConsultarPaginaSeguimiento,
  ): Promise<PaginaMedidas> {
    return this.seguimiento.paginaMedidas(clienteId, consulta)
  }

  @Roles("cliente", "entrenador")
  @RequiereConsentimientoDeSalud()
  @Post("pruebas")
  registrarPrueba(
    @Req() peticion: PeticionAutenticada,
    @Param("clienteId", new EntradaApiPipe(IdSchema)) clienteId: string,
    @Body(new EntradaApiPipe(RegistrarPruebaSchema)) datos: RegistrarPrueba,
  ): Promise<PruebaFisica> {
    return this.seguimiento.registrarPrueba(this.actor(peticion), clienteId, datos)
  }

  /** El cliente borra una prueba que anotó él mismo; las de su equipo no. */
  @Roles("cliente")
  @Delete("pruebas/:pruebaId")
  borrarPrueba(
    @Req() peticion: PeticionAutenticada,
    @Param("clienteId", new EntradaApiPipe(IdSchema)) clienteId: string,
    @Param("pruebaId", new EntradaApiPipe(IdSchema)) pruebaId: string,
  ): Promise<PruebaFisica> {
    return this.seguimiento.borrarPrueba(this.actor(peticion), clienteId, pruebaId)
  }

  @Roles("cliente", "entrenador", "nutricionista")
  @Get("pruebas")
  pruebas(
    @Param("clienteId", new EntradaApiPipe(IdSchema)) clienteId: string,
  ): Promise<ListadoPruebas> {
    return this.seguimiento.pruebas(clienteId)
  }

  @Roles("cliente", "entrenador", "nutricionista")
  @Get("pruebas/pagina")
  paginaPruebas(
    @Param("clienteId", new EntradaApiPipe(IdSchema)) clienteId: string,
    @Query(new EntradaApiPipe(ConsultarPaginaSeguimientoSchema))
    consulta: ConsultarPaginaSeguimiento,
  ): Promise<PaginaPruebas> {
    return this.seguimiento.paginaPruebas(clienteId, consulta)
  }
}
