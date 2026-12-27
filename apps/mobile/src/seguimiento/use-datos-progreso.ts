import { useCallback, useEffect, useRef, useState } from "react"
import { useFocusEffect } from "expo-router"
import type {
  ConfiguracionSeguimiento,
  DiaDeSeguimiento,
  Evolucion,
  ListadoMedidas,
  MedioFoto,
  ProgresionFuerza,
  ProximaRevision,
  PruebaFisica,
  SolicitudFotos,
} from "@alpha-omega/shared"
import { hoyAgenda, lunesDeSemana, sumarDias } from "../entrenamiento/fechas"
import { faltaDe } from "../lib/errores"
import type { ApiSeguimiento } from "./api"
import type { ApiMedios } from "./medios-api"
import type { ApiEvolucionAvisos, ApiValoracionesCliente } from "./valoraciones-api"

export type FuentesDeProgreso = {
  clienteId: string
  seguimiento: ApiSeguimiento
  valoraciones?: ApiValoracionesCliente & Pick<ApiEvolucionAvisos, "evolucion">
  medios?: ApiMedios
}
export type Datos = {
  configuracion: ConfiguracionSeguimiento
  dias: DiaDeSeguimiento[]
  medidas: ListadoMedidas
  fuerza: ProgresionFuerza["ejercicios"]
  pruebas: PruebaFisica[]
}

const AVISO_COMPOSICION = "No se pudo cargar la composición corporal."
const AVISO_FOTOS = "No se pudieron cargar tus fotos."
const AVISO_SOLICITUDES = "No se pudieron cargar las solicitudes de fotos."
const AVISO_DATOS = "No se pudo actualizar. Ves los últimos datos disponibles."

type CargaProgreso = {
  datos: Datos | null
  setDatos: React.Dispatch<React.SetStateAction<Datos | null>>
  proxima: ProximaRevision | null
  evolucion: Evolucion | null
  fotos: MedioFoto[]
  setFotos: React.Dispatch<React.SetStateAction<MedioFoto[]>>
  solicitudes: SolicitudFotos[]
  error: string
  reintentable: boolean
  erroresAdicionales: string[]
  cargasAdicionales: number
  recargar: () => void
  lunes: string
  escribir: <T>(enviar: () => Promise<T>, aplicar: (resultado: T) => void) => Promise<void>
}

/** La pantalla se monta por cliente. Una renovación no borra el resultado anterior. */
export function useDatosProgreso(
  { clienteId, seguimiento, medios, valoraciones }: FuentesDeProgreso,
  cerrarPrivados: () => void,
): CargaProgreso {
  const [datos, setDatos] = useState<Datos | null>(null)
  const [proxima, setProxima] = useState<ProximaRevision | null>(null)
  const [evolucion, setEvolucion] = useState<Evolucion | null>(null)
  const [fotos, setFotos] = useState<MedioFoto[]>([])
  const [solicitudes, setSolicitudes] = useState<SolicitudFotos[]>([])
  const [error, setError] = useState("")
  const [reintentable, setReintentable] = useState(true)
  const [erroresAdicionales, setErroresAdicionales] = useState<string[]>([])
  const [cargasAdicionales, setCargasAdicionales] = useState(0)
  const [intento, setIntento] = useState(0)
  const hoy = hoyAgenda()
  const lunes = lunesDeSemana(hoy)
  const cargado = useRef(false)
  const lectura = useRef<AbortController | null>(null)
  const version = useRef(0)
  const revocada = useRef(false)

  useEffect(
    () => () => {
      version.current++
    },
    [],
  )
  const recargar = useCallback(() => {
    if (!revocada.current) setIntento((n) => n + 1)
  }, [])

  // Retirar también el formulario y los diálogos. Las respuestas previas, aun de
  // escrituras ya enviadas al servidor, no pueden mostrar datos ni forzar una recarga.
  const sinAcceso = useCallback(
    (causa: unknown): boolean => {
      const falta = faltaDe(causa, "")
      if (falta.reintentable) return false
      version.current++
      revocada.current = true
      lectura.current?.abort()
      cargado.current = false
      setDatos(null)
      setEvolucion(null)
      setProxima(null)
      setFotos([])
      setSolicitudes([])
      setErroresAdicionales([])
      setCargasAdicionales(0)
      setReintentable(false)
      setError(falta.texto)
      cerrarPrivados()
      return true
    },
    [cerrarPrivados],
  )

  const escribir = async <T>(
    enviar: () => Promise<T>,
    aplicar: (resultado: T) => void,
  ): Promise<void> => {
    if (revocada.current) return
    const inicio = version.current
    let resultado: T
    try {
      resultado = await enviar()
    } catch (causa) {
      if (inicio === version.current && !sinAcceso(causa)) throw causa
      return
    }
    if (inicio === version.current) aplicar(resultado)
  }

  useFocusEffect(
    useCallback(() => {
      const control = new AbortController()
      lectura.current = control
      const { signal } = control
      const inicial = !cargado.current
      if (inicial) {
        revocada.current = false
        setDatos(null)
        setEvolucion(null)
        setProxima(null)
        setFotos([])
        setSolicitudes([])
        setError("")
        setReintentable(true)
        setErroresAdicionales([])
      }
      setCargasAdicionales(inicial ? (valoraciones ? 1 : 0) + (medios ? 2 : 0) : 0)
      const fallo = (causa: unknown, aviso: string) => {
        if (!signal.aborted && !sinAcceso(causa))
          setErroresAdicionales((e) => (e.includes(aviso) ? e : [...e, aviso]))
      }
      const acierto = (aviso: string) => {
        setErroresAdicionales((e) => (e.includes(aviso) ? e.filter((t) => t !== aviso) : e))
      }
      const adicional = <T>(consulta: Promise<T>, aviso: string, aplicar: (valor: T) => void) => {
        void consulta
          .then(
            (valor) => {
              if (signal.aborted) return
              aplicar(valor)
              acierto(aviso)
            },
            (causa: unknown) => fallo(causa, aviso),
          )
          .finally(() => {
            if (!signal.aborted && inicial) setCargasAdicionales((n) => n - 1)
          })
      }
      if (valoraciones) {
        adicional(
          valoraciones.evolucion(clienteId, undefined, signal),
          AVISO_COMPOSICION,
          setEvolucion,
        )
        // La siguiente cita es opcional, pero una denegación sigue siendo vinculante.
        void Promise.resolve()
          .then(() => (signal.aborted ? null : valoraciones.proximaRevision(clienteId, signal)))
          .then(
            (valor) => {
              if (!signal.aborted) setProxima(valor)
            },
            (causa: unknown) => {
              if (!signal.aborted) {
                if (!sinAcceso(causa)) setProxima(null)
              }
            },
          )
      }
      if (medios) {
        adicional(medios.fotosDeCliente(clienteId, signal), AVISO_FOTOS, (valor) =>
          setFotos(valor.fotos),
        )
        adicional(medios.solicitudes(clienteId, false, signal), AVISO_SOLICITUDES, (valor) =>
          setSolicitudes(valor.solicitudes),
        )
      }
      void (async () => {
        try {
          const lecturas = [
            seguimiento.configuracion(clienteId, signal),
            seguimiento.dias(clienteId, sumarDias(lunes, -7), hoy, signal),
            seguimiento.medidas(clienteId, signal),
            seguimiento.fuerza(clienteId, signal),
            seguimiento.pruebas(clienteId, signal),
          ] as const
          // Promise.all solo rechaza una vez. Una segunda respuesta puede revocar el permiso.
          for (const consulta of lecturas)
            void consulta.catch((causa: unknown) => {
              if (!signal.aborted) sinAcceso(causa)
            })
          const [configuracion, dias, medidas, fuerza, pruebas] = await Promise.all(lecturas)
          if (signal.aborted) return
          cargado.current = true
          revocada.current = false
          setError("")
          acierto(AVISO_DATOS)
          setDatos({
            configuracion,
            dias: dias.dias,
            medidas,
            fuerza: fuerza.ejercicios,
            pruebas: pruebas.pruebas,
          })
        } catch (causa) {
          if (signal.aborted) return
          if (!inicial) return fallo(causa, AVISO_DATOS)
          if (!sinAcceso(causa))
            setError(faltaDe(causa, "No se pudo cargar tu progreso. Revisa la conexión.").texto)
        }
      })()
      return () => {
        control.abort()
        if (lectura.current === control) lectura.current = null
      }
    }, [clienteId, seguimiento, valoraciones, medios, hoy, lunes, intento, sinAcceso]),
  )

  return {
    datos,
    setDatos,
    proxima,
    evolucion,
    fotos,
    setFotos,
    solicitudes,
    error,
    reintentable,
    erroresAdicionales,
    cargasAdicionales,
    recargar,
    lunes,
    escribir,
  }
}
