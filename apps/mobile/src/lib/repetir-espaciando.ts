/** Lo que dura el ritmo rápido: quien acaba de llegar a la pantalla la está mirando. */
const ATENTO_MS = 120_000
const MAXIMO_MS = 60_000

/**
 * Repite una lectura a ritmo rápido los dos primeros minutos y después cada vez más despacio, hasta
 * una por minuto. Un teléfono que consulta la red cada pocos segundos no deja descansar la antena.
 * `alMomento` mantiene el ritmo rápido mientras quede algo por enviar.
 */
export function repetirEspaciando(
  leer: () => void,
  ritmoMs: number,
  alMomento: () => boolean = () => false,
): { reiniciar: () => void; parar: () => void } {
  let espera = ritmoMs
  let transcurrido = 0
  let reloj: ReturnType<typeof setTimeout>
  const programar = (): void => {
    reloj = setTimeout(() => {
      transcurrido += espera
      if (alMomento()) espera = ritmoMs
      else if (transcurrido >= ATENTO_MS)
        espera = Math.max(ritmoMs, Math.min(espera * 2, MAXIMO_MS))
      programar()
      leer()
    }, espera)
  }
  programar()
  return {
    reiniciar: () => {
      clearTimeout(reloj)
      espera = ritmoMs
      transcurrido = 0
      programar()
    },
    parar: () => clearTimeout(reloj),
  }
}
