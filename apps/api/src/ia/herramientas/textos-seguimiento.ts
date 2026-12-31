import { SOLO_COMPROBADO, type Dia } from "./ayuda-seguimiento.js"

/** El día como se escribe. Los campos de entrada van sin tilde, igual que el resto. */
export const conTilde = (dia: Dia): string =>
  dia === "miercoles" ? "miércoles" : dia === "sabado" ? "sábado" : dia

/** Cierra toda comprobación: que quede claro que no se ha escrito nada y cómo seguir. */
export const siguientePaso = (impedimento?: string | null): string =>
  impedimento
    ? "No se ha escrito nada, y no se podrá mientras siga el impedimento."
    : SOLO_COMPROBADO
