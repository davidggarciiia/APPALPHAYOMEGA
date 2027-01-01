import { memo, useCallback, useEffect, useRef, useState } from "react"
import {
  ActivityIndicator,
  FlatList,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native"
import { SafeAreaView } from "react-native-safe-area-context"

import hierro from "../../assets/color/hierro.jpg"
import { Buscador } from "../componentes/buscador"
import { Cascada, TandaInicial } from "../componentes/entradas"
import { FotoPortada } from "../componentes/foto-portada"
import { useMovimientoReducido } from "../componentes/movimiento"
import { Pulsable } from "../componentes/pulsable"
import { useSubirPestana } from "../componentes/subir-pestana"
import { faltaDe, type Falta } from "../lib/errores"
import { crearEstilos, useTema } from "../tema"

import { paginaDelCatalogo, type ApiDeCatalogo, type EntradaCatalogo } from "./api"
import { FiltroDeGrupo, type FiltroMuscular } from "./filtro-de-grupo"
import { ETIQUETA_DE_GRUPO } from "./grupos"
import { MiniaturaEjercicio } from "./miniatura-ejercicio"
import { TecnicaEnLista, useFilaTecnica } from "./tecnica-en-lista"

import { useBusqueda } from "./use-busqueda"

export { ETIQUETA_DE_GRUPO }

/**
 * Cuántos ejercicios se piden de una vez. El catálogo pasa del millar: la lista
 * sigue pidiendo páginas al llegar al final, con un botón por si el gesto no basta.
 */
const POR_PAGINA = 50
/** Lo más que admite la API de una vez. */
const MAXIMO_POR_PAGINA = 100

type Fase = "cargando" | "listo" | "error"

/**
 * El catálogo que mantiene el entrenador.
 *
 * No sabe de rutas ni de sesión: recibe la API y avisa de a dónde quiere ir. Así
 * se prueba entera sin simular el navegador, y la ruta decide qué es «abrir».
 */
export function Catalogo({
  api,
  visita = 0,
  onNuevo,
  onAbrir,
}: {
  visita?: number
  api: ApiDeCatalogo
  onNuevo: () => void
  onAbrir: (id: string) => void
}): React.JSX.Element {
  const { tema } = useTema()
  const estilos = useEstilos()
  const { width, height } = useWindowDimensions()
  const [escribiendo, fijarEscribiendo] = useState(false)
  // En web, restaurar la cabecera en blur desplazaría la fila antes del clic.
  const sinCabecera = Platform.OS !== "web" && escribiendo && height < 820
  const compacta = height < 620 || width < 360
  const { abierta, alternar, cerrarTecnica, alMedir, listaTecnica } = useFilaTecnica()
  const reducido = useMovimientoReducido()
  useSubirPestana(() =>
    listaTecnica.ref.current?.scrollToOffset({ offset: 0, animated: !reducido }),
  )
  const { texto, consulta: busqueda, cambiar, confirmar, esperando } = useBusqueda()
  const [filtro, setFiltro] = useState<FiltroMuscular>(null)
  const grupo = filtro?.grupoPrincipal ?? filtro?.grupo ?? null
  const [verRetirados, setVerRetirados] = useState(false)
  const [intento, setIntento] = useState(0)

  const [fase, setFase] = useState<Fase>("cargando")
  const [actualizando, setActualizando] = useState(false)
  const [refrescando, setRefrescando] = useState(false)
  const [ejercicios, setEjercicios] = useState<EntradaCatalogo[]>([])
  const [origen, setOrigen] = useState("")
  const [total, setTotal] = useState(0)
  const [cargandoMas, setCargandoMas] = useState(false)
  const [errorMas, setErrorMas] = useState(false)
  const cargados = useRef({ origen: "", cuantos: 0 })
  /** Cuenta las consultas: una página tardía de una búsqueda anterior no se añade. */
  const consulta = useRef(0)
  const paginaPendiente = useRef<AbortController | null>(null)
  const [fallo, setFallo] = useState<Falta>({
    texto: "",
    reintentable: true,
    sesionCaducada: false,
  })

  const filtrar = useCallback(
    (nuevo: FiltroMuscular) => {
      confirmar()
      setFiltro(nuevo)
    },
    [confirmar],
  )

  useEffect(() => {
    // Una respuesta lenta de una búsqueda anterior llega con `vigente` en falso
    // y no pisa a la búsqueda actual.
    let vigente = true
    consulta.current += 1
    cerrarTecnica()
    setActualizando(true)
    setCargandoMas(false)
    setErrorMas(false)
    if (esperando) return

    const control = new AbortController()
    const nuevoOrigen = JSON.stringify([busqueda, filtro, verRetirados])
    // Al volver se renueva todo lo que ya estaba a la vista: pedir solo el primer tramo
    // encogería la lista y movería a quien la dejó a la mitad.
    const vistos = cargados.current.origen === nuevoOrigen ? cargados.current.cuantos : 0
    const limite = vistos > POR_PAGINA ? MAXIMO_POR_PAGINA : POR_PAGINA
    Promise.all(
      Array.from({ length: Math.max(1, Math.ceil(vistos / limite)) }, (_, tramo) =>
        paginaDelCatalogo(
          api,
          {
            buscar: busqueda || undefined,
            ...filtro,
            estado: verRetirados ? "retirado" : "publicado",
            limite,
            ...(tramo > 0 && { desplazamiento: tramo * limite }),
          },
          control.signal,
        ),
      ),
    )
      .then((tramos) => {
        if (!vigente) return

        const lista = [
          ...new Map(tramos.flatMap((t) => t.ejercicios).map((fila) => [fila.id, fila])).values(),
        ]
        cargados.current = { origen: nuevoOrigen, cuantos: lista.length }
        // Solo una consulta distinta vuelve arriba. Actualizar una ficha conserva la posición.
        setOrigen(nuevoOrigen)
        setEjercicios(lista)
        setTotal(tramos[0]!.total)
        setFase("listo")
        setActualizando(false)
        setRefrescando(false)
      })
      .catch((error: unknown) => {
        if (!vigente) return

        setFallo(faltaDe(error, "No hemos podido cargar los ejercicios."))
        setFase("error")
        setActualizando(false)
        setRefrescando(false)
      })

    return () => {
      vigente = false
      control.abort()
      paginaPendiente.current?.abort()
      paginaPendiente.current = null
    }
  }, [api, busqueda, filtro, verRetirados, intento, visita, cerrarTecnica, esperando])

  const cargarMas = (): void => {
    if (
      paginaPendiente.current ||
      cargandoMas ||
      actualizando ||
      esperando ||
      ejercicios.length >= total
    )
      return
    const control = new AbortController()
    paginaPendiente.current = control
    const esta = consulta.current
    setCargandoMas(true)
    setErrorMas(false)

    paginaDelCatalogo(
      api,
      {
        buscar: busqueda || undefined,
        ...filtro,
        estado: verRetirados ? "retirado" : "publicado",
        limite: POR_PAGINA,
        desplazamiento: ejercicios.length,
      },
      control.signal,
    )
      .then((listado) => {
        if (consulta.current !== esta || control.signal.aborted) return
        paginaPendiente.current = null
        const vistos = new Set(ejercicios.map((fila) => fila.id))
        const nuevos = listado.ejercicios.filter((fila) => !vistos.has(fila.id))
        cargados.current.cuantos = ejercicios.length + nuevos.length
        setEjercicios([...ejercicios, ...nuevos])
        // Si el servidor no da nada nuevo, no se insiste: así no hay bucle si el total miente.
        setTotal(nuevos.length === 0 ? ejercicios.length : listado.total)
        setCargandoMas(false)
      })
      .catch(() => {
        if (consulta.current !== esta || control.signal.aborted) return
        paginaPendiente.current = null
        setErrorMas(true)
        setCargandoMas(false)
      })
  }

  const hayFiltroPuesto = busqueda !== "" || grupo !== null
  const recortada = ejercicios.length < total
  const pendiente =
    actualizando || esperando || origen !== JSON.stringify([busqueda, filtro, verRetirados])

  const accionesCabecera = (
    <View style={estilos.accionesCabecera}>
      {/* Los retirados no se mezclan con los vigentes: se piden aparte. */}
      <Pressable
        onPress={() => {
          confirmar()
          setVerRetirados((ver) => !ver)
        }}
        accessibilityRole="button"
        accessibilityLabel={Platform.OS === "web" ? undefined : "Ver los ejercicios retirados"}
        style={[estilos.control, verRetirados && estilos.marcado]}
        accessibilityState={{ selected: verRetirados }}
        {...(Platform.OS === "web" && { "aria-pressed": verRetirados })}
      >
        <Text style={[estilos.retirados, verRetirados && estilos.retiradosPuesto]}>Retirados</Text>
      </Pressable>
      <Pressable
        onPress={onNuevo}
        accessibilityRole="button"
        accessibilityLabel={Platform.OS === "web" ? undefined : "Crear un ejercicio nuevo"}
        style={[estilos.control, estilos.marcado]}
      >
        <Text style={estilos.nuevo}>+ Nuevo</Text>
      </Pressable>
    </View>
  )
  const horizontal = width >= 630 && height < 490
  const desplazable = !horizontal && height < 490 && fase === "listo"
  const cabecera = sinCabecera ? undefined : (
    <View
      style={[
        estilos.cabecera,
        compacta && estilos.cabeceraCorta,
        desplazable && estilos.desplazable,
      ]}
    >
      <FotoPortada fuente={hierro} />
      <View style={{ maxWidth: "100%" }}>
        <Text
          accessibilityRole="header"
          aria-level={width >= 1024 ? 2 : 1}
          style={[estilos.titulo, compacta && estilos.tituloCorto]}
        >
          {grupo
            ? ETIQUETA_DE_GRUPO[grupo]
            : width >= 1024
              ? verRetirados
                ? "Retirados"
                : "Publicados"
              : "Ejercicios"}
        </Text>
        <Text style={estilos.cuenta} accessibilityLiveRegion="polite">
          {fase === "listo" && !actualizando
            ? total + (total === 1 ? " resultado" : " resultados")
            : "Catálogo"}
        </Text>
      </View>
      {accionesCabecera}
    </View>
  )
  return (
    <SafeAreaView edges={["left", "right"]} style={estilos.pantalla}>
      {!horizontal && !desplazable && cabecera}
      <View
        style={[
          estilos.buscador,
          (sinCabecera || horizontal || desplazable) && estilos.buscadorActivo,
        ]}
      >
        {horizontal && (
          <Text
            accessibilityRole="header"
            aria-level={width >= 1024 ? 2 : 1}
            style={[estilos.titulo, estilos.tituloCorto, estilos.tituloHorizontal]}
          >
            Ejercicios
          </Text>
        )}
        <Buscador
          enFila
          texto={texto}
          cambiar={cambiar}
          confirmar={confirmar}
          maximo={120}
          placeholder="Buscar ejercicio o material"
          alEnfocar={fijarEscribiendo}
          etiqueta={Platform.OS === "web" ? "Buscar por nombre" : "Buscar ejercicio"}
          actualizando={fase === "listo" && actualizando && !esperando}
        />
        {horizontal && accionesCabecera}
      </View>

      {/* Doce filtros en vertical se comen media pantalla; en una fila se deslizan. */}
      <FiltroDeGrupo filtro={filtro} cambiar={filtrar} margenHorizontal={16} />

      {fase === "cargando" ? (
        <View style={estilos.centrado}>
          <ActivityIndicator
            color={tema.acento}
            size="large"
            accessibilityLabel="Cargando los ejercicios"
          />
        </View>
      ) : fase === "error" ? (
        <View style={estilos.centrado}>
          <Text style={estilos.aviso} accessibilityRole="alert">
            {fallo.texto}
          </Text>
          {fallo.reintentable && (
            <Pressable
              style={({ pressed }) => [estilos.boton, pressed && estilos.pulsado]}
              onPress={() => {
                setFase("cargando")
                setIntento((n) => n + 1)
              }}
              accessibilityRole="button"
              accessibilityLabel="Reintentar"
            >
              <Text style={estilos.textoBoton}>Reintentar</Text>
            </Pressable>
          )}
        </View>
      ) : (
        <TandaInicial>
          <FlatList
            {...listaTecnica}
            testID="lista-ejercicios"
            ListHeaderComponent={desplazable ? cabecera : undefined}
            key={origen}
            data={ejercicios}
            keyExtractor={(fila) => fila.id}
            contentContainerStyle={estilos.lista}
            keyboardShouldPersistTaps="handled"
            refreshControl={
              <RefreshControl
                refreshing={refrescando}
                onRefresh={() => {
                  setRefrescando(true)
                  setIntento((n) => n + 1)
                }}
                tintColor={tema.acento}
                colors={[tema.acento]}
              />
            }
            initialNumToRender={10}
            maxToRenderPerBatch={10}
            windowSize={7}
            onEndReached={errorMas || pendiente ? undefined : cargarMas}
            style={pendiente ? estilos.pendiente : undefined}
            onEndReachedThreshold={0.5}
            renderItem={({ item, index }) => (
              <Cascada orden={index}>
                <Fila
                  ejercicio={item}
                  leer={api.leer}
                  abierta={abierta === item.id && !pendiente}
                  alMedir={alMedir}
                  pendiente={pendiente}
                  indice={index}
                  alternar={alternar}
                  onAbrir={onAbrir}
                />
              </Cascada>
            )}
            ListEmptyComponent={
              pendiente ? undefined : (
                <View style={estilos.sinResultados}>
                  <Text style={estilos.vacio} accessibilityLiveRegion="polite">
                    {hayFiltroPuesto
                      ? "Ningún ejercicio coincide con esa búsqueda."
                      : verRetirados
                        ? "No hay ejercicios retirados."
                        : "Todavía no hay ejercicios. Crea el primero con «+ Nuevo»."}
                  </Text>
                  {grupo ? (
                    <Pulsable style={estilos.limpiar} onPress={() => filtrar(null)}>
                      <Text style={estilos.enlace}>Buscar en todos los grupos</Text>
                    </Pulsable>
                  ) : busqueda ? (
                    <Text style={estilos.ayuda}>
                      Prueba con el nombre del material o con una abreviatura como RDL.
                      {verRetirados ? "" : " Las variantes menos habituales están en «Retirados»."}
                    </Text>
                  ) : null}
                </View>
              )
            }
            ListFooterComponent={
              recortada ? (
                <View style={estilos.pieCarga}>
                  <Text style={estilos.pie}>
                    {`Mostrando ${String(ejercicios.length)} de ${String(total)}.`}
                  </Text>
                  {errorMas && (
                    <Text style={estilos.pie} accessibilityRole="alert">
                      No hemos podido cargar más ejercicios.
                    </Text>
                  )}
                  {cargandoMas ? (
                    <ActivityIndicator
                      color={tema.acento}
                      accessibilityLabel="Cargando más ejercicios"
                    />
                  ) : (
                    <Pressable
                      style={({ pressed }) => [estilos.botonMas, pressed && estilos.pulsado]}
                      onPress={cargarMas}
                      accessibilityRole="button"
                      accessibilityLabel={
                        errorMas ? "Reintentar cargar más" : "Cargar más ejercicios"
                      }
                    >
                      <Text style={estilos.textoBoton}>
                        {errorMas ? "Reintentar" : "Cargar más"}
                      </Text>
                    </Pressable>
                  )}
                </View>
              ) : undefined
            }
          />
        </TandaInicial>
      )}
    </SafeAreaView>
  )
}

const Fila = memo(function Fila({
  indice,
  ejercicio,
  leer,
  alMedir,
  abierta,
  pendiente,
  alternar,
  onAbrir,
}: {
  alMedir: (id: string) => void
  abierta: boolean
  pendiente: boolean
  indice: number
  alternar: (id: string, indice: number) => void
  ejercicio: EntradaCatalogo
  leer: ApiDeCatalogo["leer"]
  onAbrir: (id: string) => void
}): React.JSX.Element {
  const estilos = useEstilos()
  const principal = ETIQUETA_DE_GRUPO[ejercicio.grupoPrincipal]
  const secundarios = ejercicio.gruposSecundarios.map((grupo) => ETIQUETA_DE_GRUPO[grupo])
  const retirado = ejercicio.estado === "retirado"
  const conTecnica =
    !("instrucciones" in ejercicio) ||
    ejercicio.instrucciones ||
    ejercicio.pasos.length ||
    ejercicio.evita ||
    ejercicio.consejos.length

  return (
    <View style={estilos.fila}>
      <View style={estilos.linea}>
        <Pressable
          style={({ pressed }) => [
            estilos.descripcion,
            retirado && estilos.filaApagada,
            pressed && estilos.filaPulsada,
          ]}
          onPress={() => onAbrir(ejercicio.id)}
          disabled={pendiente}
          // Un lector de pantalla lee la fila de una vez y no en trozos sueltos.
          accessible
          accessibilityRole="button"
          accessibilityLabel={
            Platform.OS === "web"
              ? undefined
              : `${ejercicio.nombre}. ${principal}${retirado ? ". Retirado" : ""}`
          }
          accessibilityHint="Abre el ejercicio para editarlo"
        >
          <MiniaturaEjercicio nombre={ejercicio.nombre} grupo={ejercicio.grupoPrincipal} />
          <View style={estilos.nombres}>
            <Text style={estilos.nombre}>{ejercicio.nombre}</Text>
            <Text style={estilos.grupos}>{[principal, ...secundarios].join(" · ")}</Text>
            {retirado && <Text style={estilos.marcaRetirado}>RETIRADO</Text>}
          </View>
        </Pressable>
        {Boolean(conTecnica) && (
          <Pulsable
            style={estilos.limpiar}
            accessibilityState={{ expanded: abierta }}
            aria-expanded={abierta}
            accessibilityLabel={(abierta ? "Cerrar técnica de " : "Técnica de ") + ejercicio.nombre}
            onPress={() => alternar(ejercicio.id, indice)}
            disabled={pendiente}
          >
            <Text style={estilos.enlace}>{abierta ? "Cerrar" : "Técnica"}</Text>
          </Pulsable>
        )}
      </View>
      {abierta && (
        <View style={estilos.detalle}>
          <TecnicaEnLista ejercicio={ejercicio} leer={leer} alMedir={alMedir} />
          <Pulsable style={estilos.limpiar} onPress={() => onAbrir(ejercicio.id)}>
            <Text style={estilos.enlace}>Editar ejercicio</Text>
          </Pulsable>
        </View>
      )}
    </View>
  )
})

const useEstilos = crearEstilos(({ tema }) =>
  StyleSheet.create({
    pantalla: { flex: 1, backgroundColor: tema.fondo },
    cabecera: {
      flexDirection: "row",
      alignItems: "flex-end",
      flexWrap: "wrap",
      justifyContent: "space-between",
      padding: 16,
      minHeight: 88,
      gap: 8,
      backgroundColor: "#101011",
      marginBottom: 12,
    },
    desplazable: { marginHorizontal: -16, marginTop: 4 },
    cabeceraCorta: { minHeight: 72, paddingVertical: 10, marginBottom: 8 },
    tituloHorizontal: { color: tema.texto },
    tituloCorto: { fontSize: 24, lineHeight: 31 },
    buscadorActivo: { paddingTop: 8 },
    cuenta: { fontFamily: tema.fuenteSemi, fontSize: 13, color: "#f3f1ea" },
    titulo: {
      fontFamily: tema.fuentePortada,
      fontSize: 28,
      lineHeight: 36,
      color: "#fff",
      textTransform: "uppercase",
    },
    accionesCabecera: { flexDirection: "row", alignItems: "center", gap: 6 },
    control: {
      paddingHorizontal: 10,
      minHeight: 44,
      borderRadius: 24,
      justifyContent: "center",
      backgroundColor: "rgba(12,12,12,0.84)",
    },
    marcado: { backgroundColor: "#f2d578" },
    nuevo: { fontFamily: tema.fuenteBoton, color: "#101011", fontSize: 14 },
    retirados: { fontFamily: tema.fuenteSemi, color: "#fff", fontSize: 14 },
    retiradosPuesto: { color: "#101011" },
    limpiar: { minHeight: 44, justifyContent: "center", paddingHorizontal: 4, alignSelf: "center" },
    enlace: { fontFamily: tema.fuenteSemi, fontSize: 14, color: tema.acento },
    buscador: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, gap: 10 },
    lista: { paddingHorizontal: 16, paddingBottom: 24, flexGrow: 1 },
    pendiente: { opacity: 0.62 },
    fila: { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: tema.borde },
    linea: { flexDirection: "row", gap: 10, alignItems: "center" },
    descripcion: {
      flex: 1,
      minHeight: 80,
      flexDirection: "row",
      alignItems: "center",
      paddingVertical: 10,
      gap: 10,
    },
    nombres: { flex: 1, minWidth: 0, gap: 5 },
    detalle: {
      padding: 14,
      marginBottom: 12,
      borderRadius: 14,
      backgroundColor: tema.superficie,
      gap: 8,
    },
    filaApagada: { opacity: 0.85 },
    filaPulsada: { backgroundColor: tema.superficie },
    nombre: { color: tema.texto, fontSize: 16, fontFamily: tema.fuenteBoton },
    grupos: { fontFamily: tema.fuenteTexto, color: tema.textoTenue, fontSize: 12 },
    marcaRetirado: {
      fontFamily: tema.fuenteBoton,
      color: tema.error,
      fontSize: 10,
      letterSpacing: 2,
    },
    centrado: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
    aviso: { fontFamily: tema.fuenteTexto, color: tema.texto, fontSize: 15, textAlign: "center" },
    sinResultados: { alignItems: "center", paddingHorizontal: 16 },
    ayuda: {
      fontSize: 14,
      lineHeight: 21,
      color: tema.textoSecundario,
      textAlign: "center",
      fontFamily: tema.fuenteTexto,
    },
    vacio: {
      fontFamily: tema.fuenteTexto,
      color: tema.textoTenue,
      fontSize: 14,
      textAlign: "center",
      lineHeight: 20,
      marginTop: 40,
    },
    pie: {
      fontFamily: tema.fuenteTexto,
      color: tema.textoTenue,
      fontSize: 12,
      textAlign: "center",
      marginTop: 12,
      lineHeight: 18,
    },
    boton: {
      borderColor: tema.acento,
      borderWidth: 1,
      borderRadius: 14,
      marginTop: 24,
      paddingHorizontal: 32,
      paddingVertical: 14,
    },
    pulsado: { opacity: 0.6 },
    textoBoton: {
      fontFamily: tema.fuenteBoton,
      color: tema.acento,
      fontSize: 13,
      letterSpacing: 2,
      textTransform: "uppercase",
    },
    pieCarga: { alignItems: "center", gap: 8, marginTop: 4 },
    botonMas: {
      borderColor: tema.acento,
      borderWidth: 1,
      borderRadius: 14,
      minHeight: 44,
      justifyContent: "center",
      paddingHorizontal: 32,
    },
  }),
)
