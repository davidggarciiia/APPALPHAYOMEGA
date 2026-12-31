import { HttpException, HttpStatus, Injectable } from "@nestjs/common"

const VENTANA_MS = 10 * 60_000
export const ENVIOS_POR_ORIGEN = 5
/** Frena a quien reparte los envíos entre muchas direcciones y acota la memoria. */
export const ENVIOS_TOTALES = 100

/**
 * Límite del formulario público, el único sitio donde alguien sin cuenta escribe en
 * la base. `LimitadorDeIntentos` no sirve: solo cuenta fallos, y aquí cada envío es válido.
 *
 * Vive en memoria con la misma condición que aquel: una sola instancia del servidor.
 */
@Injectable()
export class LimitadorDeEnvios {
  /** Solo los admitidos y del más antiguo al más reciente: nunca pasa de ENVIOS_TOTALES. */
  private admitidos: Array<{ origen: string; en: number }> = []

  admitir(origen: string): void {
    const ahora = Date.now()
    this.admitidos = this.admitidos.filter((envio) => envio.en > ahora - VENTANA_MS)
    const propios = this.admitidos.filter((envio) => envio.origen === origen)
    const primero =
      propios.length >= ENVIOS_POR_ORIGEN
        ? propios[0]
        : this.admitidos.length >= ENVIOS_TOTALES
          ? this.admitidos[0]
          : undefined
    if (primero)
      throw new HttpException(
        {
          mensaje: "Hemos recibido muchos envíos seguidos. Espera un poco y vuelve a probar.",
          reintentarEnSegundos: Math.ceil((primero.en + VENTANA_MS - ahora) / 1000),
        },
        HttpStatus.TOO_MANY_REQUESTS,
      )
    this.admitidos.push({ origen, en: ahora })
  }
}
