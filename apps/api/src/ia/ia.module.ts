import { Module } from "@nestjs/common"

import { AccesoIaService } from "./acceso/acceso-ia.service.js"
import { CodigosDeAcceso } from "./acceso/codigos.service.js"
import { OauthController } from "./acceso/oauth.controller.js"
import { ConexionesIaController } from "./conexiones-ia.controller.js"
import { McpController } from "./mcp.controller.js"

/** Conexión con la IA del entrenador y del nutricionista. SPEC-ia.md. */
@Module({
  controllers: [OauthController, McpController, ConexionesIaController],
  providers: [AccesoIaService, CodigosDeAcceso],
})
export class IaModule {}
