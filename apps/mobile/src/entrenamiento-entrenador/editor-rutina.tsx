import { useEffect, useRef, useState } from "react"
import { Text, View, useWindowDimensions } from "react-native"
import { GuardarRutinaSchema } from "@alpha-omega/shared"
import type { ApiRutinas } from "./api-rutinas"
import type { ApiDeCatalogo } from "../catalogo-ejercicios/api"
import { nuevaSesion, convertirSesion } from "./editor-modelo"
import { cargarRutina, fichasDelPatron } from "./cargar-rutina"
import { BotonExportarRutina } from "./pdf/boton"
import { EditorPatron } from "./editor-patron"
import { revisarSesiones } from "./resumen-prescripcion"
import { AvisoDeError, BotonPrincipal, BotonSecundario, Campo } from "../componentes/formulario"
import { Esqueleto, GrupoEsqueletos } from "../componentes/esqueleto"
import { useTema } from "../tema"
import { useSalidaProtegida } from "../componentes/salida-protegida"

export function EditorRutina({
  id,
  api,
  catalogo,
  terminado,
}: {
  id: string
  api: ApiRutinas
  catalogo: ApiDeCatalogo
  terminado: () => void
}): React.JSX.Element {
  const { tema } = useTema()
  const { width } = useWindowDimensions()
  const [nombre, setNombre] = useState("")
  const vigente = useRef(true),
    enCurso = useRef(false)
  useEffect(() => {
    vigente.current = true
    return () => {
      vigente.current = false
    }
  }, [])
  const [sesiones, setSesiones] = useState(() => [nuevaSesion()])
  const [avisar, mostrarFaltas] = useState(false)
  const falta = avisar
    ? nombre.trim()
      ? revisarSesiones(sesiones)
      : "Escribe el nombre de la rutina."
    : null
  const version = JSON.stringify({ nombre, sesiones })
  const versionGuardada = useRef(version)
  const { permitir, proteccion } = useSalidaProtegida(version !== versionGuardada.current)
  const [revision, setRevision] = useState(0),
    [intento, setIntento] = useState(0)
  const [cargando, setCargando] = useState(id !== "nueva"),
    [ocupado, setOcupado] = useState(false),
    [error, setError] = useState("")
  useEffect(() => {
    if (id === "nueva") return
    let vigente = true
    setCargando(true)
    setError("")
    void api
      .leer(id)
      .then(async (rutina) => {
        const copia = await cargarRutina(rutina.patron, catalogo)
        if (!vigente) return
        setNombre(rutina.nombre)
        setRevision(rutina.revision)
        setSesiones(copia.sesiones)
        versionGuardada.current = JSON.stringify({
          nombre: rutina.nombre,
          sesiones: copia.sesiones,
        })
        setCargando(false)
        if (copia.retirados.length)
          setError(`Sustituye los ejercicios retirados para guardar: ${copia.retirados.join(", ")}`)
      })
      .catch(() => {
        if (vigente) setError("No se pudo cargar la rutina. Reintenta.")
      })
    return () => {
      vigente = false
    }
  }, [id, api, catalogo, intento])
  const datosDeRutina = () =>
    GuardarRutinaSchema.parse({
      nombre,
      patron: { sesiones: sesiones.map(convertirSesion) },
    })
  const guardar = async (): Promise<void> => {
    if (enCurso.current) return
    setError("")
    mostrarFaltas(true)
    if (!nombre.trim() || revisarSesiones(sesiones)) return
    mostrarFaltas(false)
    enCurso.current = true
    setOcupado(true)
    try {
      const datos = datosDeRutina()
      if (id === "nueva") await api.crear(datos)
      else await api.editar(id, { ...datos, revision })
      if (vigente.current) permitir(terminado)
    } catch {
      if (vigente.current)
        setError(
          id === "nueva"
            ? "No se pudo confirmar el guardado. Revisa los objetivos y mira en Rutinas si ya se guardó antes de reintentar, por si perdiste la conexión."
            : "No se pudo guardar. Revisa los objetivos; si la rutina cambió en otro dispositivo, recarga su versión actual.",
        )
    } finally {
      enCurso.current = false
      if (vigente.current) setOcupado(false)
    }
  }
  return (
    <View style={{ gap: 12 }}>
      {proteccion}
      <Text
        accessibilityRole="header"
        aria-level={width >= 1024 ? 2 : 1}
        style={{ fontFamily: tema.fuenteBoton, color: tema.texto, fontSize: 28 }}
      >
        {id === "nueva" ? "Nueva rutina" : "Editar rutina"}
      </Text>
      <Text style={{ fontFamily: tema.fuenteTexto, color: tema.textoTenue }}>
        Esta plantilla se puede reutilizar. Los planes asignados se mantienen.
      </Text>
      {cargando ? (
        // Si la carga falló, el aviso de abajo ofrece recargar: no se finge que sigue cargando.
        error !== "" ? null : (
          <GrupoEsqueletos>
            <View
              style={{ gap: 10 }}
              accessible
              accessibilityLabel="Cargando rutina"
              accessibilityRole="progressbar"
            >
              <Esqueleto alto={52} />
              <Esqueleto alto={120} radio={18} />
              <Esqueleto alto={120} radio={18} />
            </View>
          </GrupoEsqueletos>
        )
      ) : ocupado ? (
        <Text style={{ fontFamily: tema.fuenteTexto, color: tema.texto }}>Guardando rutina…</Text>
      ) : (
        <>
          <View>
            <Campo
              etiqueta="Nombre de la rutina"
              placeholder="Ej. Fuerza · Dos días"
              value={nombre}
              onChangeText={setNombre}
              maxLength={120}
            />
          </View>
          <EditorPatron sesiones={sesiones} cambiar={setSesiones} catalogo={catalogo} />
          {falta && <AvisoDeError mensaje={falta} />}
          <BotonPrincipal texto="Guardar rutina" onPress={() => void guardar()} />
          <BotonExportarRutina
            preparar={async (signal) => {
              const datos = datosDeRutina()
              const fichas = await fichasDelPatron(datos.patron, catalogo, {}, signal).then(
                (r) => r.fichas,
                () => undefined,
              )
              return {
                ...datos,
                fichas,
                nombres: Object.fromEntries(
                  sesiones.flatMap((s) => s.ejercicios.map((e) => [e.ejercicioId, e.nombre])),
                ),
              }
            }}
          />
        </>
      )}
      {error !== "" && (
        <>
          <AvisoDeError mensaje={error} />
          {id !== "nueva" && (
            <BotonSecundario
              texto="Recargar rutina del servidor"
              onPress={() => setIntento((n) => n + 1)}
            />
          )}
        </>
      )}
    </View>
  )
}
