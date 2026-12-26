import { useEffect, useRef, useState } from "react"
import type { MedioFoto, SolicitarSubida } from "@alpha-omega/shared"
import { faltaDe } from "../lib/errores"
import type { ApiMedios } from "./medios-api"
import { obtenerFoto, type FotoPreparada, type OrigenFoto } from "./preparar-foto"
import { soltarCopia, subirFoto } from "./subir-foto"

export type DestinoInicial = {
  clienteId: string
  valoracionId: string
  fechaToma: string
  api: ApiMedios
  nuevoId: () => string
  alBloquear: (bloqueado: boolean) => void
}

type DestinoProgreso = Omit<DestinoInicial, "valoracionId" | "alBloquear"> & {
  progresoDirecto: true
  alBloquear?: never
}

type Captura = {
  origen: OrigenFoto
  foto: FotoPreparada
  datos: Omit<SolicitarSubida, "tipoMime" | "bytes">
}
type Fase = "libre" | "preparando" | "previa" | "subiendo" | "confirmando" | "fallo"
type Aviso = { mensaje: string; ajustes?: boolean }

/** La copia y la misma operación sobreviven al fallo, pero nunca al desmontar la captura. */
export function useCapturaInicial(
  destino: DestinoInicial | DestinoProgreso,
  alGuardar: (medio: MedioFoto) => void,
  alReleer: () => void,
): {
  fase: Fase
  foto?: FotoPreparada
  aviso: Aviso | null
  elegir: (origen: OrigenFoto, pose: Pick<MedioFoto, "vista" | "etiqueta">) => Promise<void>
  origen?: OrigenFoto
  enviar: (fecha?: string) => Promise<void>
  descartar: () => void
  repetir: () => void
} {
  const { clienteId, fechaToma, api, nuevoId, alBloquear } = destino
  const [fase, cambiar] = useState<Fase>("libre")
  const [aviso, avisar] = useState<Aviso | null>(null)
  const captura = useRef<Captura | null>(null)
  const montado = useRef(true)
  const preparando = useRef(false)
  const envio = useRef<AbortController | null>(null)
  const porLiberar = useRef(new Set<string>())

  const soltar = (): void => {
    if (captura.current) soltarCopia(captura.current.foto.uri, porLiberar.current)
    captura.current = null
  }
  useEffect(() => {
    montado.current = true
    return () => {
      montado.current = false
      for (const uri of porLiberar.current) soltarCopia(uri, porLiberar.current)
      // Si el envío todavía lee el archivo, lo libera en su propio finally.
      if (envio.current) envio.current.abort()
      else soltar()
    }
  }, [])
  const bloqueado = fase !== "libre"
  useEffect(() => alBloquear?.(bloqueado), [alBloquear, bloqueado])

  const elegir = async (
    origen: OrigenFoto,
    { vista, etiqueta }: Pick<MedioFoto, "vista" | "etiqueta">,
  ): Promise<void> => {
    if (preparando.current || captura.current) return
    preparando.current = true
    cambiar("preparando")
    avisar(null)
    try {
      const resultado = await obtenerFoto(origen)
      if (resultado.tipo === "lista") {
        if (!montado.current) return soltarCopia(resultado.foto.uri, porLiberar.current)
        captura.current = {
          origen,
          foto: resultado.foto,
          datos: {
            operacionId: nuevoId(),
            clienteId,
            destino:
              "progresoDirecto" in destino
                ? { tipo: "progreso" }
                : { tipo: "valoracion", valoracionId: destino.valoracionId },
            vista,
            etiqueta,
            fechaToma,
          },
        }
      } else if (montado.current && resultado.tipo !== "cancelada") {
        avisar({
          mensaje: resultado.mensaje,
          ajustes: resultado.tipo === "sinPermiso" && resultado.ajustes,
        })
      }
    } finally {
      preparando.current = false
      if (montado.current) cambiar(captura.current ? "previa" : "libre")
    }
  }

  const enviar = async (fecha?: string): Promise<void> => {
    const pendiente = captura.current
    if (!pendiente || envio.current) return
    // En un reintento hay que mantener también la fecha de la primera confirmación.
    if (fase === "previa" && fecha && pendiente.datos.destino.tipo === "progreso")
      pendiente.datos.fechaToma = fecha
    avisar(null)
    const control = new AbortController()
    envio.current = control
    cambiar("subiendo")
    try {
      const medio = await subirFoto(api, pendiente.datos, pendiente.foto, control, () => {
        if (montado.current) cambiar("confirmando")
      })
      if (!montado.current) return
      if (medio.estado !== "disponible") throw new Error("Foto sin confirmar")
      soltar()
      cambiar("libre")
      alGuardar(medio)
    } catch (error) {
      if (montado.current) {
        if ("progresoDirecto" in destino)
          avisar({
            mensaje: faltaDe(
              error,
              "No se pudo confirmar la foto. Puedes reintentar sin repetir la toma.",
            ).texto,
          })
        cambiar("fallo")
      }
    } finally {
      envio.current = null
      if (!montado.current) soltar()
    }
  }

  const descartar = (): void => {
    if (!captura.current || envio.current) return
    soltar()
    cambiar("libre")
    avisar(null)
    // Si solo se perdió la respuesta, la foto ya podría estar en el historial.
    if (fase === "fallo") alReleer()
  }
  const repetir = (): void => {
    const anterior = captura.current
    if (!anterior || envio.current) return
    soltar()
    void elegir(anterior.origen, anterior.datos)
  }
  return {
    fase,
    origen: captura.current?.origen,
    foto: captura.current?.foto,
    aviso,
    elegir,
    enviar,
    descartar,
    repetir,
  }
}
