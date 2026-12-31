import { Module } from "@nestjs/common"

import { BonosModule } from "./bonos/bonos.module.js"
import { ReservasModule } from "./reservas/reservas.module.js"
import { DisponibilidadModule } from "./disponibilidad/disponibilidad.module.js"
import { CatalogoEjerciciosModule } from "./catalogo-ejercicios/catalogo-ejercicios.module.js"
import { EntrenamientoModule } from "./entrenamiento/entrenamiento.module.js"
import { CorreoModule } from "./correo/correo.module.js"
import { IaModule } from "./ia/ia.module.js"
import { IdentityModule } from "./identity/identity.module.js"
import { LeadsModule } from "./leads/leads.module.js"
import { MediosModule } from "./medios/medios.module.js"
import { NotificacionesModule } from "./notificaciones/notificaciones.module.js"
import { NutricionModule } from "./nutricion/nutricion.module.js"
import { PrismaModule } from "./prisma/prisma.module.js"
import { SaludModule } from "./salud/salud.module.js"
import { SeguimientoModule } from "./seguimiento/seguimiento.module.js"

/**
 * Raiz de la aplicacion. Cada modulo del mapa de capacidades se cuelga de aqui.
 */
@Module({
  imports: [
    PrismaModule,
    CorreoModule,
    IdentityModule,
    SaludModule,
    CatalogoEjerciciosModule,
    EntrenamientoModule,
    NutricionModule,
    NotificacionesModule,
    SeguimientoModule,
    MediosModule,
    BonosModule,
    ReservasModule,
    DisponibilidadModule,
    LeadsModule,
    IaModule,
  ],
})
export class AppModule {}
