import { useEffect, useMemo, useRef, useState } from "react"
import { Keyboard } from "react-native"
import { randomUUID } from "expo-crypto"
import { GuardarRutinaSchema, type GuardarRutina } from "@alpha-omega/shared"
import type { ApiDeCatalogo } from "../catalogo-ejercicios/api"
import { useSalidaProtegida } from "../componentes/salida-protegida"
import { faltaDe } from "../lib/errores"
import { ErrorDelServidor, ErrorDePeticion } from "../lib/http"
import type { ApiRutinas } from "./api-rutinas"
import { cargarRutina } from "./cargar-rutina"
import { nuevaSesion, convertirSesion, type SesionEditable } from "./editor-modelo"
import { revisarSesiones } from "./resumen-prescripcion"
import { copiarPatron, nombreDeCopia } from "./reutilizar-rutina"

export type PropsRutina = {
  id: string
  api: ApiRutinas
  catalogo: ApiDeCatalogo
  terminado: () => void
}

type Original = { nombre: string; sesiones: SesionEditable[]; revision: number; lectura: number }

type Edicion = {
  nombre: string
  setNombre: (valor: string) => void
  sesiones: SesionEditable[]
  setSesiones: (valor: SesionEditable[]) => void
  original: Original | null
  leer: () => void
  error: string
  falta: string | null
  preparando: boolean
  guardando: boolean
  obsoleta: boolean
  cambiaAccion: boolean
  sinAcceso: boolean
  sinGuardar: boolean
  proteccion: React.JSX.Element
  guardar: () => void
  datosDeRutina: () => GuardarRutina
}

// El editor sustituye la sesión que se modifica. Comparar solo las que cambiaron
// mantiene la salida protegida incluso si se deshacen todas las modificaciones.
function haCambiado(
  original: Original | null,
  nombre: string,
  sesiones: SesionEditable[],
): boolean {
  if (!original) return false
  if (original.nombre !== nombre || original.sesiones.length !== sesiones.length) return true
  return sesiones.some((s, i) => {
    const antes = original.sesiones[i]
    if (antes === s) return false
    if (antes?.id !== s.id || antes.nombre !== s.nombre || antes.diaSemana !== s.diaSemana)
      return true
    return JSON.stringify(s) !== JSON.stringify(antes)
  })
}

export function useEdicionRutina({ id, api, catalogo, terminado }: PropsRutina): Edicion {
  const nueva = id === "nueva"
  const [nombre, setNombre] = useState("")
  const [sesiones, setSesiones] = useState(() => [nuevaSesion()])
  const [original, base] = useState<Original | null>(() =>
    nueva ? { nombre: "", sesiones, revision: 0, lectura: 0 } : null,
  )
  const [avisar, mostrarFaltas] = useState(false)
  const [error, setError] = useState("")
  const [accion, cambiarAccion] = useState<"editar" | "pausa" | "copiar">("editar")
  const obsoleta = accion !== "editar"
  const [sinAcceso, denegar] = useState(false)
  const [preparando, cargando] = useState(!nueva)
  const [guardando, ocupar] = useState(false)
  const [intento, solicitar] = useState({ numero: 0, conCambios: false })
  const vigente = useRef(false)
  const enCurso = useRef(false)
  const sinGuardar = useMemo(
    () => haCambiado(original, nombre, sesiones),
    [nombre, original, sesiones],
  )
  const { permitir, proteccion } = useSalidaProtegida(sinGuardar)
  const falta = useMemo(
    () =>
      !avisar
        ? null
        : nombre.trim()
          ? revisarSesiones(sesiones)
          : "Escribe el nombre de la rutina.",
    [avisar, nombre, sesiones],
  )
  useEffect(() => {
    vigente.current = true
    return () => {
      vigente.current = false
    }
  }, [])

  useEffect(() => {
    if (accion !== "pausa") return
    // El botón ocupa el mismo lugar. Un doble toque en Guardar no debe crear otra rutina.
    const espera = setTimeout(() => cambiarAccion("copiar"), 320)
    return () => clearTimeout(espera)
  }, [accion])

  function retirarAcceso(causa: unknown): boolean {
    const falta = faltaDe(causa, "")
    const inexistente = causa instanceof ErrorDelServidor && causa.codigo === 404
    if (falta.reintentable && !inexistente) return false
    setError(inexistente ? "Esta rutina ya no está disponible." : falta.texto)
    denegar(true)
    mostrarFaltas(false)
    setSesiones([])
    setNombre("")
    base(null)
    return true
  }

  useEffect(() => {
    if (id === "nueva") return
    const controlador = new AbortController()
    const { signal } = controlador
    cargando(true)
    setError("")
    void api
      .leer(id, signal)
      .then(async (rutina) => {
        if (signal.aborted) return
        if (rutina.id !== id) throw new Error("Rutina distinta")
        const copia = await cargarRutina(rutina.patron, catalogo, signal)
        if (signal.aborted) return
        base({
          nombre: rutina.nombre,
          sesiones: copia.sesiones,
          revision: rutina.revision,
          lectura: intento.numero,
        })
        setNombre(rutina.nombre)
        setSesiones(copia.sesiones)
        mostrarFaltas(false)
        cambiarAccion("editar")
        denegar(false)
        if (copia.retirados.length)
          setError("Sustituye los ejercicios retirados para guardar. " + copia.retirados.join(", "))
      })
      .catch((causa: unknown) => {
        if (signal.aborted || retirarAcceso(causa)) return
        setError(
          intento.conCambios
            ? "No se pudo recargar la rutina. Se conservan tus cambios."
            : "No se pudo cargar la rutina. Reintenta.",
        )
      })
      .finally(() => {
        if (!signal.aborted) cargando(false)
      })
    return () => controlador.abort()
  }, [id, api, catalogo, intento])

  const datosDeRutina = () =>
    GuardarRutinaSchema.parse({
      nombre,
      patron: { sesiones: sesiones.map(convertirSesion) },
    })
  const guardar = async (): Promise<void> => {
    if (enCurso.current || preparando || !original || sinAcceso || accion === "pausa") return
    Keyboard.dismiss()
    if (!nombre.trim() || revisarSesiones(sesiones)) {
      mostrarFaltas(true)
      return
    }
    mostrarFaltas(false)
    let datos: GuardarRutina
    try {
      datos = datosDeRutina()
    } catch {
      setError("Revisa los nombres y los objetivos de las sesiones.")
      return
    }
    enCurso.current = true
    ocupar(true)
    setError("")
    try {
      if (nueva) await api.crear(datos)
      else if (obsoleta)
        await api.crear({
          nombre: nombreDeCopia(datos.nombre),
          patron: copiarPatron(datos.patron, randomUUID),
        })
      else await api.editar(id, { ...datos, revision: original.revision })
      // Una confirmación es definitiva aunque la navegación tarde otro fotograma.
      if (vigente.current) permitir(terminado)
    } catch (causa) {
      enCurso.current = false
      if (!vigente.current) return
      ocupar(false)
      if (retirarAcceso(causa)) return
      if (
        !nueva &&
        !obsoleta &&
        causa instanceof ErrorDelServidor &&
        causa.codigo === 409 &&
        (!(causa instanceof ErrorDePeticion) || causa.detalle.codigo === "revision_obsoleta")
      ) {
        cambiarAccion("pausa")
        setError(
          "La rutina ha cambiado en otro dispositivo. Puedes guardar tus cambios en una copia o recargar la versión actual.",
        )
      } else if (causa instanceof ErrorDePeticion) setError(causa.message)
      else
        setError(
          nueva || obsoleta
            ? "No se pudo confirmar el guardado. Comprueba en Mis rutinas si se guardó antes de reintentar."
            : "No se pudo guardar. Conservas tus cambios y puedes volver a intentarlo.",
        )
    }
  }
  return {
    nombre,
    setNombre,
    sesiones,
    setSesiones,
    original,
    leer: () => {
      if (!guardando && !preparando && !sinAcceso)
        solicitar((anterior) => ({ numero: anterior.numero + 1, conCambios: sinGuardar }))
    },
    error,
    falta,
    preparando,
    guardando,
    obsoleta,
    cambiaAccion: accion === "pausa",
    sinAcceso,
    sinGuardar,
    proteccion,
    guardar: () => void guardar(),
    datosDeRutina,
  }
}
