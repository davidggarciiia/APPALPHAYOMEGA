import {
  Body,
  Controller,
  Get,
  Put,
  Patch,
  HttpCode,
  Header,
  Headers,
  Param,
  Post,
  Query,
  Req,
  UnauthorizedException,
} from "@nestjs/common"
import { z } from "zod"
import {
  AsignarPlanSchema,
  CambiarBloqueSchema,
  type CambiarBloque,
  type PlanVigente,
  type PlanConPatron,
  type CoincidenciasDePlan,
  ConsultarCoincidenciasSchema,
  type ConsultarCoincidencias,
  type ProgresionFuerza,
  type DetalleProgresion,
  ConsultarResultadosSchema,
  type ConsultarResultados,
  type ListadoResultados,
  type PlanVigenteRespuesta,
  PREFERENCIA_PAUTA,
  type PautaSemanal,
  CambiarPrescripcionSchema,
  type CambiarPrescripcion,
  GuardarBorradorSchema,
  EnviarEntrenamientoSchema,
  type GuardarBorrador,
  type EnviarEntrenamiento,
  type Borrador,
  type ConfirmacionBorrador,
  PREFERENCIA_CONFIRMACION_BORRADOR,
  type ResultadoEntrenamiento,
  ConsultarSemanaSchema,
  type AsignarPlan,
  type ConsultarSemana,
  type ListadoAnteriores,
  type ApoyoRegistro,
  type ComparacionRevision,
  type SemanaPersonal,
  type SemanaFicha,
  PREFERENCIA_ACTIVIDAD,
  PREFERENCIA_ENTREGAS,
  type ActividadResultados,
  PREFERENCIA_INICIOS,
  PREFERENCIA_FUERZA_RIR,
  PREFERENCIA_REVISION,
  type RevisionEntrenador,
  type PlanAsignado,
  type SesionCliente,
  type EstadoSesionCliente,
  type SesionEntrenador,
  ConsultarNovedadesSchema,
  MarcarNovedadesLeidasSchema,
  type ConsultarNovedades,
  type ListadoNovedades,
  type MarcarNovedadesLeidas,
  type NovedadesLeidas,
  type ResumenSemanal,
} from "@alpha-omega/shared"
import { EntradaApiPipe } from "../comun/entrada-api.pipe.js"
import { Roles } from "../identity/roles.decorator.js"
import type { IdentidadVerificada, PeticionAutenticada } from "../identity/peticion.js"
import { PlanesService } from "./planes.service.js"
import { invalida } from "./documentos.js"
import { SesionesService } from "./sesiones.service.js"
import { RegistrosService } from "./registros.service.js"
import { AjustesService } from "./ajustes.service.js"
import { NovedadesService } from "./novedades.service.js"
import { ResumenSemanalService } from "./resumen-semanal.service.js"

@Controller("entrenamiento")
export class EntrenamientoController {
  constructor(
    private readonly planes: PlanesService,
    private readonly sesiones: SesionesService,
    private readonly registros: RegistrosService,
    private readonly ajustes: AjustesService,
    private readonly novedades: NovedadesService,
    private readonly resumenSemanal: ResumenSemanalService,
  ) {}

  private actor(peticion: PeticionAutenticada): IdentidadVerificada {
    if (!peticion.usuario) throw new UnauthorizedException()
    return peticion.usuario
  }

  @Roles("entrenador")
  @Get("resumen-semanal")
  resumen(
    @Req() peticion: PeticionAutenticada,
    @Query(new EntradaApiPipe(ConsultarSemanaSchema)) consulta: ConsultarSemana,
  ): Promise<ResumenSemanal> {
    return this.resumenSemanal.resumen(this.actor(peticion), consulta.semana)
  }

  // Compatibilidad histórica: el móvil ya no consume la revisión de sesiones.
  @Roles("entrenador")
  @Put("sesiones/:id/revision")
  revisar(
    @Req() peticion: PeticionAutenticada,
    @Param("id", new EntradaApiPipe(z.uuid())) id: string,
  ): Promise<SesionEntrenador> {
    return this.novedades.revisar(this.actor(peticion), id)
  }

  @Roles("cliente", "entrenador")
  @Get("clientes/:clienteId/novedades")
  novedadesDeCliente(
    @Req() peticion: PeticionAutenticada,
    @Param("clienteId", new EntradaApiPipe(z.uuid())) clienteId: string,
    @Query(new EntradaApiPipe(ConsultarNovedadesSchema)) consulta: ConsultarNovedades,
  ): Promise<ListadoNovedades> {
    return this.novedades.listar(this.actor(peticion), clienteId, consulta)
  }

  @Roles("cliente", "entrenador")
  @Post("sesiones/:id/novedades/leidas")
  @HttpCode(200)
  leerNovedades(
    @Req() peticion: PeticionAutenticada,
    @Param("id", new EntradaApiPipe(z.uuid())) id: string,
    @Body(new EntradaApiPipe(MarcarNovedadesLeidasSchema)) datos: MarcarNovedadesLeidas,
  ): Promise<NovedadesLeidas> {
    return this.novedades.marcarLeidas(this.actor(peticion), id, datos)
  }

  @Roles("entrenador")
  @Patch("sesiones/:id/prescripcion")
  ajustar(
    @Req() peticion: PeticionAutenticada,
    @Param("id", new EntradaApiPipe(z.uuid())) id: string,
    @Body(new EntradaApiPipe(CambiarPrescripcionSchema)) datos: CambiarPrescripcion,
  ): Promise<SesionEntrenador> {
    return this.ajustes.ajustar(this.actor(peticion), id, datos)
  }

  @Roles("cliente")
  @Get("sesiones/:id/borrador")
  @Header("Cache-Control", "private, no-store")
  borrador(
    @Req() peticion: PeticionAutenticada,
    @Param("id", new EntradaApiPipe(z.uuid())) id: string,
  ): Promise<Borrador | null> {
    return this.registros.leerBorrador(this.actor(peticion), id)
  }

  @Roles("cliente")
  @Put("sesiones/:id/borrador")
  @Header("Cache-Control", "private, no-store")
  async guardar(
    @Req() peticion: PeticionAutenticada,
    @Param("id", new EntradaApiPipe(z.uuid())) id: string,
    @Body(new EntradaApiPipe(GuardarBorradorSchema)) datos: GuardarBorrador,
    @Headers("prefer") preferencia?: string,
  ): Promise<Borrador | ConfirmacionBorrador> {
    const guardado = await this.registros.guardar(this.actor(peticion), id, datos)
    if (preferencia !== PREFERENCIA_CONFIRMACION_BORRADOR) return guardado
    return {
      sesionId: id,
      operacionId: datos.operacionId,
      revision: guardado.revision,
      revisionPrescripcion: guardado.revisionPrescripcion,
      actualizadoEn: guardado.actualizadoEn,
    }
  }

  @Roles("cliente")
  @Post("sesiones/:id/enviar")
  @HttpCode(200)
  enviar(
    @Req() peticion: PeticionAutenticada,
    @Param("id", new EntradaApiPipe(z.uuid())) id: string,
    @Body(new EntradaApiPipe(EnviarEntrenamientoSchema)) datos: EnviarEntrenamiento,
  ): Promise<ResultadoEntrenamiento> {
    return this.registros.enviar(this.actor(peticion), id, datos)
  }

  @Roles("cliente")
  @Get("sesiones/:id/apoyo")
  apoyo(
    @Req() peticion: PeticionAutenticada,
    @Param("id", new EntradaApiPipe(z.uuid())) id: string,
  ): Promise<ApoyoRegistro> {
    return this.sesiones.apoyo(this.actor(peticion), id)
  }

  @Roles("entrenador")
  @Header("Cache-Control", "private, no-store")
  @Get("sesiones/:id/comparacion")
  comparacion(
    @Req() peticion: PeticionAutenticada,
    @Param("id", new EntradaApiPipe(z.uuid())) id: string,
  ): Promise<ComparacionRevision> {
    return this.sesiones.comparacion(this.actor(peticion), id)
  }

  @Roles("cliente", "entrenador")
  @Get("sesiones/:id/anteriores")
  anteriores(
    @Req() peticion: PeticionAutenticada,
    @Param("id", new EntradaApiPipe(z.uuid())) id: string,
  ): Promise<ListadoAnteriores> {
    return this.sesiones.anteriores(this.actor(peticion), id)
  }

  @Roles("cliente", "entrenador")
  @Get("sesiones/:id/resultado")
  resultado(
    @Req() peticion: PeticionAutenticada,
    @Param("id", new EntradaApiPipe(z.uuid())) id: string,
  ): Promise<ResultadoEntrenamiento> {
    return this.registros.resultado(this.actor(peticion), id)
  }

  @Roles("entrenador")
  @Post("clientes/:clienteId/planes")
  asignar(
    @Req() peticion: PeticionAutenticada,
    @Param("clienteId", new EntradaApiPipe(z.uuid())) clienteId: string,
    @Body(new EntradaApiPipe(AsignarPlanSchema)) datos: AsignarPlan,
  ): Promise<PlanAsignado> {
    return this.planes.asignar(this.actor(peticion), clienteId, datos)
  }

  @Roles("entrenador")
  @Get("clientes/:clienteId/coincidencias")
  @Header("Cache-Control", "private, no-store")
  coincidencias(
    @Req() peticion: PeticionAutenticada,
    @Param("clienteId", new EntradaApiPipe(z.uuid())) clienteId: string,
    @Query(new EntradaApiPipe(ConsultarCoincidenciasSchema)) consulta: ConsultarCoincidencias,
  ): Promise<CoincidenciasDePlan> {
    return this.planes.coincidencias(this.actor(peticion), clienteId, consulta)
  }

  @Roles("entrenador")
  @Get("planes/:id")
  @Header("Cache-Control", "private, no-store")
  leerPlan(
    @Req() peticion: PeticionAutenticada,
    @Param("id", new EntradaApiPipe(z.uuid())) id: string,
  ): Promise<PlanConPatron> {
    return this.planes.leer(this.actor(peticion), id)
  }

  @Roles("cliente", "entrenador")
  @Get("clientes/:clienteId/plan")
  @Header("Cache-Control", "private, no-store")
  plan(
    @Req() peticion: PeticionAutenticada,
    @Param("clienteId", new EntradaApiPipe(z.uuid())) clienteId: string,
    @Query(new EntradaApiPipe(ConsultarSemanaSchema)) consulta: ConsultarSemana,
    @Headers("prefer") preferencia?: string,
  ): Promise<PlanVigenteRespuesta | PautaSemanal> {
    if (preferencia === PREFERENCIA_PAUTA)
      return this.planes.pauta(this.actor(peticion), clienteId, consulta.semana)
    return this.planes.vigente(this.actor(peticion), clienteId, consulta.semana)
  }

  @Roles("cliente", "entrenador")
  @Get("clientes/:clienteId/resultados")
  @Header("Cache-Control", "private, no-store")
  resultados(
    @Req() peticion: PeticionAutenticada,
    @Param("clienteId", new EntradaApiPipe(z.uuid())) clienteId: string,
    @Query(new EntradaApiPipe(ConsultarResultadosSchema)) consulta: ConsultarResultados,
    @Headers("prefer") preferencia?: string,
  ): Promise<ListadoResultados | ActividadResultados> {
    const identidad = this.actor(peticion)
    if (preferencia === PREFERENCIA_ENTREGAS || preferencia === PREFERENCIA_ACTIVIDAD)
      return this.sesiones.actividadResultados(
        identidad,
        clienteId,
        consulta.limite,
        preferencia === PREFERENCIA_ACTIVIDAD,
      )
    return this.sesiones.resultados(identidad, clienteId, consulta.limite)
  }

  @Roles("cliente", "entrenador")
  @Header("Cache-Control", "private, no-store")
  @Get("clientes/:clienteId/fuerza")
  fuerza(
    @Req() peticion: PeticionAutenticada,
    @Param("clienteId", new EntradaApiPipe(z.uuid())) clienteId: string,
    @Headers("prefer") preferencia?: string,
  ): Promise<ProgresionFuerza> {
    return this.sesiones.fuerza(
      this.actor(peticion),
      clienteId,
      preferencia === PREFERENCIA_FUERZA_RIR,
    )
  }

  @Roles("entrenador")
  @Header("Cache-Control", "private, no-store")
  @Get("clientes/:clienteId/progresion/:ejercicioId")
  progresionEjercicio(
    @Req() peticion: PeticionAutenticada,
    @Param("clienteId", new EntradaApiPipe(z.uuid())) clienteId: string,
    @Param("ejercicioId", new EntradaApiPipe(z.uuid())) ejercicioId: string,
  ): Promise<DetalleProgresion> {
    return this.sesiones.progresionEjercicio(this.actor(peticion), clienteId, ejercicioId)
  }

  @Roles("entrenador")
  @Patch("planes/:id/bloque")
  cambiarBloque(
    @Req() peticion: PeticionAutenticada,
    @Param("id", new EntradaApiPipe(z.uuid())) id: string,
    @Body(new EntradaApiPipe(CambiarBloqueSchema)) datos: CambiarBloque,
  ): Promise<PlanVigente> {
    return this.planes.cambiarBloque(this.actor(peticion), id, datos)
  }

  @Roles("cliente", "entrenador")
  @Header("Cache-Control", "private, no-store")
  @Get("clientes/:clienteId/sesiones")
  semana(
    @Req() peticion: PeticionAutenticada,
    @Param("clienteId", new EntradaApiPipe(z.uuid())) clienteId: string,
    @Query(new EntradaApiPipe(ConsultarSemanaSchema)) consulta: ConsultarSemana,
    @Headers("prefer") preferencia?: string,
  ): Promise<SemanaPersonal | SemanaFicha> {
    const identidad = this.actor(peticion)
    if (preferencia === PREFERENCIA_ACTIVIDAD)
      return this.sesiones.actividadFicha(identidad, clienteId, consulta.semana)
    return this.sesiones.semana(
      identidad,
      clienteId,
      consulta.semana,
      preferencia === PREFERENCIA_INICIOS,
    )
  }

  @Roles("cliente", "entrenador")
  @Get("sesiones/:id")
  @Header("Cache-Control", "private, no-store")
  leer(
    @Req() peticion: PeticionAutenticada,
    @Param("id", new EntradaApiPipe(z.uuid())) id: string,
    @Query("identificar", new EntradaApiPipe(z.literal("1").optional())) identificar?: "1",
    @Query("soloEstado", new EntradaApiPipe(z.literal("1").optional())) soloEstado?: "1",
    @Headers("prefer") preferencia?: string,
    @Query(
      "revisionVista",
      new EntradaApiPipe(
        z
          .string()
          .regex(/^(0|[1-9]\d{0,9})$/)
          .transform(Number)
          .pipe(z.int().nonnegative().max(2147483647))
          .optional(),
      ),
    )
    revisionVista?: number,
  ): Promise<SesionCliente | SesionEntrenador | EstadoSesionCliente | RevisionEntrenador> {
    const actor = this.actor(peticion)
    if (soloEstado && identificar) throw invalida("Elige una sola vista de la sesión")
    if (preferencia === PREFERENCIA_REVISION) {
      if (!identificar) throw invalida("Para revisar es necesario identificar la sesión")
      return this.sesiones.revision(actor, id, revisionVista)
    }
    if (revisionVista !== undefined)
      throw invalida("La versión de la pauta solo corresponde a la revisión")
    if (soloEstado) return this.sesiones.estadoCliente(actor, id)
    return this.sesiones.leer(actor, id, identificar === "1")
  }
}
