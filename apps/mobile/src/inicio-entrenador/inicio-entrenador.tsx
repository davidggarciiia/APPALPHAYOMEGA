import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useFocusEffect, type Href } from "expo-router"
import { StyleSheet, Text, View } from "react-native"
import Svg, { Circle, Path } from "react-native-svg"

import { Aparicion } from "../componentes/aparicion"
import { Aviso } from "../componentes/aviso"
import { BotonEnlace, BotonPrincipal } from "../componentes/botones"
import { Esqueleto, GrupoEsqueletos } from "../componentes/esqueleto"
import { Icono } from "../componentes/iconos"
import { Pulsable } from "../componentes/pulsable"
import { useRefrescoDePantalla } from "../componentes/refresco-pantalla"
import { hoyAgenda, lunesDeSemana, sumarDias } from "../entrenamiento/fechas"
import { fechaCorta } from "../entrenamiento/plan/modelo"
import { LeadsNuevos } from "../leads/leads-nuevos"
import { EntrenosPorConfirmar } from "../solicitudes/por-confirmar"
import { faltaDe, type Falta } from "../lib/errores"
import type { PeticionAutenticada } from "../lib/peticion-autenticada"
import { alto, espacio, radio, crearEstilos, useTema } from "../tema"
import { ACTIVACIONES_POR_PAGINA, cargarTrabajo, type TrabajoEntrenador } from "./cargar-trabajo"
import { Actualizar } from "../componentes/actualizar"
import { Buscador } from "../componentes/buscador"
import { CabeceraEntrenador } from "./cabecera-entrenador"
import { TarjetaCliente } from "./tarjeta-cliente"
import { Activaciones } from "./activaciones"
import { IndicadoresSemana } from "./indicadores-semana"
import { actividadSemanal, buscarClientes, type GrupoActividad } from "./actividad-semanal"
import { useTodoALaVez } from "./use-todo-a-la-vez"
import { useResumenSemanal } from "./use-resumen-semanal"

/** Con una cartera pequeña caben las marcas completas y no hace falta buscador. */
const CLIENTES_PARA_BUSCAR = 6
/**
 * Tarjetas que se pintan de una vez. Las de marcas ocupan varias filas. La pantalla
 * vive dentro del desplazamiento de la pantalla de Inicio, donde una lista
 * virtualizada no podría descartar nada: se pinta por tramos y se avisa de cuántos
 * quedan, igual que la cartera.
 */
const TARJETAS_POR_TRAMO = 12

const MOTIVOS = [
  { clave: "molestias", etiqueta: "Molestias" },
  { clave: "descensos", etiqueta: "Descensos" },
  { clave: "plan", etiqueta: "Sin plan" },
  { clave: "acaban", etiqueta: "Acaban plan" },
  { clave: "envios", etiqueta: "Sin envíos" },
] as const

const VACIOS: Record<GrupoActividad, string> = {
  todos: "Aún no tienes clientes activos",
  avisos: "Ahora mismo nadie requiere atención",
  plan: "Todos tienen plan esta semana",
  acaban: "Ningún plan acaba esta semana",
  envios: "No hay sesiones pendientes de primer envío",
  pendientes: "No quedan sesiones pendientes en esta semana",
  molestias: "No hay molestias abiertas",
  descensos: "No hay descensos de fuerza en esta semana",
}

function intervaloSemana(inicio: string, hoy: string): string {
  const fin = sumarDias(inicio, 6)
  const rotulo = (fecha: string) =>
    fecha.slice(0, 4) === hoy.slice(0, 4)
      ? fechaCorta(fecha)
      : `${fechaCorta(fecha)} ${fecha.slice(0, 4)}`
  return `${rotulo(inicio)} — ${rotulo(fin)}`
}

export function InicioEntrenador({
  nombre,
  pedir,
  abrir,
}: {
  nombre: string
  pedir: PeticionAutenticada
  abrir: (ruta: Href) => void
}): React.JSX.Element {
  const { tema } = useTema()
  const s = useEstilos()
  const hoy = hoyAgenda()
  const actual = lunesDeSemana(hoy)
  const [semanaElegida, setSemana] = useState<string | null>(null)
  // Una sesión abierta de domingo a lunes sigue la semana actual, salvo elección expresa.
  const semana = semanaElegida ?? actual
  const resumen = useResumenSemanal(pedir, semana)
  const [lectura, setLectura] = useState<{
    pedir: PeticionAutenticada
    desde: number
    datos: TrabajoEntrenador
  } | null>(null)
  const [cargandoAltas, setCargandoAltas] = useState(true)
  const [altasSabidas, setAltasSabidas] = useState<{ pedir: PeticionAutenticada } | null>(null)
  const [error, setError] = useState<Falta | null>(null)
  const [desdePendientes, setDesdePendientes] = useState(0)
  const [activacionesAbiertas, setActivacionesAbiertas] = useState<boolean | null>(null)
  const [intento, setIntento] = useState(0)
  const [busqueda, setBusqueda] = useState("")
  const [grupo, setGrupo] = useState<GrupoActividad>("todos")
  const [verFiltros, alternarFiltros] = useState(false)
  const [compactar, setCompactar] = useState<boolean | null>(null)
  const [desplegada, desplegar] = useState<string | null>(null)
  const [tramos, setTramos] = useState(1)
  // Durante una actualización solo se conserva la misma página de la misma cuenta.
  const trabajo =
    lectura?.pedir === pedir && lectura.desde === desdePendientes ? lectura.datos : null
  useFocusEffect(
    useCallback(() => {
      const consulta = new AbortController()
      setCargandoAltas(true)
      setError(null)
      void cargarTrabajo(pedir, desdePendientes, consulta.signal)
        .then((datos) => {
          if (consulta.signal.aborted) return
          if (desdePendientes > 0 && datos.pendientes.total <= desdePendientes) {
            // Si el último pendiente acaba de activarse, volver al último tramo real.
            const ultima = Math.floor(
              Math.max(datos.pendientes.total - 1, 0) / ACTIVACIONES_POR_PAGINA,
            )
            setDesdePendientes(ultima * ACTIVACIONES_POR_PAGINA)
          } else setLectura({ pedir, desde: desdePendientes, datos })
        })
        .catch((causa: unknown) => {
          if (consulta.signal.aborted) return
          const falta = faltaDe(causa, "No se pudieron cargar las tareas.")
          if (!falta.reintentable) setLectura(null)
          setError(falta)
        })
        .finally(() => {
          if (consulta.signal.aborted) return
          setCargandoAltas(false)
          setAltasSabidas((previa) => (previa?.pedir === pedir ? previa : { pedir }))
        })
      return () => consulta.abort()
    }, [pedir, desdePendientes, intento]),
  )
  const resumenSabido = Boolean(resumen.datos ?? resumen.error)
  const { aLaEspera, listo, avisoSabido } = useTodoALaVez(
    pedir,
    resumenSabido,
    altasSabidas?.pedir === pedir,
  )
  const ocupado = resumen.actualizando || cargandoAltas
  const alTerminar = useRef<(() => void) | null>(null)
  useEffect(() => {
    if (ocupado) return
    alTerminar.current?.()
    alTerminar.current = null
  }, [ocupado])
  const actualizar = (): void => {
    resumen.refrescar()
    setIntento((n) => n + 1)
  }
  useRefrescoDePantalla(
    () =>
      new Promise<void>((resolver) => {
        alTerminar.current = resolver
        actualizar()
      }),
  )
  const actividad = useMemo(
    () => actividadSemanal(resumen.datos?.clientes ?? [], semana, hoy),
    [resumen.datos, semana, hoy],
  )
  const grupos = actividad.grupos
  const clientes = grupos.todos
  const varios = clientes.length >= CLIENTES_PARA_BUSCAR
  const compacta = compactar ?? clientes.length >= 4
  const coincidentes = useMemo(
    () => buscarClientes(grupos[grupo], busqueda),
    [grupos, grupo, busqueda],
  )
  const fueraDeFiltro =
    !coincidentes.length && grupo !== "todos" && busqueda.trim() !== ""
      ? buscarClientes(grupos.todos, busqueda).length
      : 0
  const alternarCliente = useCallback((id: string) => {
    desplegar((previa) => (previa === id ? null : id))
  }, [])
  const visibles = coincidentes.slice(0, tramos * TARJETAS_POR_TRAMO)
  const hayBuscador = varios || busqueda !== ""
  // Todos necesitan lo mismo: no hay marcas para compactar ni grupos distintos que filtrar.
  const preparando =
    !hayBuscador &&
    grupo === "todos" &&
    grupos.plan.length === clientes.length &&
    !grupos.molestias.length
  const motivos = MOTIVOS.filter(({ clave }) => grupos[clave].length || grupo === clave)
  const motivoActivo = motivos.find((m) => m.clave === grupo)
  const mostrarTrabajo = resumen.error?.reintentable !== false
  const elegirGrupo = (nuevo: GrupoActividad): void => {
    setGrupo(nuevo)
    setTramos(1)
  }
  const cambiarSemana = (nueva: string): void => {
    // Solo existen en la semana en curso.
    if (grupo === "plan" || grupo === "acaban") setGrupo("todos")
    desplegar(null)
    setSemana(nueva === actual ? null : nueva)
    setTramos(1)
  }
  const limpiarBusqueda = (): void => {
    setBusqueda("")
    setTramos(1)
  }
  const alternarMarcas = clientes.length > 1 && (
    <BotonEnlace
      texto={compacta ? "Mostrar marcas" : "Vista compacta"}
      onPress={() => {
        desplegar(null)
        setCompactar(!compacta)
        alternarFiltros(false)
      }}
    />
  )
  const avisos = { pedir, abrir, intento, oculto: aLaEspera, alSaber: avisoSabido }
  return (
    <View style={s.contenido}>
      <CabeceraEntrenador
        nombre={nombre}
        hoy={hoy}
        agenda={() => abrir("/reservas")}
        fotos={() => abrir("/entrenador/fotos")}
        leads={() => abrir("/leads")}
      />
      <EntrenosPorConfirmar {...avisos} />
      <LeadsNuevos {...avisos} />
      {!aLaEspera && (
        <View style={s.semana}>
          <Text style={s.intervalo} accessibilityLiveRegion="polite">
            {intervaloSemana(semana, hoy)}
          </Text>
          <Pulsable
            style={s.flecha}
            accessibilityLabel="Semana anterior"
            onPress={() => cambiarSemana(sumarDias(semana, -7))}
          >
            <Icono nombre="atras" color={tema.texto} tamano={20} />
          </Pulsable>
          <Pulsable
            style={s.flecha}
            accessibilityLabel="Semana siguiente"
            disabled={semana >= actual}
            onPress={() => cambiarSemana(sumarDias(semana, 7))}
          >
            <Icono
              nombre="adelante"
              color={semana >= actual ? tema.textoTenue : tema.texto}
              tamano={20}
            />
          </Pulsable>
          <View style={s.divisor} />
          <Actualizar
            etiqueta="Actualizar el resumen semanal"
            ocupado={ocupado}
            actualizar={actualizar}
          />
        </View>
      )}
      {semana !== actual && (
        <BotonEnlace texto="Volver a esta semana" onPress={() => cambiarSemana(actual)} />
      )}
      {resumen.error && (
        <Aviso
          tipo="error"
          mensaje={resumen.error.texto}
          alReintentar={resumen.error.reintentable ? resumen.reintentar : undefined}
        />
      )}
      {mostrarTrabajo && (
        <>
          {error && (
            <Aviso
              tipo="error"
              mensaje={
                trabajo && error.reintentable
                  ? error.texto + " Se muestran las altas anteriores."
                  : error.texto
              }
              alReintentar={error.reintentable ? () => setIntento((n) => n + 1) : undefined}
            />
          )}
          {!trabajo && !error && resumen.datos && listo && (
            <GrupoEsqueletos>
              <Esqueleto alto={alto.tactil} />
            </GrupoEsqueletos>
          )}
          {trabajo && listo && (
            <Activaciones
              pendientes={trabajo.pendientes}
              desde={desdePendientes}
              cambiar={setDesdePendientes}
              abierta={activacionesAbiertas ?? (clientes.length < 2 || desdePendientes > 0)}
              desplegar={setActivacionesAbiertas}
              abrir={abrir}
            />
          )}
        </>
      )}
      {/* Otra clave para otro elemento: la lista aparece en su sitio en vez de mover la espera. */}
      <View key={listo ? "lista" : "espera"}>
        {!listo || !resumenSabido ? (
          <View accessibilityLabel="Cargando resumen semanal" accessibilityState={{ busy: true }}>
            <GrupoEsqueletos>
              <View style={s.grupo}>
                {[0, 1, 2].map((n) => (
                  <Esqueleto key={n} alto={176} radio={radio.tarjeta} />
                ))}
              </View>
            </GrupoEsqueletos>
          </View>
        ) : (
          resumen.datos && (
            <View style={s.grupo}>
              {clientes.length === 0 ? (
                <View style={s.vacio}>
                  <Text style={s.titulo}>Aún no tienes clientes activos</Text>
                  {trabajo?.pendientes.total === 0 && (
                    <>
                      <Text style={s.tenue}>
                        Empieza con su nombre y correo. Desde la ficha podrás preparar su primera
                        valoración y su plan.
                      </Text>
                      <BotonPrincipal
                        texto="Dar de alta a mi primer cliente"
                        sinMargen
                        onPress={() => abrir("/cliente/nuevo")}
                      />
                    </>
                  )}
                </View>
              ) : (
                <>
                  {!preparando && (
                    <IndicadoresSemana
                      actividad={actividad}
                      grupo={grupo}
                      elegir={elegirGrupo}
                      varios={varios}
                    />
                  )}
                  <View style={[s.filaTitulo, preparando && s.sinBorde]}>
                    {hayBuscador ? (
                      <Buscador
                        placeholder="Buscar cliente"
                        enFila
                        etiqueta="Buscar cliente por nombre"
                        texto={busqueda}
                        cambiar={(texto) => {
                          setBusqueda(texto)
                          setTramos(1)
                        }}
                      />
                    ) : (
                      <Text style={s.actividad} accessibilityRole="header">
                        {preparando ? "Planes pendientes" : "Seguimiento"}
                      </Text>
                    )}
                    {preparando ? (
                      <BotonEnlace
                        texto="+ Cliente"
                        etiquetaAccesible="Dar de alta a un cliente"
                        onPress={() => abrir("/cliente/nuevo")}
                      />
                    ) : hayBuscador ? (
                      <Pulsable
                        accessibilityLabel="Filtros de clientes"
                        accessibilityState={{ expanded: verFiltros }}
                        style={[s.abrirFiltros, (verFiltros || !!motivoActivo) && s.filtroPuesto]}
                        onPress={() => alternarFiltros(!verFiltros)}
                      >
                        <View aria-hidden>
                          <Svg width={19} height={19} viewBox="0 0 24 24">
                            <Path
                              d="M3 7h8m6 0h4M3 17h3m6 0h9"
                              fill="none"
                              stroke={tema.textoSecundario}
                              strokeWidth={2}
                              strokeLinecap="round"
                            />
                            <Circle
                              cx="14"
                              cy="7"
                              r="3"
                              fill="none"
                              stroke={tema.textoSecundario}
                              strokeWidth={2}
                            />
                            <Circle
                              cx="9"
                              cy="17"
                              r="3"
                              fill="none"
                              stroke={tema.textoSecundario}
                              strokeWidth={2}
                            />
                          </Svg>
                        </View>
                        <Text style={s.textoAbrir}>Filtros</Text>
                      </Pulsable>
                    ) : (
                      alternarMarcas
                    )}
                  </View>
                  {((hayBuscador && verFiltros) ||
                    (!hayBuscador &&
                      motivos.length > 0 &&
                      (motivos.length > 1 || grupo !== "todos"))) && (
                    <Aparicion style={s.opciones}>
                      <View style={s.filtros}>
                        {motivos.map(({ clave, etiqueta }) => (
                          <Pulsable
                            key={clave}
                            style={[s.filtro, grupo === clave && s.filtroPuesto]}
                            accessibilityState={{ selected: grupo === clave }}
                            onPress={() => {
                              elegirGrupo(grupo === clave ? "todos" : clave)
                              alternarFiltros(false)
                            }}
                          >
                            <Text style={[s.textoFiltro, grupo === clave && s.textoPuesto]}>
                              {`${etiqueta} · ${grupos[clave].length}`}
                            </Text>
                          </Pulsable>
                        ))}
                      </View>
                      {hayBuscador && alternarMarcas}
                    </Aparicion>
                  )}
                  {hayBuscador && !verFiltros && motivoActivo && (
                    <Pulsable
                      style={s.filtroActivo}
                      accessibilityLabel={"Quitar filtro " + motivoActivo.etiqueta}
                      onPress={() => elegirGrupo("todos")}
                    >
                      <Text style={s.textoPuesto}>{motivoActivo.etiqueta}</Text>
                      <Text style={s.textoPuesto} aria-hidden>
                        ×
                      </Text>
                    </Pulsable>
                  )}
                  {grupo === "pendientes" && coincidentes.length > 0 && (
                    <Text style={s.tenue} accessibilityLiveRegion="polite">
                      {coincidentes.length === 1
                        ? "1 cliente con sesiones pendientes"
                        : `${coincidentes.length} clientes con sesiones pendientes`}
                    </Text>
                  )}
                  {coincidentes.length === 0 && (
                    <View>
                      <Text style={s.tenue} accessibilityLiveRegion="polite">
                        {fueraDeFiltro
                          ? fueraDeFiltro === 1
                            ? "Hay un cliente fuera de este filtro"
                            : `Hay ${fueraDeFiltro} clientes fuera de este filtro`
                          : busqueda.trim() !== ""
                            ? "Nadie coincide con la búsqueda"
                            : VACIOS[grupo]}
                      </Text>
                      <BotonEnlace
                        texto={fueraDeFiltro ? "Ver en Todos" : "Quitar filtros"}
                        onPress={() => {
                          if (!fueraDeFiltro) limpiarBusqueda()
                          alternarFiltros(false)
                          elegirGrupo("todos")
                        }}
                      />
                    </View>
                  )}
                  {visibles.map((fila) => (
                    <TarjetaCliente
                      key={fila.cliente.clienteId}
                      fila={fila}
                      compacta={compacta && desplegada !== fila.cliente.clienteId}
                      alternar={compacta ? alternarCliente : undefined}
                      actual={semana === actual}
                      abrir={abrir}
                    />
                  ))}
                </>
              )}
              {visibles.length < coincidentes.length && (
                <View style={s.grupo}>
                  <Text style={s.tenue}>
                    {`Mostrando ${visibles.length} de ${coincidentes.length}`}
                  </Text>
                  <BotonEnlace
                    texto="Mostrar más clientes"
                    etiquetaAccesible={`Mostrar más clientes, quedan ${coincidentes.length - visibles.length}`}
                    onPress={() => setTramos((n) => n + 1)}
                  />
                </View>
              )}
            </View>
          )
        )}
      </View>
      {!fueraDeFiltro && (
        <BotonEnlace texto="Ver todos los clientes" onPress={() => abrir("/cartera")} />
      )}
    </View>
  )
}

const useEstilos = crearEstilos(({ tipo, tema }) =>
  StyleSheet.create({
    filaTitulo: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      flexWrap: "wrap",
      columnGap: espacio[8],
      paddingTop: espacio[4],
    },
    actividad: { ...tipo.seccion, color: tema.texto, flexShrink: 1 },
    vacio: { gap: espacio[16], paddingVertical: espacio[12] },
    contenido: { gap: espacio[12] },
    grupo: { gap: espacio[8] },
    sinBorde: { borderTopWidth: 0, paddingTop: 0 },
    abrirFiltros: {
      minHeight: 48,
      gap: 6,
      borderRadius: radio.campo,
      paddingHorizontal: 10,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
    },
    textoAbrir: { ...tipo.secundario, color: tema.textoSecundario, fontFamily: tema.fuenteSemi },
    opciones: { gap: 4, alignItems: "flex-start" },
    filtroActivo: {
      alignSelf: "flex-start",
      alignItems: "center",
      justifyContent: "center",
      minHeight: 44,
      paddingHorizontal: 12,
      borderRadius: radio.campo,
      backgroundColor: tema.acentoSuave,
      flexDirection: "row",
      gap: 12,
    },
    filtros: { flexDirection: "row", flexWrap: "wrap", gap: espacio[4] },
    filtro: {
      borderColor: tema.bordeFuerte,
      borderWidth: 1,
      borderRadius: radio.pastilla,
      paddingHorizontal: 6,
      minHeight: alto.tactil,
      justifyContent: "center",
    },
    filtroPuesto: { backgroundColor: tema.acentoSuave, borderColor: tema.acento },
    textoFiltro: {
      ...tipo.secundario,
      fontSize: 12,
      fontFamily: tema.fuenteSemi,
      color: tema.textoTenue,
    },
    textoPuesto: { color: tema.acento, fontFamily: tema.fuenteSemi },
    titulo: { ...tipo.titulo, color: tema.texto },
    tenue: { ...tipo.secundario, color: tema.textoTenue },
    semana: {
      flexDirection: "row",
      alignItems: "center",
      marginTop: -espacio[8],
      paddingBottom: espacio[4],
      borderBottomWidth: 1,
      borderBottomColor: tema.borde,
    },
    divisor: { width: 1, height: 20, backgroundColor: tema.borde, marginHorizontal: espacio[4] },
    intervalo: { ...tipo.fila, ...tipo.cifras, color: tema.texto, flex: 1 },
    flecha: {
      width: alto.tactil,
      minHeight: alto.tactil,
      borderRadius: radio.campo,
      justifyContent: "center",
      alignItems: "center",
    },
  }),
)
