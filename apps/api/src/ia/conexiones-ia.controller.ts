import type { ConexionesIa } from "@alpha-omega/shared"
import {
  Controller,
  Delete,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Req,
} from "@nestjs/common"

import type { PeticionAutenticada } from "../identity/peticion.js"
import { Roles } from "../identity/roles.decorator.js"
import { TokensRefrescoService } from "../identity/tokens-refresco.service.js"
import { direccionMcp } from "./direccion-publica.js"

/** Lo que enseña «Conecta tu IA» en el perfil: la dirección y las que ya están conectadas. */
@Roles("entrenador", "nutricionista")
@Controller("conexiones-ia")
export class ConexionesIaController {
  constructor(private readonly refrescos: TokensRefrescoService) {}

  @Get()
  async listar(@Req() peticion: PeticionAutenticada): Promise<ConexionesIa> {
    return {
      direccion: direccionMcp(),
      conexiones: await this.refrescos.conexionesDe(peticion.usuario!.sub),
    }
  }

  @Delete(":id")
  @HttpCode(204)
  async desconectar(
    @Param("id", ParseUUIDPipe) id: string,
    @Req() peticion: PeticionAutenticada,
  ): Promise<void> {
    if (!(await this.refrescos.desconectar(peticion.usuario!.sub, id)))
      throw new NotFoundException("Esta conexión ya no existe")
  }
}
