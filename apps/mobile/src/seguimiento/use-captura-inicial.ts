import { useEffect, useRef, useState } from "react"
import type { MedioFoto, SolicitarSubida } from "@alpha-omega/shared"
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

type Captura = {
  origen: OrigenFoto
  foto: FotoPreparada
  datos: Omit<SolicitarSubida, "tipoMime" | "bytes">
}
type Fase = "libre" | "preparando" | "previa" | "subiendo" | "confirmando" | "fallo"
type Aviso = { mensaje: string; ajustes?: boolean }

/** La copia y los datos del envío sobreviven al fallo, pero nunca a la visita. */
export function useCapturaInicial(
  { clienteId, valoracionId, fechaToma, api, nuevoId, alBloquear }: DestinoInicial,
  alGuardar: (medio: MedioFoto) => void,
  alReleer: () => void,
): {
  fase: Fase
  foto?: FotoPreparada
  aviso: Aviso | null
  elegir: (origen: OrigenFoto, pose: Pick<MedioFoto, "vista" | "etiqueta">) => Promise<void>
  enviar: () => Promise<void>
  descartar: () => void
  repetir: () => void
} {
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
  useEffect(() => alBloquear(bloqueado), [alBloquear, bloqueado])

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
            destino: { tipo: "valoracion", valoracionId },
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

  const enviar = async (): Promise<void> => {
    const pendiente = captura.current
    if (!pendiente || envio.current) return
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
    } catch {
      if (montado.current) cambiar("fallo")
    } finally {
      envio.current = null
      if (!montado.current) soltar()
    }
  }

  const descartar = (): void => {
    if (!captura.current || envio.current) return
    soltar()
    cambiar("libre")
    // Si solo se perdió la respuesta, la foto ya podría estar en la visita.
    if (fase === "fallo") alReleer()
  }
  const repetir = (): void => {
    const anterior = captura.current
    if (!anterior || envio.current) return
    soltar()
    void elegir(anterior.origen, anterior.datos)
  }
  return { fase, foto: captura.current?.foto, aviso, elegir, enviar, descartar, repetir }
}
