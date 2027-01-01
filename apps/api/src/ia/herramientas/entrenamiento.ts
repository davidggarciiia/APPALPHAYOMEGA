import type { Herramienta } from "../herramienta.js"
import { HERRAMIENTAS_DE_CLIENTES } from "./clientes.js"
import { HERRAMIENTAS_DRIVE } from "./drive.js"
import { HERRAMIENTAS_DE_EJERCICIOS } from "./ejercicios.js"
import { HERRAMIENTAS_DE_NOVEDADES } from "./novedades.js"
import { HERRAMIENTAS_DE_PLANES } from "./planes.js"
import { HERRAMIENTAS_DE_PROGRESION } from "./progresion.js"
import { HERRAMIENTAS_DE_RUTINAS } from "./rutinas.js"
import { HERRAMIENTAS_DE_SESIONES } from "./sesiones.js"

/** Clientes, ejercicios, planes y entrenos. La nutrición y las citas están en `seguimiento.ts`. */
export const HERRAMIENTAS_DE_ENTRENAMIENTO: Herramienta[] = [
  ...HERRAMIENTAS_DE_CLIENTES,
  ...HERRAMIENTAS_DRIVE,
  ...HERRAMIENTAS_DE_EJERCICIOS,
  ...HERRAMIENTAS_DE_PLANES,
  ...HERRAMIENTAS_DE_RUTINAS,
  ...HERRAMIENTAS_DE_SESIONES,
  ...HERRAMIENTAS_DE_PROGRESION,
  ...HERRAMIENTAS_DE_NOVEDADES,
]
