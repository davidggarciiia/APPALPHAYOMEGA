import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Ip,
  Param,
  Patch,
  Post,
  Query,
} from "@nestjs/common"
import { z } from "zod"
import {
  ActualizarLeadSchema,
  ConsultarLeadsSchema,
  CrearLeadSchema,
  type ActualizarLead,
  type ConsultarLeads,
  type CrearLead,
  type Lead,
  type ListadoLeads,
} from "@alpha-omega/shared"

import { EntradaApiPipe } from "../comun/entrada-api.pipe.js"
import { Publico } from "../identity/publico.decorator.js"
import { Roles } from "../identity/roles.decorator.js"
import { LeadsService } from "./leads.service.js"

@Controller("leads")
@Roles("entrenador")
export class LeadsController {
  constructor(private readonly leads: LeadsService) {}

  /**
   * Público porque quien rellena el formulario todavía no tiene cuenta. Responde siempre
   * lo mismo: así nadie averigua si un teléfono ya estaba guardado.
   */
  @Publico()
  @Post()
  async recibir(
    @Body(new EntradaApiPipe(CrearLeadSchema)) datos: CrearLead,
    @Ip() origen: string,
  ): Promise<Record<string, never>> {
    await this.leads.recibir(datos, origen)
    return {}
  }

  @Get()
  listar(
    @Query(new EntradaApiPipe(ConsultarLeadsSchema)) consulta: ConsultarLeads,
  ): Promise<ListadoLeads> {
    return this.leads.listar(consulta)
  }

  @Patch(":id")
  actualizar(
    @Param("id", new EntradaApiPipe(z.uuid())) id: string,
    @Body(new EntradaApiPipe(ActualizarLeadSchema)) datos: ActualizarLead,
  ): Promise<Lead> {
    return this.leads.actualizar(id, datos)
  }

  @Delete(":id")
  @HttpCode(HttpStatus.NO_CONTENT)
  borrar(@Param("id", new EntradaApiPipe(z.uuid())) id: string): Promise<void> {
    return this.leads.borrar(id)
  }
}
