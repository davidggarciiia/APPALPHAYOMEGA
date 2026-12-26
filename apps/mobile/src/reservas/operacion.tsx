import { useEffect, useRef, useState, type ReactNode } from "react"
import { Text, View } from "react-native"
import { AvisoDeError, BotonPrincipal, BotonSecundario } from "../componentes/formulario"
import { Hoja } from "../componentes/hoja"
import { ErrorDePermiso, ErrorDeSesion, ErrorDePeticion, ErrorDelServidor } from "../lib/http"
import { useEstilos } from "./estilos"
import type { ApiReservas } from "./api"

export type Ejecutar = (peticion: () => Promise<unknown>, exito: string) => void
export type Operaciones = { api: ApiReservas; ejecutar: Ejecutar }

type Intento = { peticion: () => Promise<unknown>; exito: string }

export function HojaAgenda({
  titulo,
  children,
  cerrar,
  comprobar,
  completar,
  revocar,
}: {
  titulo: string
  children: (ejecutar: Ejecutar) => ReactNode
  cerrar: () => void
  comprobar: () => void
  completar: (mensaje: string) => void
  revocar: (causa: unknown) => void
}): React.JSX.Element {
  const s = useEstilos()
  const [error, setError] = useState("")
  const [enCurso, setEnCurso] = useState(false)
  const [pendiente, setPendiente] = useState<Intento | null>(null)
  const bloqueo = useRef(false)
  const montada = useRef(true)
  useEffect(() => {
    montada.current = true
    return () => {
      montada.current = false
    }
  }, [])
  const enviar = async (intento: Intento) => {
    if (bloqueo.current) return
    bloqueo.current = true
    setEnCurso(true)
    setError("")
    try {
      await intento.peticion()
      if (montada.current) completar(intento.exito)
    } catch (causa) {
      if (!montada.current) return
      if (causa instanceof ErrorDeSesion || causa instanceof ErrorDePermiso) {
        revocar(causa)
        return
      }
      if (causa instanceof ErrorDePeticion) {
        setPendiente(null)
        setError(causa.message)
      } else if (causa instanceof ErrorDelServidor && causa.codigo === 404) {
        setPendiente(null)
        setError("Ya no está disponible. Actualiza la agenda.")
      } else {
        // Se reutiliza el cuerpo exacto de la operación. No se repite el cargo con otra clave.
        setPendiente(intento)
      }
    } finally {
      bloqueo.current = false
      if (montada.current) setEnCurso(false)
    }
  }
  return (
    <Hoja
      visible
      titulo={titulo}
      alCerrar={() => {
        if (!bloqueo.current) (pendiente ? comprobar : cerrar)()
      }}
    >
      <View style={s.grupo}>
        {pendiente ? (
          <View>
            <Text style={s.cuerpo} accessibilityLiveRegion="polite">
              No se pudo confirmar el cambio. Puedes repetir la misma operación o comprobar el
              resultado en la agenda.
            </Text>
            <BotonPrincipal
              texto="Reintentar operación"
              ocupado={enCurso}
              onPress={() => void enviar(pendiente)}
            />
            <BotonSecundario texto="Comprobar agenda" deshabilitado={enCurso} onPress={comprobar} />
          </View>
        ) : (
          <>
            <View
              pointerEvents={enCurso ? "none" : "auto"}
              accessibilityElementsHidden={enCurso}
              importantForAccessibility={enCurso ? "no-hide-descendants" : "auto"}
            >
              {children((peticion, exito) => void enviar({ peticion, exito }))}
            </View>
            {enCurso && (
              <Text style={s.detalle} accessibilityLiveRegion="polite">
                Guardando…
              </Text>
            )}
            {error !== "" && (
              <View>
                <AvisoDeError mensaje={error} />
                <BotonSecundario texto="Actualizar agenda" onPress={comprobar} />
              </View>
            )}
          </>
        )}
      </View>
    </Hoja>
  )
}
