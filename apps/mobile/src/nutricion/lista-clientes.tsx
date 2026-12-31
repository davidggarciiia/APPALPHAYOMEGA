import { useMemo, useRef, useState, type ReactNode } from "react"
import {
  Platform,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native"
import type { ClienteAsignado } from "@alpha-omega/shared"
import Svg, { Circle, Path } from "react-native-svg"
import { EstadoVacio } from "../componentes/estado-vacio"
import { Icono } from "../componentes/iconos"
import { InsigniaDeEstado } from "../componentes/insignia-estado"
import { Pestanas } from "../componentes/piezas"
import { useMovimientoReducido } from "../componentes/movimiento"
import { Pulsable } from "../componentes/pulsable"
import { useSubirPestana } from "../componentes/subir-pestana"
import { alto, crearEstilos, radio, useTema } from "../tema"
import { cierreAlDesplazar } from "../componentes/cierre-teclado"
import { BuscarCliente, Iniciales } from "./accesos-cliente"
import {
  filtrarClientes,
  MINIMO_PARA_BUSCAR,
  nombreCompleto,
  sinDieta,
  textoDeDieta,
  type FiltroCuenta,
  type SeccionFicha,
} from "./asignados"

export { filtrarClientes, nombreCompleto } from "./asignados"

type Orden = "original" | "nombre" | "apellido"
const CAMBIO_ORDEN = {
  original: { texto: "Ordenar A–Z", destino: "nombre" },
  nombre: { texto: "Por apellido", destino: "apellido" },
  apellido: { texto: "Orden original", destino: "original" },
} as const

function ordenar(clientes: ClienteAsignado[], orden: Orden): ClienteAsignado[] {
  if (orden === "original") return clientes
  const comparador = new Intl.Collator("es", { sensitivity: "base" })
  return [...clientes].sort((a, b) => {
    if (orden === "apellido") {
      const primero = a.apellidos?.trim(),
        segundo = b.apellidos?.trim()
      if (primero && !segundo) return -1
      if (!primero && segundo) return 1
      if (primero && segundo) {
        const diferencia = comparador.compare(primero, segundo)
        if (diferencia) return diferencia
      }
    }
    return comparador.compare(nombreCompleto(a), nombreCompleto(b))
  })
}

type AbrirSeccion = (cliente: ClienteAsignado, seccion: Exclude<SeccionFicha, "pauta">) => void

/** La búsqueda y los filtros se conservan al regresar de una ficha de la misma cuenta. */
export function ListaClientes({
  clientes,
  abrir,
  abrirSeccion,
  estadoInicial = "todos",
  aviso,
  actualizar,
}: {
  clientes: ClienteAsignado[]
  abrir: (cliente: ClienteAsignado) => void
  abrirSeccion?: AbrirSeccion
  estadoInicial?: FiltroCuenta
  aviso?: ReactNode
  actualizar?: () => void
}): React.JSX.Element {
  const s = useEstilos()
  const { tema } = useTema()
  const { width, fontScale } = useWindowDimensions()
  const amplia = width / fontScale >= 525
  const lista = useRef<FlatList<ClienteAsignado>>(null)
  const reducido = useMovimientoReducido()
  useSubirPestana(() => lista.current?.scrollToOffset({ offset: 0, animated: !reducido }))
  const [busqueda, setBusqueda] = useState("")
  const [orden, setOrden] = useState<Orden>("original")
  const [filtro, setFiltro] = useState<FiltroCuenta>(estadoInicial)
  const [abierto, desplegar] = useState<string | null>(null)
  const pendientes = useMemo(
    () => clientes.filter((c) => c.estado === "pendiente").length,
    [clientes],
  )
  const porHacer = useMemo(() => clientes.filter(sinDieta).length, [clientes])
  const ordenados = useMemo(() => ordenar(clientes, orden), [clientes, orden])
  const visibles = useMemo(() => {
    const grupo =
      filtro === "todos"
        ? ordenados
        : ordenados.filter((c) => (filtro === "sinDieta" ? sinDieta(c) : c.estado === filtro))
    return filtrarClientes(grupo, busqueda)
  }, [ordenados, busqueda, filtro])
  const reiniciar = (): void => {
    desplegar(null)
    lista.current?.scrollToOffset({ offset: 0, animated: false })
  }
  const buscar = (valor: string): void => {
    reiniciar()
    setBusqueda(valor)
  }
  const opciones: { valor: FiltroCuenta; texto: string }[] = [
    { valor: "todos", texto: "Todos " + clientes.length },
    ...(porHacer > 0 || filtro === "sinDieta"
      ? [{ valor: "sinDieta" as const, texto: "Sin dieta " + porHacer }]
      : []),
    ...(pendientes > 0 || filtro === "activo" || filtro === "pendiente"
      ? [
          { valor: "activo" as const, texto: "Activos " + (clientes.length - pendientes) },
          { valor: "pendiente" as const, texto: "Pendientes " + pendientes },
        ]
      : []),
  ]
  if (aviso) return <View style={s.aviso}>{aviso}</View>
  if (!clientes.length)
    return (
      <View style={s.contenedor}>
        <EstadoVacio
          icono="clientes"
          titulo="Sin asignaciones"
          texto="El entrenador todavía no te ha asignado ningún cliente. Cuando lo haga aparecerán aquí."
        />
        {actualizar && (
          <Pulsable onPress={actualizar} style={s.actualizar}>
            <Text style={s.accion}>Actualizar lista</Text>
          </Pulsable>
        )}
      </View>
    )

  return (
    <View style={s.contenedor}>
      <View style={s.cabecera}>
        {(clientes.length >= MINIMO_PARA_BUSCAR || busqueda !== "") && (
          <BuscarCliente busqueda={busqueda} cambiar={buscar} />
        )}
        {opciones.length > 1 && (
          <Pestanas
            variante="pil"
            opciones={opciones}
            activa={filtro}
            cambiar={(nuevo) => {
              reiniciar()
              setFiltro(nuevo)
            }}
          />
        )}
        <View style={s.orden}>
          <Text style={s.cuenta} accessibilityLiveRegion="polite">
            {filtro !== "todos" || busqueda.trim()
              ? visibles.length + " de " + clientes.length
              : clientes.length === 1
                ? "1 cliente"
                : clientes.length + " clientes"}
          </Text>
          {clientes.length > 1 && orden !== "original" && (
            <Text style={s.cuenta} accessibilityLiveRegion="polite">
              {orden === "nombre" ? "Nombre ↑" : "Apellidos ↑"}
            </Text>
          )}
          {clientes.length > 1 && (
            <Pulsable
              style={s.ordenar}
              onPress={() => {
                reiniciar()
                setOrden(CAMBIO_ORDEN[orden].destino)
              }}
            >
              <Svg
                width={18}
                height={18}
                viewBox="0 0 24 24"
                fill="none"
                stroke={tema.texto}
                strokeWidth={2}
                aria-hidden
              >
                <Path d="M4 5 H20 M4 12 H15 M4 19 H10" strokeLinecap="round" />
              </Svg>
              <Text style={s.accion}>{CAMBIO_ORDEN[orden].texto}</Text>
            </Pulsable>
          )}
        </View>
      </View>
      <FlatList
        ref={lista}
        data={visibles}
        extraData={abierto}
        keyExtractor={(cliente) => cliente.id}
        contentContainerStyle={s.lista}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={cierreAlDesplazar}
        renderItem={({ item }) => {
          const nombre = nombreCompleto(item)
          const expandido = abierto === item.id
          const pendiente = item.estado === "pendiente"
          const dieta = textoDeDieta(item)
          return (
            <View style={s.linea}>
              <View style={s.fila}>
                <Pressable
                  style={({ pressed }) => [s.cliente, pressed && s.pulsada]}
                  accessibilityRole="button"
                  accessibilityLabel={
                    Platform.OS === "web"
                      ? undefined
                      : nombre +
                        ". " +
                        item.email +
                        (dieta ? ". " + dieta : "") +
                        (pendiente ? ". Cuenta pendiente" : "")
                  }
                  accessibilityHint="Abre su pauta de nutrición"
                  onPress={() => abrir(item)}
                >
                  <Iniciales cliente={item} />
                  <View style={s.datos}>
                    <Text style={s.nombre}>{nombre}</Text>
                    <Text style={s.correo} numberOfLines={2}>
                      {item.email}
                    </Text>
                    {dieta && <Text style={sinDieta(item) ? s.pendiente : s.correo}>{dieta}</Text>}
                    {!amplia && pendiente && <Text style={s.pendiente}>Cuenta pendiente</Text>}
                  </View>
                  {amplia && <InsigniaDeEstado estado={item.estado} />}
                </Pressable>
                {abrirSeccion && (
                  <Pulsable
                    style={[s.mas, expandido && s.abierto]}
                    accessibilityLabel={"Otras secciones de " + nombre}
                    accessibilityState={{ expanded: expandido }}
                    onPress={() => desplegar(expandido ? null : item.id)}
                  >
                    <Svg width={22} height={22} viewBox="0 0 24 24" fill={tema.texto} aria-hidden>
                      {[5, 12, 19].map((x) => (
                        <Circle key={x} cx={x} cy={12} r={2} />
                      ))}
                    </Svg>
                  </Pulsable>
                )}
              </View>
              {expandido && abrirSeccion && (
                <View style={s.acciones}>
                  <Pulsable
                    style={s.acceso}
                    accessibilityHint={"De " + nombre}
                    onPress={() => abrirSeccion(item, "seguimiento")}
                  >
                    <Icono nombre="progreso" color={tema.texto} tamano={18} />
                    <Text style={s.accion}>Seguimiento</Text>
                  </Pulsable>
                  <Pulsable
                    style={s.acceso}
                    accessibilityHint={"De " + nombre}
                    onPress={() => abrirSeccion(item, "historial")}
                  >
                    <Icono nombre="plan" color={tema.texto} tamano={18} />
                    <Text style={s.accion}>Historial</Text>
                  </Pulsable>
                </View>
              )}
            </View>
          )
        }}
        ListEmptyComponent={
          <View style={s.vacio}>
            <Text style={s.mensaje}>
              {busqueda.trim()
                ? "Ningún cliente coincide con lo que buscas."
                : filtro === "pendiente"
                  ? "No hay cuentas pendientes de activación."
                  : filtro === "sinDieta"
                    ? "Todos tienen una dieta publicada."
                    : "No hay cuentas activas."}
            </Text>
            <Pulsable
              style={s.actualizar}
              onPress={() => {
                buscar("")
                setFiltro("todos")
              }}
            >
              <Text style={s.accion}>Ver todos</Text>
            </Pulsable>
          </View>
        }
        ListFooterComponent={
          actualizar && visibles.length ? (
            <Pulsable style={s.actualizar} onPress={actualizar}>
              <Text style={s.accion}>Actualizar lista</Text>
            </Pulsable>
          ) : undefined
        }
      />
    </View>
  )
}

const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    contenedor: { flex: 1 },
    aviso: { padding: 20 },
    cabecera: { paddingHorizontal: 20, paddingTop: 10, gap: 10 },
    orden: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      flexWrap: "wrap",
      gap: 6,
      minHeight: alto.tactil,
    },
    cuenta: { ...tipo.secundario, fontFamily: tema.fuenteSemi, color: tema.textoTenue },
    ordenar: { flexDirection: "row", alignItems: "center", gap: 6 },
    accion: { ...tipo.secundario, fontFamily: tema.fuenteBoton, color: tema.texto },
    lista: { paddingHorizontal: 20, paddingBottom: 24 },
    linea: { borderTopWidth: StyleSheet.hairlineWidth, borderColor: tema.borde },
    fila: { flexDirection: "row", alignItems: "center", gap: 6 },
    cliente: {
      flex: 1,
      minHeight: 76,
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      paddingVertical: 12,
    },
    pulsada: { backgroundColor: tema.superficie },
    datos: { flex: 1, gap: 2 },
    nombre: { ...tipo.cuerpo, fontFamily: tema.fuenteBoton, color: tema.texto },
    correo: { ...tipo.secundario, color: tema.textoTenue },
    pendiente: { ...tipo.secundario, fontFamily: tema.fuenteSemi, color: tema.acento },
    mas: {
      width: alto.tactil,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: radio.pastilla,
    },
    abierto: { backgroundColor: tema.acentoSuave },
    acciones: { flexDirection: "row", gap: 8, flexWrap: "wrap", paddingBottom: 14 },
    acceso: {
      flexGrow: 1,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      borderRadius: radio.pastilla,
      paddingHorizontal: 12,
      gap: 6,
      backgroundColor: tema.superficieAlta,
    },
    actualizar: {
      marginVertical: 16,
      alignSelf: "center",
      justifyContent: "center",
      paddingHorizontal: 18,
      borderWidth: 1,
      borderColor: tema.bordeFuerte,
      borderRadius: radio.pastilla,
    },
    vacio: { paddingTop: 40 },
    mensaje: { ...tipo.cuerpo, textAlign: "center", color: tema.textoTenue },
  }),
)
