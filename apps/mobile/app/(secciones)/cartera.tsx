import { useAbrirDetalle } from "../../src/componentes/abrir-detalle"
import { cierreAlDesplazar } from "../../src/componentes/cierre-teclado"
import { useFocusEffect } from "expo-router"
import { memo, useCallback, useMemo, useRef, useState } from "react"
import {
  FlatList,
  Platform,
  RefreshControl,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native"
import { SafeAreaView } from "react-native-safe-area-context"
import type { EstadoUsuario, ResumenUsuario } from "@alpha-omega/shared"
import Svg, { Circle } from "react-native-svg"

import { AccionesCliente } from "../../src/cartera/acciones-cliente"
import { Importaciones } from "../../src/cartera/importaciones"
import { useCartera, type Cartera as EstadoCartera } from "../../src/cartera/use-cartera"
import { Aviso } from "../../src/componentes/aviso"
import { BotonEnlace, BotonPrincipal, BotonSecundario } from "../../src/componentes/botones"
import { Buscador } from "../../src/componentes/buscador"
import { Cascada, TandaInicial } from "../../src/componentes/entradas"
import { Esqueleto, GrupoEsqueletos } from "../../src/componentes/esqueleto"
import { Icono } from "../../src/componentes/iconos"
import { ETIQUETA_DE_ESTADO } from "../../src/componentes/insignia-estado"
import { Pulsable } from "../../src/componentes/pulsable"
import { useMovimientoReducido } from "../../src/componentes/movimiento"
import { useSubirPestana } from "../../src/componentes/subir-pestana"
import { useSubrayado } from "../../src/componentes/subrayado"
import type { PeticionAutenticada } from "../../src/lib/peticion-autenticada"
import { useSesion } from "../../src/sesion"
import { espacio, radio, crearEstilos, useTema } from "../../src/tema"

const FILTROS: ReadonlyArray<{ etiqueta: string; estado: EstadoUsuario | null }> = [
  { etiqueta: "Todos", estado: null },
  { etiqueta: "Pendientes", estado: "pendiente" },
  { etiqueta: "Activos", estado: "activo" },
  { etiqueta: "De baja", estado: "desactivado" },
]
const VACIA: ResumenUsuario[] = []

export default function Cartera(): React.JSX.Element {
  const { estado, pedir } = useSesion()
  const estilos = useEstilos()
  if (estado.fase !== "dentro" || estado.usuario.rol !== "entrenador")
    return (
      <View style={estilos.error}>
        <Text style={estilos.nombre} accessibilityRole="alert">
          Esta pantalla requiere una cuenta de entrenador.
        </Text>
      </View>
    )
  // No se heredan nombres, consultas ni acciones al entrar con otra cuenta.
  return <ListaClientes key={estado.usuario.id} pedir={pedir} />
}

function ListaClientes({ pedir }: { pedir: PeticionAutenticada }): React.JSX.Element {
  const estilos = useEstilos()
  const abrirDetalle = useAbrirDetalle()
  const { width, fontScale } = useWindowDimensions()
  const enLinea = width / fontScale >= 310
  const {
    texto,
    cambiar,
    confirmar,
    filtro,
    filtrar,
    restablecer,
    datos,
    fallo,
    actualizando,
    refrescando,
    recargar,
    cargarMas,
    cargandoMas,
    falloMas,
  } = useCartera(pedir)
  const [drive, mostrarDrive] = useState(false)
  if (drive)
    return (
      <Importaciones
        pedir={pedir}
        cerrar={() => {
          mostrarDrive(false)
          recargar()
        }}
      />
    )
  return (
    <SafeAreaView edges={["left", "right"]} style={estilos.pantalla}>
      <View style={[estilos.margenBuscador, enLinea && estilos.enLinea]}>
        <Buscador
          texto={texto}
          cambiar={cambiar}
          confirmar={confirmar}
          placeholder="Nombre o correo"
          etiqueta={Platform.OS === "web" ? "Buscar cliente por nombre o correo" : "Buscar cliente"}
          enFila={enLinea}
          maximo={80}
          actualizando={actualizando}
        />
        <View testID="nuevo-cliente">
          <BotonPrincipal
            texto="+ Nuevo"
            compacto
            sinMargen
            etiquetaAccesible={
              Platform.OS === "web" ? "+ Nuevo cliente" : "Dar de alta a un cliente nuevo"
            }
            onPress={() => abrirDetalle("/cliente/nuevo")}
          />
        </View>
      </View>
      <Filtros actual={filtro} elegir={filtrar} />
      <BotonEnlace texto="Importaciones de Drive" onPress={() => mostrarDrive(true)} />
      {fallo && (
        <View style={estilos.error}>
          <Aviso
            mensaje={fallo.texto}
            tipo={datos ? "conexion" : "error"}
            alReintentar={fallo.reintentable ? () => recargar() : undefined}
          />
        </View>
      )}
      {!datos && !fallo && <CargaCartera />}
      <Resultados
        datos={datos}
        pendiente={!!datos && (datos.filtro !== filtro || datos.consulta !== texto.trim())}
        fallo={fallo}
        actualizando={actualizando}
        refrescando={refrescando}
        recargar={recargar}
        cargarMas={cargarMas}
        cargandoMas={cargandoMas}
        falloMas={falloMas}
        restablecer={restablecer}
        filtrar={filtrar}
      />
    </SafeAreaView>
  )
}

type ResultadosProps = Omit<EstadoCartera, "texto" | "cambiar" | "confirmar" | "filtro"> & {
  pendiente: boolean
}

const Resultados = memo(function Resultados({
  datos,
  pendiente,
  fallo,
  actualizando,
  refrescando,
  recargar,
  cargarMas,
  cargandoMas,
  falloMas,
  restablecer,
  filtrar,
}: ResultadosProps): React.JSX.Element {
  const { tema } = useTema()
  const estilos = useEstilos()
  const abrirDetalle = useAbrirDetalle()
  const lista = useRef<FlatList<ResumenUsuario>>(null)
  const reducido = useMovimientoReducido()
  useSubirPestana(() => lista.current?.scrollToOffset({ offset: 0, animated: !reducido }))
  const clientes = datos?.clientes ?? VACIA
  const total = datos?.total ?? 0
  const [porApellidos, setPorApellidos] = useState(false)
  const [elegido, setElegido] = useState<string | null>(null)
  useFocusEffect(
    useCallback(() => {
      setElegido(null)
    }, [datos, pendiente]),
  )
  const hayFiltroPuesto = !!datos && (!!datos.consulta || datos.filtro !== null)
  const recortada = clientes.length < total
  const bloquear = pendiente || !!fallo
  const abrir = useCallback(
    (id: string) => {
      abrirDetalle({ pathname: "/entrenador/cliente/[id]", params: { id } })
    },
    [abrirDetalle],
  )
  const fila = useCallback(
    ({ item, index }: { item: ResumenUsuario; index: number }) => (
      <Cascada orden={index}>
        <Fila cliente={item} acciones={setElegido} onAbrir={abrir} />
      </Cascada>
    ),
    [abrir],
  )
  const ordenadas = useMemo(() => {
    if (!porApellidos || recortada) return clientes
    return [...clientes].sort(
      (a, b) =>
        (a.apellidos || a.nombre).localeCompare(b.apellidos || b.nombre, "es") ||
        a.nombre.localeCompare(b.nombre, "es") ||
        a.id.localeCompare(b.id),
    )
  }, [clientes, porApellidos, recortada])
  const seleccionado = elegido && !bloquear ? clientes.find((c) => c.id === elegido) : undefined

  return (
    <>
      {datos && (
        <View style={estilos.flexible}>
          <View style={estilos.resumen}>
            <Text style={estilos.cuenta} accessibilityLiveRegion="polite">
              {pendiente ? "Buscando…" : total + (total === 1 ? " cliente" : " clientes")}
            </Text>
            {!recortada && clientes.length > 1 && (
              <View style={estilos.orden} accessibilityLabel="Orden de los clientes">
                {(["Nombre", "Apellidos"] as const).map((criterio) => {
                  const activo = porApellidos === (criterio === "Apellidos")
                  return (
                    <Pulsable
                      key={criterio}
                      disabled={bloquear}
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
          {/* Mantener el alto de la lista evita parpadeos. También se bloquean el teclado y el lector. */}
          <View
            style={[estilos.flexible, bloquear && estilos.enEspera]}
            pointerEvents={bloquear ? "none" : "auto"}
            aria-hidden={bloquear}
            importantForAccessibility={bloquear ? "no-hide-descendants" : "auto"}
            {...(Platform.OS === "web" && bloquear ? { inert: true } : {})}
          >
            <TandaInicial>
              <FlatList
                ref={lista}
                data={ordenadas}
                keyExtractor={(cliente) => cliente.id}
                contentContainerStyle={estilos.lista}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode={cierreAlDesplazar}
                refreshControl={
                  <RefreshControl
                    refreshing={refrescando}
                    onRefresh={() => recargar(true)}
                    tintColor={tema.acento}
                    colors={[tema.acento]}
                  />
                }
                renderItem={fila}
                ListEmptyComponent={
                  bloquear ? undefined : (
                    <View style={estilos.vacio}>
                      <Icono nombre="clientes" color={tema.textoTenue} tamano={48} />
                      <Text style={estilos.textoVacio} accessibilityRole="header">
                        {datos.consulta
                          ? "Nadie coincide"
                          : datos.filtro === "activo"
                            ? "Sin clientes activos"
                            : datos.filtro === "pendiente"
                              ? "Sin activaciones pendientes"
                              : datos.filtro === "desactivado"
                                ? "Sin clientes de baja"
                                : "Aún no tienes clientes"}
                      </Text>
                      {hayFiltroPuesto ? (
                        <>
                          {datos.consulta && datos.filtro && (
                            <BotonSecundario
                              texto="Buscar en todos"
                              onPress={() => filtrar(null)}
                              compacto
                              sinMargen
                            />
                          )}
                          <BotonEnlace texto="Quitar filtros" onPress={restablecer} />
                        </>
                      ) : (
                        <BotonSecundario
                          texto="Dar de alta"
                          sinMargen
                          onPress={() => abrirDetalle("/cliente/nuevo")}
                        />
                      )}
                    </View>
                  )
                }
                ListFooterComponent={
                  recortada && !bloquear ? (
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
            </TandaInicial>
          </View>
        </View>
      )}
      {datos && !bloquear && (
        <AccionesCliente
          cliente={seleccionado}
          cerrar={() => setElegido(null)}
          abrir={(destino) => {
            setElegido(null)
            abrirDetalle(destino)
          }}
        />
      )}
    </>
  )
})

const Filtros = memo(function Filtros({
  actual,
  elegir,
}: {
  actual: EstadoUsuario | null
  elegir: (estado: EstadoUsuario | null) => void
}): React.JSX.Element {
  const s = useEstilos()
  const { width, fontScale } = useWindowDimensions()
  const doble = width / fontScale < 310
  const { medir, linea, estatico } = useSubrayado(actual ?? "todos")
  return (
    <View style={s.filtros} testID="filtros-cartera">
      {FILTROS.map(({ estado, etiqueta }) => {
        const activo = estado === actual
        return (
          <Pulsable
            key={etiqueta}
            onLayout={(e) => medir(estado ?? "todos", e)}
            style={[s.filtro, doble && s.filtroAncho, activo && estatico && s.filtroPuesto]}
            accessibilityLabel={etiqueta}
            accessibilityHint={estado === "pendiente" ? "Pendientes de activar" : undefined}
            accessibilityState={{ selected: activo }}
            onPress={() => elegir(estado)}
          >
            <Text style={[s.textoFiltro, activo && s.textoFiltroPuesto]}>{etiqueta}</Text>
          </Pulsable>
        )
      })}
      {linea}
    </View>
  )
})
const Fila = memo(function Fila({
  cliente,
  acciones,
  onAbrir,
}: {
  acciones: (id: string) => void
  cliente: ResumenUsuario
  onAbrir: (id: string) => void
}): React.JSX.Element {
  const estilos = useEstilos()
  const nombreCompleto = [cliente.nombre, cliente.apellidos].filter(Boolean).join(" ")
  const deBaja = cliente.estado === "desactivado"
  const { tema } = useTema()
  const { width, fontScale } = useWindowDimensions()
  const estrecha = width < 315 || fontScale > 1.15
  const etiqueta = ETIQUETA_DE_ESTADO[cliente.estado]
  const estado = (
    <View style={estilos.estado}>
      <View
        aria-hidden
        style={[
          estilos.punto,
          {
            backgroundColor: deBaja
              ? tema.textoTenue
              : cliente.estado === "pendiente"
                ? tema.aviso
                : tema.exito,
          },
        ]}
      />
      <Text style={estilos.nombreEstado}>
        {etiqueta.charAt(0) + etiqueta.slice(1).toLowerCase()}
      </Text>
    </View>
  )
  return (
    <View style={estilos.linea}>
      <Pulsable
        style={[estilos.fila, deBaja && estilos.filaApagada]}
        onPress={() => onAbrir(cliente.id)}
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
          <View style={estilos.lineaNombre}>
            <Text style={[estilos.nombre, estilos.tituloFila]} numberOfLines={2}>
              {nombreCompleto}
            </Text>
            {!estrecha && estado}
          </View>
          <Text style={estilos.correo} numberOfLines={1}>
            {cliente.email}
          </Text>
          {estrecha && estado}
        </View>
      </Pulsable>
      <Pulsable
        style={estilos.acciones}
        accessibilityLabel={`Acciones de ${nombreCompleto}`}
        accessibilityHint="Abre los accesos rápidos del cliente"
        onPress={() => acciones(cliente.id)}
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
})

function CargaCartera(): React.JSX.Element {
  const estilos = useEstilos()
  return (
    <View accessibilityLabel="Cargando tu cartera" accessibilityState={{ busy: true }}>
      <GrupoEsqueletos>
        <View style={estilos.resumen}>
          <Esqueleto ancho={72} alto={14} />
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
      minHeight: 44,
    },
    cuenta: { ...tipo.secundario, ...tipo.cifras, color: tema.textoTenue },
    orden: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: espacio[8] },
    criterio: { justifyContent: "center", paddingHorizontal: espacio[4] },
    criterioTexto: { ...tipo.secundario, fontFamily: tema.fuenteSemi },
    criterioActivo: { color: tema.acento, textDecorationLine: "underline" },
    acciones: { alignItems: "center", justifyContent: "center", borderRadius: radio.pastilla },
    lineaNombre: { flexDirection: "row", alignItems: "center", gap: 6 },
    tituloFila: { flex: 1, minWidth: 0 },
    estado: { flexDirection: "row", gap: 5, alignItems: "center", alignSelf: "center" },
    punto: { width: 6, height: 6, borderRadius: 3 },
    nombreEstado: {
      color: tema.textoTenue,
      fontSize: 12,
      lineHeight: 18,
      fontFamily: tema.fuenteSemi,
    },
    flexible: { flex: 1, minHeight: 0 },
    enEspera: { opacity: 0.56 },
    margenBuscador: { paddingHorizontal: espacio[20], paddingTop: espacio[8], gap: 10 },
    enLinea: { flexDirection: "row", alignItems: "center" },
    filtros: {
      marginHorizontal: espacio[20],
      marginTop: 4,
      flexDirection: "row",
      flexWrap: "wrap",
      borderBottomColor: tema.borde,
      borderBottomWidth: StyleSheet.hairlineWidth,
    },
    filtro: {
      flexGrow: 1,
      alignItems: "center",
      justifyContent: "center",
      minHeight: 46,
      paddingTop: 2,
      paddingHorizontal: 3,
      borderBottomWidth: 2,
      borderBottomColor: "transparent",
    },
    filtroAncho: { flexBasis: "50%" },
    filtroPuesto: { borderBottomColor: tema.acento },
    textoFiltro: {
      fontFamily: tema.fuenteSemi,
      fontSize: 13,
      lineHeight: 20,
      color: tema.textoTenue,
      textAlign: "center",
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
    error: { paddingHorizontal: espacio[20], marginTop: espacio[12] },
    vacio: { alignItems: "center", gap: espacio[20], paddingVertical: 64 },
    textoVacio: { ...tipo.titulo, color: tema.texto, textAlign: "center" },
    piePagina: { gap: espacio[8], marginTop: espacio[12] },
    pie: {
      ...tipo.secundario,
      color: tema.textoTenue,
      textAlign: "center",
    },
  }),
)
