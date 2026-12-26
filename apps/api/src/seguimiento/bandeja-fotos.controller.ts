import { Controller, Get, Header } from "@nestjs/common"
import type { BandejaFotos } from "@alpha-omega/shared"

import { Roles } from "../identity/roles.decorator.js"
import { SolicitudesFotosService } from "./solicitudes-fotos.service.js"

/** Vista de la cartera completa. Las imágenes se autorizan aparte, al abrir cada una. */
@Controller("seguimiento")
export class BandejaFotosController {
  constructor(private readonly solicitudes: SolicitudesFotosService) {}

  @Get("bandeja-fotos")
  @Roles("entrenador")
  @Header("Cache-Control", "private, no-store")
  bandeja(): Promise<BandejaFotos> {
    return this.solicitudes.bandeja()
  }
}
