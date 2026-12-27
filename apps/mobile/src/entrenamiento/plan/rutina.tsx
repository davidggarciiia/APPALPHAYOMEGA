import {
  FlatList,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ScrollViewInstance,
  type ScrollViewProps,
  type ViewInstance,
} from "react-native"
import { Modal } from "../../componentes/modal"
import { SafeAreaView } from "react-native-safe-area-context"
import { useState, useCallback, useLayoutEffect, useMemo, useRef, type ReactNode } from "react"
import type { EjercicioPrescrito, Prescripcion, ResumenSesion } from "@alpha-omega/shared"

import { EjercicioDePauta, SeriesDePauta } from "./ejercicio-de-pauta"
import { crearEstilos, useTema } from "../../tema"
import { Aparicion } from "../../componentes/aparicion"
import { BotonPrincipal } from "../../componentes/botones"
import { Pulsable } from "../../componentes/pulsable"
import { Icono } from "../../componentes/iconos"
import { DiasDeRutina, detalleDeSesion, diaDeLaSemana } from "./dias-rutina"
export { diaDeLaSemana } from "./dias-rutina"
import { Buscador } from "../../componentes/buscador"
import { cierreAlDesplazar } from "../../componentes/cierre-teclado"
import { ordenarPauta, filtrarPauta, type FilaDePauta } from "./filas-de-pauta"
import { NOMBRES_DE_DIA, fechaCorta } from "./modelo"
import { Titulo } from "./piezas"

export type DiaDelPlan = { resumen: ResumenSesion; prescripcion: Prescripcion | null }

const PARTES = [
  { clave: "calentamiento", texto: "Calentar" },
  { clave: "fuerza", texto: "Fuerza" },
  { clave: "cardio", texto: "Cardio" },
  { clave: "calma", texto: "Calma" },
] as const

/** Pestaña «Rutina»: los días de la semana y lo que toca cada uno. */
export function RutinaDeLaSemana({
  dias,
  elegido,
  elegir,
  hoy,
  verTecnica,
  abrir,
  cerrar,
  contenidoTecnica,
  empezadas = {},
  vistaPrevia = false,
}: {
  dias: DiaDelPlan[]
  elegido: string | null
  elegir: (id: string) => void
  hoy: string
  verTecnica: (ejercicio: EjercicioPrescrito) => void
  abrir: (id: string) => void
  cerrar?: () => void
  contenidoTecnica?: ReactNode
  /** Sesiones sin enviar que ya tienen algo hecho: se ofrece continuar, no empezar. */
  empezadas?: Record<string, boolean>
  vistaPrevia?: boolean
}): React.JSX.Element {
  const s = useEstilos()
  const dia =
    dias.find((d) => d.resumen.agenda.id === elegido) ?? (vistaPrevia ? dias[0] : undefined)
  if (dias.length === 0) return <Text style={s.vacio}>No tienes sesiones esta semana.</Text>
  const detalle = dia ? (
    <DetalleSesion
      dia={dia}
      hoy={hoy}
      verTecnica={verTecnica}
      abrir={abrir}
      cerrar={cerrar}
      contenidoTecnica={contenidoTecnica}
      empezada={empezadas[dia.resumen.agenda.id] === true}
      vistaPrevia={vistaPrevia}
      key={dia.resumen.agenda.id}
    />
  ) : null
  return (
    <DiasDeRutina
      dias={dias}
      actual={dia}
      elegir={elegir}
      hoy={hoy}
      empezadas={empezadas}
      vistaPrevia={vistaPrevia}
      detalle={detalle}
    />
  )
}

function DetalleSesion({
  dia,
  hoy,
  verTecnica,
  abrir,
  cerrar,
  contenidoTecnica,
  empezada,
  vistaPrevia,
}: {
  dia: DiaDelPlan
  hoy: string
  verTecnica: (ejercicio: EjercicioPrescrito) => void
  abrir: (id: string) => void
  cerrar?: () => void
  contenidoTecnica?: ReactNode
  empezada: boolean
  vistaPrevia: boolean
}): React.JSX.Element {
  const s = useEstilos()
  const { tema } = useTema()
  const { resumen, prescripcion } = dia
  const accion = vistaPrevia
    ? "Probar registro"
    : resumen.enviadoEn !== null
      ? "Ver resumen"
      : empezada
        ? "Continuar"
        : "Empezar"
  const numero = diaDeLaSemana(resumen.agenda.fechaActual)
  const [busqueda, cambiarBusqueda] = useState<string | null>(null)
  const larga = !vistaPrevia && (prescripcion?.ejercicios.length ?? 0) > 10
  const buscando = larga && busqueda !== null
  const lupa = useRef<ViewInstance>(null)
  const devolverFoco = useRef(false)
  const cerrarBusqueda = () => {
    devolverFoco.current = Platform.OS === "web"
    cambiarBusqueda(null)
  }
  useLayoutEffect(() => {
    if (!buscando && devolverFoco.current) {
      devolverFoco.current = false
      lupa.current?.focus()
    }
  }, [buscando])
  const volver = buscando ? cerrarBusqueda : cerrar
  const cabecera = (
    <View style={s.cabecera}>
      <Text style={s.nombre} accessibilityRole="header">
        {resumen.nombre}
      </Text>
      {!!prescripcion && (
        <Text style={s.estadisticas}>
          {detalleDeSesion(dia)}
          {prescripcion.duracion ? " · " + prescripcion.duracion : ""}
        </Text>
      )}
    </View>
  )
  const detalle = (
    <PautaDelDia
      prescripcion={prescripcion}
      elegir={verTecnica}
      accion="Ver técnica"
      desglose
      lista={larga ? { cabecera, texto: busqueda ?? "" } : undefined}
    />
  )
  if (vistaPrevia)
    return (
      <View style={s.previa}>
        {detalle}
        <Pulsable
          onPress={() => abrir(resumen.agenda.id)}
          accessibilityLabel={`${accion} ${resumen.nombre}`}
          style={s.probar}
        >
          <Text style={s.carga}>{accion}</Text>
        </Pulsable>
      </View>
    )
  return (
    <Modal
      visible
      animationType="none"
      onRequestClose={volver}
      {...(Platform.OS === "web" ? { "aria-label": resumen.nombre } : {})}
    >
      <SafeAreaView style={s.pantallaDetalle}>
        <View style={s.limite}>
          <View style={s.barra}>
            <Pulsable
              accessibilityLabel={buscando ? "Cerrar búsqueda" : "Cerrar detalle"}
              onPress={volver}
              style={[s.cerrarDetalle, larga && s.conBusqueda]}
            >
              <Icono nombre="atras" color={tema.texto} tamano={23} />
            </Pulsable>
            {buscando ? (
              <Aparicion style={s.scroll}>
                <Buscador
                  etiqueta="Buscar ejercicio en esta sesión"
                  placeholder="Ejercicio, bloque o número"
                  texto={busqueda}
                  cambiar={cambiarBusqueda}
                  enfocarAlAbrir
                />
              </Aparicion>
            ) : (
              <>
                <Text style={s.nombreDia}>
                  {NOMBRES_DE_DIA[numero - 1]}
                  {resumen.agenda.fechaActual === hoy ? " · hoy" : ""}
                  {resumen.enviadoEn !== null ? " · hecha" : ""}
                </Text>
                <Text style={s.fecha}>{fechaCorta(resumen.agenda.fechaActual)}</Text>
                {larga && (
                  <Pulsable
                    ref={lupa}
                    accessibilityLabel="Buscar ejercicio en esta sesión"
                    onPress={() => cambiarBusqueda("")}
                    style={s.cerrarDetalle}
                  >
                    <Icono nombre="buscar" color={tema.texto} tamano={23} />
                  </Pulsable>
                )}
              </>
            )}
          </View>
          {larga ? (
            <Aparicion style={s.scroll}>{detalle}</Aparicion>
          ) : (
            <ScrollView style={s.scroll} contentContainerStyle={s.interior}>
              <Aparicion style={s.contenidoDetalle}>
                {cabecera}
                {detalle}
              </Aparicion>
            </ScrollView>
          )}
          <View style={s.accion}>
            <BotonPrincipal
              texto={accion}
              flecha
              sinMargen
              etiquetaAccesible={`${accion} ${resumen.nombre}`}
              onPress={() => abrir(resumen.agenda.id)}
            />
          </View>
        </View>
      </SafeAreaView>
      {contenidoTecnica}
    </Modal>
  )
}

/** El cliente, el entrenador y la prueba del plan leen las mismas pautas. */
export function PautaDelDia({
  prescripcion,
  elegir,
  accion,
  desglose = false,
  lista,
}: {
  lista?: { cabecera: ReactNode; texto: string }
  desglose?: boolean
  prescripcion: Prescripcion | null
  elegir: (ejercicio: EjercicioPrescrito) => void
  accion: string
}): React.JSX.Element {
  const s = useEstilos()
  const [consultando, seleccionar] = useState<string | null>()
  const mostrar = useCallback((ejercicio: EjercicioPrescrito) => seleccionar(ejercicio.id), [])
  const filas = useMemo(() => (prescripcion ? ordenarPauta(prescripcion) : []), [prescripcion])
  const ejercicioSeleccionado = consultando
    ? filas.find((f) => f.ejercicio.id === consultando)
    : null
  const partes = prescripcion?.partes
  const minutos = (clave: (typeof PARTES)[number]["clave"]): string | undefined => partes?.[clave]
  const texto = lista?.texto.trim() ?? ""
  const visibles = useMemo(() => filtrarPauta(filas, texto), [filas, texto])
  const dibujar = ({ item, index }: { item: FilaDePauta; index: number }) => {
    const primera = visibles[index - 1]?.grupo !== item.grupo
    return (
      <View key={item.ejercicio.id}>
        {primera && (
          <View style={[s.seccion, index > 0 && s.otraSeccion]}>
            <Titulo grande derecha={item.dato}>
              {item.titulo}
            </Titulo>
          </View>
        )}
        <EjercicioDePauta
          fila={item}
          primera={primera}
          elegir={elegir}
          accion={accion}
          desglosar={desglose ? mostrar : undefined}
        />
      </View>
    )
  }
  const encabezado = (
    <>
      {lista?.cabecera}
      {partes && PARTES.some((p) => minutos(p.clave)) && (
        <View style={s.partes}>
          {PARTES.filter((p) => minutos(p.clave)).map((p) => (
            <View
              key={p.clave}
              style={s.parte}
              accessible
              accessibilityLabel={`${p.texto}: ${minutos(p.clave)} minutos`}
            >
              <Text style={s.minutos}>
                {minutos(p.clave)}
                <Text style={s.min}> min</Text>
              </Text>
              <Text style={s.etiquetaParte}>{p.texto}</Text>
            </View>
          ))}
        </View>
      )}
      {prescripcion?.nota && <Text style={s.nota}>{prescripcion.nota}</Text>}
      {prescripcion === null && (
        <Text style={s.vacio}>Sin conexión: abre la sesión cuando vuelvas a tener red.</Text>
      )}
    </>
  )
  return (
    <>
      {lista ? (
        <ListaDePauta
          total={filas.length}
          texto={texto}
          filas={visibles}
          dibujar={dibujar}
          encabezado={encabezado}
        />
      ) : (
        <>
          {encabezado}
          {filas.length > 0 && <View>{filas.map((item, index) => dibujar({ item, index }))}</View>}
        </>
      )}
      {desglose && consultando !== undefined && (
        <SeriesDePauta fila={ejercicioSeleccionado ?? null} cerrar={() => seleccionar(null)} />
      )}
    </>
  )
}

const idDeFila = (fila: FilaDePauta) => fila.ejercicio.id

/** Solo la vista a pantalla completa es dueña del scroll. Las previsualizaciones
 * del entrenador ya viven en otro contenedor desplazable. */
function ListaDePauta({
  total,
  texto,
  filas,
  dibujar,
  encabezado,
}: {
  texto: string
  filas: FilaDePauta[]
  total: number
  dibujar: (arg: { item: FilaDePauta; index: number }) => React.JSX.Element
  encabezado: ReactNode
}): React.JSX.Element {
  const s = useEstilos()
  const lista = useRef<FlatList<FilaDePauta>>(null)
  const corta = useRef<ScrollViewInstance>(null)
  const posicion = useRef(0)
  const previa = useRef(texto)
  useLayoutEffect(() => {
    if (previa.current === texto) return
    previa.current = texto
    const y = texto ? 0 : posicion.current
    lista.current?.scrollToOffset({ offset: y, animated: false })
    corta.current?.scrollTo({ y, animated: false })
  }, [texto])
  const scroll = {
    scrollEventThrottle: 16,
    onScroll: (e) => {
      if (!texto) posicion.current = Math.max(0, e.nativeEvent.contentOffset.y)
    },
    keyboardDismissMode: cierreAlDesplazar,
    keyboardShouldPersistTaps: "handled",
    style: s.scroll,
    contentContainerStyle: s.interior,
  } satisfies ScrollViewProps
  const titulo = (
    <View style={[s.contenidoDetalle, s.inicioLista]}>
      {texto ? (
        <Text style={s.estadisticas} accessibilityLiveRegion="polite">
          {filas.length === 0
            ? "Sin coincidencias"
            : filas.length === 1
              ? "1 ejercicio"
              : `${filas.length} ejercicios`}
        </Text>
      ) : (
        encabezado
      )}
    </View>
  )
  const vacio = (
    <Text style={s.vacio}>Prueba con el nombre, el bloque o el número del ejercicio.</Text>
  )
  // La ventana de la lista virtual cuesta más que dibujar directamente una sesión breve.
  if (total <= 16)
    return (
      <ScrollView {...scroll} ref={corta}>
        {titulo}
        {filas.length ? filas.map((item, index) => dibujar({ item, index })) : vacio}
      </ScrollView>
    )
  return (
    <FlatList
      {...scroll}
      ref={lista}
      data={filas}
      keyExtractor={idDeFila}
      initialNumToRender={6}
      maxToRenderPerBatch={6}
      windowSize={3}
      ListHeaderComponent={titulo}
      ListEmptyComponent={vacio}
      renderItem={dibujar}
    />
  )
}

const useEstilos = crearEstilos(({ tema }) =>
  StyleSheet.create({
    pantallaDetalle: { flex: 1, backgroundColor: tema.fondo },
    limite: { flex: 1, width: "100%", maxWidth: 730, alignSelf: "center" },
    barra: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      paddingHorizontal: 12,
      paddingVertical: 5,
      borderBottomWidth: 1,
      borderBottomColor: tema.borde,
    },
    conBusqueda: { minHeight: 48 },
    cerrarDetalle: {
      width: 44,
      minHeight: 44,
      justifyContent: "center",
      alignItems: "center",
      borderRadius: 14,
    },
    nombreDia: {
      color: tema.texto,
      fontFamily: tema.fuenteBoton,
      fontSize: 15,
      lineHeight: 20,
      flex: 1,
      textTransform: "capitalize",
    },
    fecha: {
      color: tema.textoTenue,
      fontFamily: tema.fuenteSemi,
      fontSize: 14,
      lineHeight: 20,
      paddingRight: 8,
    },
    scroll: { flex: 1 },
    interior: { padding: 20, paddingBottom: 28 },
    contenidoDetalle: { gap: 22 },
    previa: { gap: 16, paddingVertical: 16 },
    accion: {
      paddingVertical: 12,
      paddingHorizontal: 20,
      borderTopWidth: 1,
      borderTopColor: tema.borde,
    },
    probar: {
      backgroundColor: tema.acentoSuave,
      minHeight: 48,
      borderRadius: 14,
      justifyContent: "center",
      alignItems: "center",
    },
    carga: { color: tema.acento, fontFamily: tema.fuenteBoton, fontSize: 14 },
    vacio: { color: tema.textoTenue, fontFamily: tema.fuenteTexto, fontSize: 15, lineHeight: 22 },
    cabecera: { gap: 6 },
    nombre: {
      fontFamily: tema.fuentePortada,
      color: tema.texto,
      fontSize: 32,
      lineHeight: 39,
      textTransform: "uppercase",
    },
    estadisticas: {
      color: tema.textoTenue,
      fontFamily: tema.fuenteSemi,
      fontSize: 14,
      lineHeight: 20,
    },
    partes: { flexDirection: "row", gap: 8 },
    parte: {
      flex: 1,
      paddingVertical: 10,
      alignItems: "center",
      gap: 2,
    },
    minutos: { color: tema.acento, fontFamily: tema.fuenteBoton, fontSize: 17 },
    min: { fontSize: 12 },
    etiquetaParte: { color: tema.textoTenue, fontFamily: tema.fuenteTexto, fontSize: 12 },
    nota: { color: tema.textoTenue, fontFamily: tema.fuenteTexto, fontSize: 13, lineHeight: 18 },
    seccion: { marginBottom: 12 },
    otraSeccion: { marginTop: 22 },
    inicioLista: { marginBottom: 22 },
  }),
)
