import type { Herramienta } from "../herramienta.js"
import { HERRAMIENTAS_DE_BONOS } from "./bonos.js"
import { HERRAMIENTAS_DE_CITAS } from "./citas.js"
import { HERRAMIENTAS_DE_DIETAS } from "./dietas.js"
import { HERRAMIENTAS_DE_FOTOS } from "./fotos.js"
import { HERRAMIENTAS_DE_LEADS } from "./leads.js"
import { HERRAMIENTAS_DE_MEDIDAS } from "./medidas.js"
import { HERRAMIENTAS_DE_NUTRICIONISTAS } from "./nutricionistas.js"

/** Nutrición, seguimiento, leads y citas. Los entrenos están en `entrenamiento.ts`. */
export const HERRAMIENTAS_DE_SEGUIMIENTO: Herramienta[] = [
  ...HERRAMIENTAS_DE_NUTRICIONISTAS,
  ...HERRAMIENTAS_DE_DIETAS,
  ...HERRAMIENTAS_DE_MEDIDAS,
  ...HERRAMIENTAS_DE_FOTOS,
  ...HERRAMIENTAS_DE_LEADS,
  ...HERRAMIENTAS_DE_CITAS,
  ...HERRAMIENTAS_DE_BONOS,
]
