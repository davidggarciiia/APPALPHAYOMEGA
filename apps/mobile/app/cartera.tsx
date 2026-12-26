import { useFocusEffect, useRouter } from "expo-router"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  FlatList,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native"
import { SafeAreaView } from "react-native-safe-area-context"
import type { EstadoUsuario, ResumenUsuario } from "@alpha-omega/shared"
import Svg, { Circle, Path } from "react-native-svg"

import { AccionesCliente } from "../src/cartera/acciones-cliente"
import { Aviso } from "../src/componentes/aviso"
import { BotonEnlace, BotonPrincipal, BotonSecundario } from "../src/componentes/botones"
import { Esqueleto, GrupoEsqueletos } from "../src/componentes/esqueleto"
import { Icono } from "../src/componentes/iconos"
import { ETIQUETA_DE_ESTADO, InsigniaDeEstado } from "../src/componentes/insignia-estado"
import { Pulsable } from "../src/componentes/pulsable"
import { listarUsuarios } from "../src/lib/api"
import { faltaDe, type Falta } from "../src/lib/errores"
import { useSesion } from "../src/sesion"
import { alto, espacio, radio, crearEstilos, useTema } from "../src/tema"

/**
 * Cuantos clientes se piden de una vez.
 *
 * Si la cartera pasa de esa cifra, la pantalla lo dice en voz alta ("mostrando
 * 100 de 130") y ofrece cargar el siguiente tramo: es lo que evita que alguien
 * de por perdido a un cliente que si estaba.
 */
const LIMITE = 100

/** Cuanto se espera a que el entrenador deje de teclear antes de preguntar. */
const ESPERA_DE_BUSQUEDA_MS = 300

const FILTROS: ReadonlyArray<{ etiqueta: string; estado: EstadoUsuario | null }> = [
  { etiqueta: "TODOS", estado: null },
  { etiqueta: "PENDIENTES DE ACTIVAR", estado: "pendiente" },
  { etiqueta: "ACTIVOS", estado: "activo" },
  { etiqueta: "DE BAJA", estado: "desactivado" },
]

type Fase = "cargando" | "listo" | "error"

/**
 * La cartera del entrenador.
 *
 * Solo lista clientes. El nutricionista y el empleado se administran desde sus
 * propias pantallas (tareas 17 y 18): mezclarlos aqui convertiria la lista de
 * trabajo diario en un listin de todo el mundo.
 */
export default function Cartera(): React.JSX.Element {
  const { tema } = useTema()
  const estilos = useEstilos()
  const { estado: sesion, pedir } = useSesion()
  const router = useRouter()

  const [texto, setTexto] = useState("")
  const [enfocado, setEnfocado] = useState(false)
  const [busqueda, setBusqueda] = useState("")
  const [filtro, setFiltro] = useState<EstadoUsuario | null>(null)
  const [intento, setIntento] = useState(0)

  const [fase, setFase] = useState<Fase>("cargando")
  const [actualizando, setActualizando] = useState(false)
  const [refrescando, setRefrescando] = useState(false)
  const [ultima, setUltima] = useState<{
    clientes: ResumenUsuario[]
    total: number
    filtro: EstadoUsuario | null
    busqueda: string
  }>({ clientes: [], total: 0, filtro: null, busqueda: "" })
  const { clientes, total } = ultima
  const [porApellidos, setPorApellidos] = useState(false)
  const [elegido, setElegido] = useState<string | null>(null)
  const [cargandoMas, setCargandoMas] = useState(false)
  const [falloMas, setFalloMas] = useState(false)
  // Cada carga completa abre una generacion nueva: un "cargar mas" que sale de una
  // lista anterior (otro filtro, otra busqueda) no puede colgarse de la actual.
  const generacion = useRef(0)
  const [fallo, setFallo] = useState<Falta>({
    texto: "",
    reintentable: true,
    sesionCaducada: false,
  })

  const tokenAcceso =
    sesion.fase === "dentro" && sesion.usuario.rol === "entrenador" ? sesion.tokenAcceso : null

  // Preguntar en cada pulsacion son diez peticiones para escribir "Fernandez", y
  // las respuestas pueden llegar desordenadas. Se espera a que pare de teclear.
  useEffect(() => {
    const reloj = setTimeout(() => {
      setBusqueda(texto.trim())
    }, ESPERA_DE_BUSQUEDA_MS)

    return () => {
      clearTimeout(reloj)
    }
  }, [texto])

  useEffect(() => {
    if (tokenAcceso === null) {
      return
    }

    // React ejecuta esta limpieza antes de volver a lanzar el efecto, asi que
    // una respuesta lenta de una busqueda anterior llega con `vigente` en falso
    // y no pisa a la busqueda actual.
    let vigente = true
    generacion.current += 1
    setCargandoMas(false)
    setFalloMas(false)
    setElegido(null)
    setActualizando(true)

    listarUsuarios(pedir, {
      rol: "cliente",
      buscar: busqueda === "" ? undefined : busqueda,
      estado: filtro ?? undefined,
      limite: LIMITE,
      desde: 0,
    })
      .then((listado) => {
        if (!vigente) return

        generacion.current += 1
        setUltima({ clientes: listado.usuarios, total: listado.total, filtro, busqueda })
        setFase("listo")
        setActualizando(false)
        setRefrescando(false)
      })
      .catch((error: unknown) => {
        if (!vigente) return

        setFallo(faltaDe(error, "No hemos podido cargar tu cartera."))
        setFase("error")
        setActualizando(false)
        setRefrescando(false)
      })

    return () => {
      vigente = false
      generacion.current += 1
    }
  }, [tokenAcceso, pedir, busqueda, filtro, intento])

  // Al volver de una ficha, la lista se vuelve a pedir. Sin esto, dar de baja a
  // alguien y pulsar VOLVER lo dejaria pintado como ACTIVO, y en una pantalla de
  // permisos eso no es un detalle visual: es una mentira sobre quien tiene acceso.
  const primerFoco = useRef(true)
  useFocusEffect(
    useCallback(() => {
      if (primerFoco.current) {
        // El efecto de arriba ya ha pedido la lista al montar la pantalla.
        primerFoco.current = false
        return
      }

      setIntento((n) => n + 1)
    }, []),
  )

  const cargarMas = (): void => {
    if (actualizando || cargandoMas || cambiando) return
    const mia = generacion.current
    setCargandoMas(true)
    setFalloMas(false)
    listarUsuarios(pedir, {
      rol: "cliente",
      buscar: busqueda === "" ? undefined : busqueda,
      estado: filtro ?? undefined,
      limite: LIMITE,
      desde: clientes.length,
    })
      .then((listado) => {
        if (mia !== generacion.current) return

        // Si alguien se da de alta mientras tanto, la pagina siguiente repite filas.
        const ids = new Set(clientes.map((c) => c.id))
        const nuevos = listado.usuarios.filter((c) => !ids.has(c.id))
        // Si las altas o bajas mueven la página completa, no repetimos el
        // mismo desplazamiento para siempre ni mostramos un total desfasado.
        if (nuevos.length === 0 || clientes.length + nuevos.length > listado.total) {
          setIntento((n) => n + 1)
          return
        }
        setUltima({ clientes: [...clientes, ...nuevos], total: listado.total, filtro, busqueda })
        setCargandoMas(false)
      })
      .catch((causa: unknown) => {
        if (mia !== generacion.current) return
        const falta = faltaDe(causa, "No hemos podido cargar más clientes.")
        if (!falta.reintentable) {
          setFallo(falta)
          setElegido(null)
          setFase("error")
        } else setFalloMas(true)
        setCargandoMas(false)
      })
  }

  const hayFiltroPuesto = busqueda !== "" || filtro !== null
  const recortada = clientes.length < total
  // La consulta del servidor va con retardo. Durante esos 300 ms la persona
  // de la búsqueda anterior ya no es una opción válida para abrir una ficha.
  const cambiando = ultima.busqueda !== texto.trim() || ultima.filtro !== filtro
  const ordenadas = useMemo(() => {
    if (!porApellidos || recortada) return clientes
    return [...clientes].sort(
      (a, b) =>
        (a.apellidos || a.nombre).localeCompare(b.apellidos || b.nombre, "es") ||
        a.nombre.localeCompare(b.nombre, "es") ||
        a.id.localeCompare(b.id),
    )
  }, [clientes, porApellidos, recortada])
  const seleccionado = elegido && !cambiando ? clientes.find((c) => c.id === elegido) : undefined

  if (!tokenAcceso)
    return (
      <View style={estilos.error}>
        <Text style={estilos.nombre} accessibilityRole="alert">
          Esta pantalla requiere una cuenta de entrenador.
        </Text>
      </View>
    )

  return (
    <SafeAreaView edges={["left", "right"]} style={estilos.pantalla}>
      <View style={estilos.margenBuscador}>
        <View style={[estilos.buscador, enfocado && estilos.buscadorEnfocado]}>
          <View aria-hidden>
            <Svg width={20} height={20} viewBox="0 0 24 24">
              <Circle cx={10} cy={10} r={6} fill="none" stroke={tema.textoTenue} strokeWidth={2} />
              <Path d="M15 15l5 5" stroke={tema.textoTenue} strokeWidth={2} strokeLinecap="round" />
            </Svg>
          </View>
          <TextInput
            style={estilos.campo}
            value={texto}
            onChangeText={setTexto}
            onFocus={() => setEnfocado(true)}
            onBlur={() => setEnfocado(false)}
            placeholder="Buscar por nombre o correo"
            placeholderTextColor={tema.textoTenue}
            selectionColor={tema.acento}
            accessibilityLabel={
              Platform.OS === "web" ? "Buscar por nombre o correo" : "Buscar cliente"
            }
            accessibilityState={{ busy: actualizando || cambiando }}
            maxLength={80}
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="search"
          />
          {!!texto && (
            <BotonEnlace
              texto="Borrar"
              onPress={() => {
                setTexto("")
                setBusqueda("")
              }}
            />
          )}
        </View>
      </View>

      {fase === "cargando" ? (
        <CargaCartera />
      ) : (
        <>
          <ScrollView
            testID="filtros-cartera"
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={estilos.filtros}
            style={estilos.tiraFiltros}
            keyboardShouldPersistTaps="handled"
          >
            {FILTROS.map((opcion) => {
              const puesto = opcion.estado === filtro

              return (
                <Pressable
                  key={opcion.etiqueta}
                  style={[estilos.filtro, puesto && estilos.filtroPuesto]}
                  onPress={() => {
                    setFiltro(opcion.estado)
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={opcion.etiqueta}
                  accessibilityState={{ selected: puesto }}
                  hitSlop={2}
                >
                  <Text style={[estilos.textoFiltro, puesto && estilos.textoFiltroPuesto]}>
                    {opcion.etiqueta}
                  </Text>
                </Pressable>
              )
            })}
          </ScrollView>

          {fase === "error" ? (
            <View style={estilos.error}>
              <Aviso
                mensaje={fallo.texto}
                tipo="error"
                alReintentar={fallo.reintentable ? () => setIntento((n) => n + 1) : undefined}
              />
            </View>
          ) : (
            <View style={estilos.flexible}>
              <View style={estilos.resumen}>
                <Text style={estilos.cuenta} accessibilityLiveRegion="polite">
                  {actualizando || cambiando
                    ? "Buscando…"
                    : total + (total === 1 ? " cliente" : " clientes")}
                </Text>
                {!cambiando && !recortada && clientes.length > 1 && (
                  <View style={estilos.orden} accessibilityLabel="Orden de los clientes">
                    {(["Nombre", "Apellidos"] as const).map((criterio) => {
                      const activo = porApellidos === (criterio === "Apellidos")
                      return (
                        <Pulsable
                          key={criterio}
                          accessibilityState={{ selected: activo }}
                          accessibilityHint={`Ordenar la cartera por ${criterio.toLowerCase()}`}
                          onPress={() => setPorApellidos(criterio === "Apellidos")}
                          style={estilos.criterio}
                        >
                          <Text style={[estilos.criterioTexto, activo && estilos.criterioActivo]}>
                            {criterio}
                          </Text>
                        </Pulsable>
                      )
                    })}
                  </View>
                )}
              </View>
              <FlatList
                data={cambiando ? [] : ordenadas}
                keyExtractor={(cliente) => cliente.id}
                contentContainerStyle={estilos.lista}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="on-drag"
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
                renderItem={({ item }) => (
                  <Fila
                    cliente={item}
                    acciones={() => setElegido(item.id)}
                    onAbrir={() => {
                      router.push({ pathname: "/entrenador/cliente/[id]", params: { id: item.id } })
                    }}
                  />
                )}
                ListEmptyComponent={
                  cambiando ? undefined : (
                    <View style={estilos.vacio}>
                      <Icono nombre="clientes" color={tema.textoTenue} tamano={48} />
                      <Text style={estilos.textoVacio} accessibilityRole="header">
                        {hayFiltroPuesto ? "Nadie coincide" : "Aún no tienes clientes"}
                      </Text>
                      {hayFiltroPuesto ? (
                        <BotonEnlace
                          texto="Quitar filtros"
                          onPress={() => {
                            setTexto("")
                            setBusqueda("")
                            setFiltro(null)
                          }}
                        />
                      ) : (
                        <BotonSecundario
                          texto="Dar de alta"
                          sinMargen
                          onPress={() => router.push("/cliente/nuevo")}
                        />
                      )}
                    </View>
                  )
                }
                ListFooterComponent={
                  recortada && !cambiando ? (
                    <View style={estilos.piePagina}>
                      <Text style={estilos.pie}>
                        {`Mostrando ${String(clientes.length)} de ${String(total)}`}
                      </Text>
                      {falloMas && (
                        <Aviso mensaje="No hemos podido cargar más clientes." tipo="error" />
                      )}
                      <BotonEnlace
                        texto="Cargar más"
                        etiquetaAccesible={`Cargar más clientes, quedan ${String(total - clientes.length)}`}
                        ocupado={cargandoMas || actualizando}
                        onPress={cargarMas}
                      />
                    </View>
                  ) : undefined
                }
              />
            </View>
          )}
        </>
      )}
      {fase === "listo" && (
        <AccionesCliente
          cliente={seleccionado}
          cerrar={() => setElegido(null)}
          abrir={(destino) => {
            setElegido(null)
            router.push(destino)
          }}
        />
      )}
      <View testID="nuevo-cliente" style={estilos.nuevo}>
        <BotonPrincipal
          texto="+ NUEVO"
          sinMargen
          compacto
          etiquetaAccesible="Dar de alta a un cliente nuevo"
          onPress={() => router.push("/cliente/nuevo")}
        />
      </View>
    </SafeAreaView>
  )
}

function Fila({
  cliente,
  acciones,
  onAbrir,
}: {
  acciones: () => void
  cliente: ResumenUsuario
  onAbrir: () => void
}): React.JSX.Element {
  const estilos = useEstilos()
  const nombreCompleto = [cliente.nombre, cliente.apellidos].filter(Boolean).join(" ")
  const deBaja = cliente.estado === "desactivado"
  const { tema } = useTema()
  const { width, fontScale } = useWindowDimensions()
  const estrecha = width < 380 || fontScale > 1.15
  return (
    <View style={estilos.linea}>
      <Pulsable
        style={[estilos.fila, deBaja && estilos.filaApagada]}
        onPress={onAbrir}
        // Un lector de pantalla lee la fila entera de una vez en lugar de tres
        // trozos sueltos, que es como se pierde el estado.
        accessible
        accessibilityRole="button"
        accessibilityLabel={
          Platform.OS === "web"
            ? undefined
            : `${nombreCompleto}. ${ETIQUETA_DE_ESTADO[cliente.estado]}. ${cliente.email}`
        }
        accessibilityHint="Abre su ficha"
      >
        <View testID={`avatar-${cliente.id}`} style={estilos.avatar}>
          <Text aria-hidden style={estilos.inicial} maxFontSizeMultiplier={1.15}>
            {cliente.nombre.slice(0, 1).toUpperCase()}
            {cliente.apellidos?.slice(0, 1).toUpperCase()}
          </Text>
        </View>
        <View style={estilos.datos}>
          <Text style={estilos.nombre} numberOfLines={2}>
            {nombreCompleto}
          </Text>
          <Text style={estilos.correo} numberOfLines={1}>
            {cliente.email}
          </Text>
          {estrecha && (
            <View style={estilos.etiqueta}>
              <InsigniaDeEstado estado={cliente.estado} />
            </View>
          )}
        </View>

        {!estrecha && <InsigniaDeEstado estado={cliente.estado} />}
      </Pulsable>
      <Pulsable
        style={estilos.acciones}
        accessibilityLabel={`Acciones de ${nombreCompleto}`}
        accessibilityHint="Abre los accesos rápidos del cliente"
        onPress={acciones}
      >
        <View aria-hidden>
          <Svg width={24} height={24} viewBox="0 0 24 24">
            {[5, 12, 19].map((x) => (
              <Circle key={x} cx={x} cy={12} r={1.8} fill={tema.textoSecundario} />
            ))}
          </Svg>
        </View>
      </Pulsable>
    </View>
  )
}

function CargaCartera(): React.JSX.Element {
  const estilos = useEstilos()
  return (
    <View accessibilityLabel="Cargando tu cartera" accessibilityState={{ busy: true }}>
      <GrupoEsqueletos>
        <View style={estilos.filtros}>
          {[80, 112, 88].map((ancho) => (
            <View key={ancho} testID="chip-esqueleto-cartera">
              <Esqueleto ancho={ancho} alto={40} radio={radio.pastilla} />
            </View>
          ))}
        </View>
        <View style={estilos.lista}>
          {[0, 1, 2, 3, 4].map((indice) => (
            <View key={indice} testID="fila-esqueleto-cartera" style={estilos.fila}>
              <Esqueleto ancho={44} alto={44} radio={radio.campo} />
              <View style={estilos.datos}>
                <Esqueleto ancho="80%" alto={18} />
                <Esqueleto ancho="60%" alto={12} />
              </View>
            </View>
          ))}
        </View>
      </GrupoEsqueletos>
    </View>
  )
}

const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    pantalla: { flex: 1, backgroundColor: "transparent" },
    resumen: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: espacio[20],
      flexWrap: "wrap",
      minHeight: 32,
    },
    cuenta: { ...tipo.secundario, ...tipo.cifras, color: tema.textoTenue },
    orden: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: espacio[8] },
    criterio: { justifyContent: "center", paddingHorizontal: espacio[4] },
    criterioTexto: { ...tipo.secundario, fontFamily: tema.fuenteSemi },
    criterioActivo: { color: tema.acento, textDecorationLine: "underline" },
    acciones: { alignItems: "center", justifyContent: "center", borderRadius: radio.pastilla },
    etiqueta: { alignSelf: "flex-start" },
    flexible: { flex: 1, marginBottom: 80 },
    margenBuscador: { paddingHorizontal: espacio[20], paddingTop: espacio[8] },
    buscador: {
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: espacio[12],
      gap: espacio[8],
      backgroundColor: tema.superficie,
      borderWidth: 1,
      borderColor: tema.bordeFuerte,
      borderRadius: radio.campo,
    },
    buscadorEnfocado: { borderColor: tema.acento },
    campo: {
      ...tipo.cuerpo,
      flex: 1,
      minWidth: 0,
      color: tema.texto,
      minHeight: alto.campo,
      paddingVertical: espacio[12],
    },
    tiraFiltros: { flexGrow: 0, flexShrink: 0 },
    filtros: {
      flexDirection: "row",
      gap: espacio[8],
      paddingHorizontal: espacio[20],
      paddingTop: espacio[12],
      paddingBottom: espacio[4],
    },
    filtro: {
      borderColor: tema.bordeFuerte,
      borderWidth: 1,
      borderRadius: radio.pastilla,
      paddingHorizontal: espacio[12],
      height: 40,
      justifyContent: "center",
    },
    filtroPuesto: { backgroundColor: tema.acentoSuave, borderColor: tema.acento },
    textoFiltro: {
      fontFamily: tema.fuenteSemi,
      color: tema.textoTenue,
      fontSize: 12,
      letterSpacing: 1,
    },
    textoFiltroPuesto: { color: tema.acento },
    lista: { paddingHorizontal: espacio[20], paddingBottom: 12, gap: espacio[4], flexGrow: 1 },
    linea: {
      flexDirection: "row",
      alignItems: "center",
      gap: espacio[4],
      borderColor: tema.borde,
      borderBottomWidth: StyleSheet.hairlineWidth,
    },
    fila: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      flex: 1,
      minWidth: 0,
      paddingVertical: espacio[12],
      minHeight: 72,
      gap: espacio[12],
    },
    // La insignia expresa el estado. Mantener el contraste del correo incluso de baja.
    filaApagada: { opacity: 0.9 },
    avatar: {
      width: 44,
      height: 44,
      borderRadius: radio.campo,
      backgroundColor: tema.acentoSuave,
      alignItems: "center",
      justifyContent: "center",
    },
    inicial: { color: tema.acento, fontFamily: tema.fuenteBoton, fontSize: 18 },
    datos: { flex: 1, minWidth: 0, gap: espacio[4] },
    nombre: { ...tipo.fila, color: tema.texto },
    correo: { fontFamily: tema.fuenteTexto, color: tema.textoTenue, fontSize: 12 },
    error: { paddingHorizontal: espacio[20] },
    vacio: { alignItems: "center", gap: espacio[20], paddingVertical: 64 },
    textoVacio: { ...tipo.titulo, color: tema.texto, textAlign: "center" },
    piePagina: { gap: espacio[8], marginTop: espacio[12] },
    pie: {
      ...tipo.secundario,
      color: tema.textoTenue,
      textAlign: "center",
    },
    nuevo: { position: "absolute", right: espacio[20], bottom: espacio[20], minWidth: 124 },
  }),
)
