import { Module } from "@nestjs/common"

import { LeadsController } from "./leads.controller.js"
import { LeadsService } from "./leads.service.js"
import { LimitadorDeEnvios } from "./limitador-envios.service.js"

@Module({ controllers: [LeadsController], providers: [LeadsService, LimitadorDeEnvios] })
export class LeadsModule {}
