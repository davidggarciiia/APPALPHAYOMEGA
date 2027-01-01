import { Global, Module } from "@nestjs/common"
import { APP_GUARD } from "@nestjs/core"
import { JwtModule } from "@nestjs/jwt"

import { leerEnteroPositivo, leerSecretoJwt } from "../config/entorno.js"

import { ActivacionService } from "./activacion.service.js"
import { AlcanceClienteGuard } from "./alcance-cliente.guard.js"
import { ConsentimientoController } from "./consentimiento.controller.js"
import { ConsentimientoGuard } from "./consentimiento.guard.js"
import { ConsentimientoService } from "./consentimiento.service.js"
import { AlcanceClienteService } from "./alcance-cliente.service.js"
import { AsignacionesController } from "./asignaciones.controller.js"
import { AsignacionesService } from "./asignaciones.service.js"
import { AuthController } from "./auth.controller.js"
import { AuthService } from "./auth.service.js"
import { AutenticacionGuard } from "./autenticacion.guard.js"
import { LimitadorDeIntentos } from "./limitador-intentos.service.js"
import { PerfilController } from "./perfil.controller.js"
import { PerfilService } from "./perfil.service.js"
import { RolesGuard } from "./roles.guard.js"
import { RecuperacionService } from "./recuperacion.service.js"
import { UsuariosController } from "./usuarios.controller.js"
import { DriveController } from "./drive.controller.js"
import { UsuariosService } from "./usuarios.service.js"
import { TokensRefrescoService } from "./tokens-refresco.service.js"
import { validarEnlacesDeCuenta } from "./enlaces-cuenta.js"

const EXPIRACION_POR_DEFECTO_SEGUNDOS = 900

/**
 * Modulo `identity` del mapa de capacidades: quien entra y que puede tocar.
 *
 * Global porque registra el guard que protege toda la aplicacion y porque el
 * resto de modulos necesitaran comprobar identidad.
 */
@Global()
@Module({
  imports: [
    JwtModule.registerAsync({
      // Perezoso a proposito: leer el secreto al construir el modulo y no al
      // importar el fichero permite que los tests preparen el entorno antes.
      useFactory: () => {
        validarEnlacesDeCuenta()
        return {
          secret: leerSecretoJwt(),
          signOptions: {
            // En segundos y no en texto tipo "15m": el tipo de la libreria solo
            // admite un punado de formatos de texto concretos, y un numero no deja
            // lugar a interpretacion.
            expiresIn: leerEnteroPositivo(
              "JWT_EXPIRACION_ACCESO_SEGUNDOS",
              EXPIRACION_POR_DEFECTO_SEGUNDOS,
            ),
          },
        }
      },
    }),
  ],
  controllers: [
    AuthController,
    UsuariosController,
    DriveController,
    PerfilController,
    AsignacionesController,
    ConsentimientoController,
  ],
  providers: [
    AuthService,
    TokensRefrescoService,
    ActivacionService,
    RecuperacionService,
    UsuariosService,
    PerfilService,
    AsignacionesService,
    LimitadorDeIntentos,
    AlcanceClienteService,
    ConsentimientoService,
    // No es global. Se pone a mano en las rutas que tratan datos de un cliente
    // concreto: ponerlo global obligaria a excluir rutas una a una, que es otra
    // vez la regla al reves.
    AlcanceClienteGuard,
    // Registrados asi, los dos guards cubren TODA ruta de la aplicacion,
    // incluidas las de modulos que todavia no existen. Son la pieza que hace que
    // cerrar sea el comportamiento por defecto y abrir requiera escribirlo.
    //
    // El orden importa y es el de esta lista: primero quien eres, despues que
    // puedes. El segundo cuenta con que el primero ya dejo el usuario verificado
    // en la peticion.
    { provide: APP_GUARD, useClass: AutenticacionGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    // Tercero: solo actúa en rutas marcadas que guardan datos de salud.
    { provide: APP_GUARD, useClass: ConsentimientoGuard },
  ],
  exports: [
    AuthService,
    TokensRefrescoService,
    AlcanceClienteService,
    AlcanceClienteGuard,
    ConsentimientoService,
    JwtModule,
  ],
})
export class IdentityModule {}
