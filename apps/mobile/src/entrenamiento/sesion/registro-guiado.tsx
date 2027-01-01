import { useEffect, useMemo, useState, type ReactNode, type RefObject } from "react"
import {
  AccessibilityInfo,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type ViewStyle,
} from "react-native"
import Animated, { type AnimatedStyle } from "react-native-reanimated"
import type { Anterior, EjercicioPrescrito, GrupoMuscular, Prescripcion } from "@alpha-omega/shared"
import { BotonPrincipal, vibrar } from "../../componentes/botones"
import { Hoja } from "../../componentes/hoja"
import { Pulsable } from "../../componentes/pulsable"
import { cierreAlDesplazar } from "../../componentes/cierre-teclado"
import { CintaRecord } from "./cinta-record"
import { RirRegistro } from "./rir-registro"
import { crearEstilos } from "../../tema"
import {
  cantidadObjetivo,
  type DeshacerSerie,
  type FocoSerie,
  type RecordPersonal,
} from "../tabla-series"
import { completarSerie, decimal, modoDeRir, type SerieReal } from "./campos-serie"
import { alturaRegistro } from "./altura-registro"
import { SelectorDeSerie } from "./selector-de-serie"
import { ControlDeValor, ReferenciasDeSerie } from "./controles-serie"
import { CronometroDeSerie } from "./cronometro-serie"
import { marcaDeSerie, proximoEjercicio, registroEnDosColumnas, serieGuiada } from "./guia-series"
import { PortadaEjercicio } from "./identidad-ejercicio"
import type { PropuestaDeRegistro } from "../apoyo-registro"
import { pistaDeCalibracion } from "./propuesta-carga"
import { TarjetaPropuesta } from "./tarjeta-propuesta"
import {
  detalleDeCircuito,
  propuestaSiguiente,
  type ContextoDeProgreso,
  type Seccion,
} from "./modelo"

type Props = {
  ultimaPulsacion: RefObject<number>
  grupos: Seccion[]
  ejercicio: EjercicioPrescrito
  zonas: ReadonlyMap<string, GrupoMuscular>
  prescripcion: Prescripcion
  series: SerieReal[]
  indiceSeries?: ReadonlyMap<string, SerieReal>
  anterior?: Anterior
  propuesta?: PropuestaDeRegistro
  progreso?: ContextoDeProgreso
  descartada?: boolean
  alternarPesos?: (aceptar: boolean) => void
  bloqueado: boolean
  noTerminar: boolean
  porCorregir: readonly FocoSerie[]
  recordPersonal: RecordPersonal | null
  foco: FocoSerie | null
  error?: string
  seleccionar: (destino: EjercicioPrescrito) => void
  serieInicial?: string
  tabla: (serieId?: string) => void
  cambiar: (id: string, cambio: Partial<SerieReal>) => boolean
  enfocar: (nuevo: FocoSerie | null) => void
  avisar: (aviso: DeshacerSerie) => void
  terminar: () => void
  quitarDescanso?: () => void
  verTecnica: () => void
  verMolestia?: () => void
  textoFinal?: string
  conexion?: ReactNode
  cabecera: ReactNode
  pie: ReactNode
  deshacer: ReactNode
  /** Acompaña a la franja de descanso cuando aparece o se retira encima de la guía. */
  desplazamiento?: AnimatedStyle<ViewStyle>
}

function Indicaciones({
  ejercicio,
  pista,
  fase,
  notaCircuito,
}: {
  ejercicio: EjercicioPrescrito
  /** Cómo elegir el primer peso; desaparece en cuanto hay una marca. */
  pista: string | null
  fase: string | null
  notaCircuito: string | null
}): React.JSX.Element | null {
  const s = useEstilos()
  if (
    !ejercicio.nota &&
    !ejercicio.dosis &&
    !ejercicio.indicaciones &&
    !ejercicio.alternativas?.length &&
    !pista &&
    !fase &&
    !notaCircuito
  )
    return null
  return (
    <View style={s.indicaciones}>
      {notaCircuito && <Text style={s.indicacion}>{notaCircuito}</Text>}
      {ejercicio.dosis && <Text style={s.indicacion}>Dosis · {ejercicio.dosis}</Text>}
      {pista && <Text style={s.acento}>{pista}</Text>}
      {ejercicio.indicaciones && <Text style={s.indicacion}>{ejercicio.indicaciones}</Text>}
      {ejercicio.nota && (
        <Text accessibilityLabel={"Nota del entrenador: " + ejercicio.nota} style={s.indicacion}>
          {ejercicio.nota}
        </Text>
      )}
      {!!ejercicio.alternativas?.length && (
        <Text style={s.indicacion}>Alternativas · {ejercicio.alternativas.join(", ")}</Text>
      )}
      {fase && <Text style={s.acento}>{fase}</Text>}
    </View>
  )
}

/** Una serie a la vez. El borrador y la validación pertenecen al mismo control que la tabla. */
export function RegistroGuiado({
  ultimaPulsacion,
  grupos,
  ejercicio,
  zonas,
  prescripcion,
  series,
  indiceSeries,
  anterior,
  propuesta,
  progreso,
  descartada,
  alternarPesos,
  bloqueado,
  noTerminar,
  porCorregir,
  recordPersonal,
  foco,
  error,
  seleccionar,
  serieInicial,
  tabla,
  cambiar,
  enfocar,
  avisar,
  terminar,
  quitarDescanso,
  verTecnica,
  verMolestia,
  textoFinal = "Terminar y enviar",
  conexion,
  cabecera,
  pie,
  deshacer,
  desplazamiento,
}: Props): React.JSX.Element {
  const s = useEstilos()
  const ventana = useWindowDimensions()
  const { height } = ventana
  const doble = registroEnDosColumnas(ventana)
  const espacio = alturaRegistro(ventana)
  const [elegida, elegir] = useState<string | null>(serieInicial ?? null)
  const [detalle, abrir] = useState<"marcas" | "opciones" | null>(null)
  const [sinFoto, mostrarContexto] = useState(false)
  const [confirmacion, confirmar] = useState("")
  useEffect(() => {
    if (foco) elegir(foco.serieId)
  }, [foco])
  useEffect(() => {
    if (!confirmacion) return
    const tiempo = setTimeout(() => confirmar(""), 2600)
    return () => clearTimeout(tiempo)
  }, [confirmacion])
  const orden = useMemo(() => grupos.flatMap((g) => g.ejercicios), [grupos])
  const registros = useMemo(
    () => indiceSeries ?? new Map(series.map((s) => [s.serieId, s])),
    [indiceSeries, series],
  )
  const indice = orden.findIndex((e) => e.id === ejercicio.id)
  const bloque = ejercicio.seccion ?? "principal"
  const factor = prescripcion.fase?.ajustes.factorCarga
  const serie = serieGuiada(
    ejercicio,
    registros,
    foco?.serieId ?? elegida,
    anterior,
    factor,
    propuesta,
    descartada,
  )
  const alternar = (id: string | null): void => {
    enfocar(null)
    confirmar("")
    elegir(id)
  }
  const record =
    recordPersonal && ejercicio.series.some((p) => p.id === recordPersonal.serieId)
      ? recordPersonal.mejora
      : null
  const navegacion = (
    <PortadaEjercicio
      conexion={conexion}
      cinta={<CintaRecord mejora={record} />}
      verTecnica={verTecnica}
      orden={orden}
      indice={indice}
      circuito={prescripcion.circuito}
      zonas={zonas}
      series={series}
      elegir={seleccionar}
      tabla={() => tabla(serie?.prescrita.id)}
    />
  )
  if (!serie)
    return (
      <View>
        {navegacion}
        <Text accessibilityRole="alert" style={s.error}>
          Serie no disponible en esta copia.
        </Text>
      </View>
    )
  const { numero, prescrita, real, valores, conPeso, sugerencia } = serie
  const queda = (id: string) => {
    const dato = registros.get(id)
    return !!dato && !dato.hecha && !dato.omitida
  }
  const pendiente = ejercicio.series.findIndex((p) => queda(p.id))
  const modo = modoDeRir(ejercicio)
  const final = modo === "alFinalizarEjercicio" && pendiente < 0
  const paraRir = final
    ? serie.paraRirFinal
    : modo === "cadaSerie" &&
        !real.omitida &&
        (ejercicio.modoRir || ejercicio.rir || prescrita.tipoMedicion === "repeticiones")
      ? real
      : undefined
  const siguiente = pendiente < 0 ? proximoEjercicio(orden, indice, series) : undefined
  const marca = marcaDeSerie(prescrita.tipoMedicion, valores, paraRir?.rir)
  const ajustar = (cambio: Partial<SerieReal>, serieId = real.serieId): void => {
    if (bloqueado) return
    // Una edición deliberada ya distingue el próximo registro de un doble toque.
    ultimaPulsacion.current = -Infinity
    confirmar("")
    cambiar(serieId, cambio)
  }
  const registrar = (omitir: boolean): void => {
    if (bloqueado || real.hecha || real.omitida || foco) return
    const cambio = omitir
      ? { hecha: false, omitida: true as const }
      : completarSerie(real, prescrita, conPeso, sugerencia)
    if (!cambiar(real.serieId, cambio)) return
    const mensaje = `Serie ${numero} ${omitir ? "omitida" : "registrada"}`
    vibrar(omitir ? "suave" : "exito")
    avisar({
      mensaje: `Serie ${numero} · ${ejercicio.nombre}`,
      detalle: (registros) => {
        const registrada = registros.find((r) => r.serieId === real.serieId)
        if (omitir) return registrada?.omitida ? "Omitida" : null
        if (!registrada?.hecha) return null
        return marcaDeSerie(prescrita.tipoMedicion, registrada, registrada.rir)
      },
      deshacer: () => cambiar(real.serieId, { hecha: false, omitida: undefined }),
    })
    const proxima = ejercicio.series.findIndex((p) => p.id !== real.serieId && queda(p.id))
    AccessibilityInfo.announceForAccessibility(
      mensaje +
        ", " +
        ejercicio.nombre +
        (proxima < 0 ? ". Ejercicio terminado." : ". Ahora serie " + (proxima + 1)),
    )
    alternar(proxima < 0 ? real.serieId : null)
  }
  const empezado = ejercicio.series.some((p) => registros.get(p.id)?.hecha)
  const conPesoPropio =
    propuesta &&
    "series" in propuesta &&
    propuesta.pesoKg === null &&
    ejercicio.series.some((p, i) => {
      const real = registros.get(p.id)
      return (
        real?.peso &&
        !real.omitida &&
        Number(real.peso.replace(",", ".")) !== propuesta.series[i]?.pesoKg
      )
    })
  const sinSubida =
    progreso?.checkin?.molestia === "dolor" || (prescripcion.fase?.ajustes.factorSeries ?? 1) < 1
  const ajuste =
    (factor ?? 1) !== 1 || (sinSubida && serie.ajuste?.tipo === "sube") ? null : serie.ajuste
  // Con otro peso, esas repeticiones ya no son las que tocan.
  const objetivoKg = serie.objetivoDeHoy?.pesoKg ?? null
  const conObjetivo =
    !!serie.objetivoDeHoy &&
    !real.hecha &&
    !real.omitida &&
    !ajuste &&
    (objetivoKg === null || valores.peso === decimal(objetivoKg))
  // Antes de empezar, lo que toca hoy; entre series, si hay que corregir; al acabar, lo siguiente.
  const consejo =
    real.hecha || real.omitida
      ? pendiente < 0
        ? propuestaSiguiente(ejercicio, registros, prescripcion.fase?.ajustes, progreso)
        : null
      : empezado
        ? ajuste
        : (propuesta ?? null)
  const ponerPeso = (kg: number): void => {
    // Las series con kilos pautados no heredan el peso de la anterior: se cambian todas.
    for (const p of ejercicio.series)
      if (p.id === real.serieId || (p.pesoKg !== null && queda(p.id)))
        ajustar({ peso: decimal(kg) }, p.id)
    vibrar("suave")
  }
  const corregir = porCorregir.find((p) => p.serieId === real.serieId)
  const resuelta = real.hecha || real.omitida
  const finalizar = resuelta && pendiente < 0 && !siguiente
  const accion = (): void => {
    // Los toques rápidos no deben confirmar la serie siguiente por accidente.
    const ahora = Date.now()
    const intervalo = ahora - ultimaPulsacion.current
    if (intervalo >= 0 && intervalo < 360) return
    ultimaPulsacion.current = ahora
    if (corregir) enfocar(corregir)
    else if (!resuelta) registrar(false)
    else if (pendiente >= 0) alternar(null)
    else if (siguiente) seleccionar(siguiente)
    else terminar()
  }
  const titulo = corregir
    ? "Corregir serie " + numero
    : !resuelta
      ? "Registrar serie " + numero
      : pendiente >= 0
        ? "Volver a la serie " + (pendiente + 1)
        : siguiente
          ? "Siguiente · " + siguiente.nombre
          : textoFinal
  const fase =
    conPeso && prescrita.pesoKg == null && factor !== undefined && factor !== 1
      ? "Carga de fase · " +
        (serie.cargaDeFase !== null ? decimal(serie.cargaDeFase) + " kg · " : "") +
        decimal(Number((factor * 100).toFixed(1))) +
        " %"
      : null
  const compacta = height < 525
  const repetible =
    !resuelta &&
    serie.referencias.find(
      (r) =>
        r.tipo === "hoy" && (r.valores.peso !== valores.peso || r.valores.valor !== valores.valor),
    )
  const repetir = (v: typeof valores): void => {
    ajustar(v)
    vibrar("suave")
    abrir(null)
    confirmar("Copiado · Falta registrar la serie")
  }
  const acciones = (
    <View style={[s.acciones, doble && s.accionesLaterales]}>
      {deshacer}
      {error && (
        <Text style={s.error} accessibilityRole="alert">
          {error}
        </Text>
      )}
      {sinFoto && (
        <View style={s.confirmacion} accessibilityLiveRegion="polite">
          <Text style={s.identidad} numberOfLines={2}>
            {ejercicio.nombre}
          </Text>
          <Text style={s.marca}>{real.omitida ? "Omitida" : marca}</Text>
        </View>
      )}
      <BotonPrincipal
        texto={titulo}
        onPress={accion}
        sinMargen
        etiquetaAccesible={
          corregir || resuelta ? titulo : `${titulo} — ${ejercicio.nombre}, ${marca}`
        }
        deshabilitado={bloqueado || (!corregir && finalizar && noTerminar)}
      />
    </View>
  )
  const contexto = (
    <>
      {navegacion}
      {cabecera}
      <Indicaciones
        ejercicio={ejercicio}
        fase={fase}
        pista={
          conPeso && prescrita.pesoKg === null && !anterior && !propuesta && !empezado
            ? (pistaDeCalibracion(ejercicio) ?? "Elige el peso de partida en esta sesión.")
            : null
        }
        notaCircuito={bloque === "circuito" ? detalleDeCircuito(prescripcion.circuito) : null}
      />
      <SelectorDeSerie
        ejercicio={ejercicio}
        registros={registros}
        actual={prescrita.id}
        seleccionar={alternar}
      />
      {/* El objetivo conserva la altura de los controles al cruzar el peso previsto. */}
      <View style={s.meta}>
        <Text style={s.etiqueta}>Objetivo · {serie.objetivo}</Text>
        {conObjetivo && <Text style={s.acento}>Objetivo de hoy: {serie.objetivoDeHoy!.reps}</Text>}
        {ejercicio.descanso && <Text style={s.etiqueta}>Descanso · {ejercicio.descanso}</Text>}
      </View>
    </>
  )
  const anotacion = (
    <>
      {consejo && (
        <TarjetaPropuesta
          propuesta={consejo}
          pesoActual={valores.peso}
          bloqueado={bloqueado || !!foco}
          poner={resuelta ? undefined : ponerPeso}
          descartada={descartada || conPesoPropio}
          alternarPesos={resuelta || empezado ? undefined : alternarPesos}
        />
      )}
      {real.omitida ? (
        <Pulsable
          style={s.enlace}
          accessibilityRole="button"
          accessibilityState={{ disabled: bloqueado }}
          disabled={bloqueado}
          onPress={() => ajustar({ hecha: false, omitida: undefined })}
        >
          <Text style={s.acento}>Recuperar serie {numero} omitida</Text>
        </Pulsable>
      ) : (
        <>
          <View style={[s.valores, espacio !== "normal" && s.pegados]}>
            {conPeso && (
              <ControlDeValor
                ejercicio={ejercicio}
                serie={serie}
                celda="peso"
                cambiar={ajustar}
                bloqueado={bloqueado || !!foco}
                escribir={() => enfocar({ serieId: real.serieId, celda: "peso" })}
              />
            )}
            {conPeso && <View style={s.linea} />}
            <ControlDeValor
              ejercicio={ejercicio}
              serie={serie}
              celda="cantidad"
              cambiar={ajustar}
              bloqueado={bloqueado || !!foco}
              escribir={() => enfocar({ serieId: real.serieId, celda: "cantidad" })}
            />
          </View>
          {prescrita.tipoMedicion === "tiempo" && !resuelta && !foco && (
            <CronometroDeSerie
              key={real.serieId}
              segundos={cantidadObjetivo(prescrita)}
              contexto={`${ejercicio.nombre}, serie ${numero}`}
              bloqueado={bloqueado}
              empezar={quitarDescanso}
              anotar={(segundos) => ajustar({ valor: String(segundos) })}
            />
          )}
        </>
      )}
      {paraRir && (
        <RirRegistro
          final={final}
          numero={numero}
          valor={paraRir.rir ?? null}
          objetivo={ejercicio.rir}
          bloqueado={bloqueado || !!foco}
          alCambiar={(rir) => ajustar({ rir }, paraRir.serieId)}
        />
      )}
    </>
  )
  const alternativas = (
    <>
      {!real.omitida && (
        <>
          {repetible && (
            <Pulsable
              style={s.atajo}
              accessibilityRole="button"
              disabled={bloqueado || !!foco}
              accessibilityState={{ disabled: bloqueado || !!foco }}
              onPress={() => repetir(repetible.valores)}
            >
              <Text style={s.acento}>
                Repetir {repetible.origen.toLowerCase()} ·{" "}
                {marcaDeSerie(prescrita.tipoMedicion, repetible.valores)}
              </Text>
            </Pulsable>
          )}
          {confirmacion !== "" && (
            <Text style={s.acento} accessibilityLiveRegion="polite">
              {confirmacion}
            </Text>
          )}
        </>
      )}
      {real.hecha && (
        <Text style={s.hecha} accessibilityLiveRegion="polite">
          Serie {numero} registrada · Los cambios se guardan al editar
        </Text>
      )}
      {record && (
        <Text accessibilityLiveRegion="polite" style={s.hecha}>
          Mejor marca · {record}
        </Text>
      )}
      <View style={[s.auxiliares, doble && s.auxiliaresLaterales]}>
        <Pulsable onPress={() => abrir("marcas")} style={s.enlace}>
          <Text style={s.etiqueta}>Objetivo e historial</Text>
        </Pulsable>
        <View style={s.separador} />
        <Pulsable onPress={() => abrir("opciones")} style={s.enlace}>
          <Text style={s.etiqueta}>Más opciones</Text>
        </Pulsable>
      </View>
    </>
  )
  return (
    <View style={s.raiz}>
      <Animated.View style={[s.lista, desplazamiento]}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
          contentContainerStyle={[
            s.contenido,
            (height < 720 || espacio !== "normal") && s.estrecha,
            espacio !== "normal" && height < 696 && s.pegados,
            doble && s.dosColumnas,
          ]}
          scrollEventThrottle={64}
          onScroll={(evento) => {
            const oculto = evento.nativeEvent.contentOffset.y > Math.min(190, height * 0.19)
            if (oculto !== sinFoto) mostrarContexto(oculto)
          }}
          keyboardDismissMode={cierreAlDesplazar}
        >
          {doble ? (
            <>
              <View style={s.ladoEjercicio}>
                {contexto}
                {alternativas}
              </View>
              <View style={s.ladoSerie}>
                {anotacion}
                {!foco && acciones}
              </View>
            </>
          ) : (
            <>
              {contexto}
              {anotacion}
              {alternativas}
              {compacta && !foco && acciones}
            </>
          )}
        </ScrollView>
      </Animated.View>
      {!compacta && !foco && acciones}
      <Hoja
        visible={detalle !== null}
        titulo={detalle === "marcas" ? "Objetivo e historial" : "Más opciones"}
        alCerrar={() => abrir(null)}
      >
        {detalle === "marcas" && (
          <View style={s.hoja}>
            <Text style={s.tituloHoja}>
              {ejercicio.nombre} · Serie {numero}
            </Text>
            <View style={s.meta}>
              <Text style={s.etiqueta}>Objetivo</Text>
              <Text style={s.objetivo}>{serie.objetivo}</Text>
            </View>
            {serie.referencias.length > 0 ? (
              <ReferenciasDeSerie serie={serie} bloqueado={bloqueado || !!foco} repetir={repetir} />
            ) : (
              <Text style={s.etiqueta}>Todavía no hay una serie comparable.</Text>
            )}
          </View>
        )}
        {detalle === "opciones" && (
          <View style={s.hoja}>
            <Text style={s.tituloHoja}>
              {ejercicio.nombre} · Serie {numero}
            </Text>
            {pie}
            {verMolestia && (
              <Pulsable
                accessibilityRole="button"
                style={s.enlace}
                disabled={bloqueado}
                accessibilityState={{ disabled: bloqueado }}
                onPress={() => {
                  abrir(null)
                  verMolestia()
                }}
              >
                <Text style={s.aviso}>Tengo una molestia</Text>
              </Pulsable>
            )}
            {!real.omitida && (
              <Pulsable
                accessibilityRole="button"
                style={s.enlace}
                accessibilityState={{ disabled: bloqueado || !!foco }}
                disabled={bloqueado || !!foco}
                onPress={() => {
                  abrir(null)
                  if (real.hecha) ajustar({ hecha: false })
                  else registrar(true)
                }}
              >
                <Text style={s.opcion}>
                  {real.hecha ? "Desmarcar" : "Omitir"} serie {numero}
                </Text>
              </Pulsable>
            )}
            <Pulsable
              accessibilityRole="button"
              onPress={() => {
                abrir(null)
                tabla(prescrita.id)
              }}
              style={s.enlace}
            >
              <Text style={s.opcion}>Ver tabla del bloque</Text>
            </Pulsable>
          </View>
        )}
      </Hoja>
    </View>
  )
}

const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    raiz: { flex: 1 },
    lista: { flexShrink: 1, flexGrow: 1 },
    contenido: { gap: 10, paddingHorizontal: 22, paddingBottom: 12 },
    estrecha: { gap: 5 },
    pegados: { gap: 2 },
    dosColumnas: { flexDirection: "row", gap: 22, paddingHorizontal: 14, paddingBottom: 6 },
    ladoEjercicio: { flex: 1, minWidth: 0, gap: 5, paddingHorizontal: 8 },
    ladoSerie: { flex: 1.2, minWidth: 0, gap: 4 },
    auxiliaresLaterales: { gap: 10 },
    accionesLaterales: { paddingHorizontal: 0, paddingTop: 4, paddingBottom: 0 },
    indicaciones: { paddingLeft: 12, borderLeftWidth: 2, borderLeftColor: tema.acento, gap: 4 },
    indicacion: { ...tipo.secundario, color: tema.textoSecundario },
    meta: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 6,
      flexWrap: "wrap",
      paddingHorizontal: 1,
    },
    etiqueta: { fontFamily: tema.fuenteSemi, color: tema.textoTenue, fontSize: 14, lineHeight: 20 },
    objetivo: { fontFamily: tema.fuenteBoton, color: tema.texto, fontSize: 16 },
    hecha: { ...tipo.secundario, color: tema.exito },
    valores: { gap: 6 },
    linea: { backgroundColor: tema.borde, height: StyleSheet.hairlineWidth },
    hoja: { gap: 10, maxWidth: 560, width: "100%", alignSelf: "center" },
    tituloHoja: { fontFamily: tema.fuenteBoton, color: tema.texto, fontSize: 18, marginBottom: 8 },
    opcion: { fontFamily: tema.fuenteSemi, color: tema.texto, fontSize: 16 },
    auxiliares: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 17,
      flexWrap: "wrap",
    },
    separador: { width: 1, height: 14, backgroundColor: tema.bordeFuerte },
    atajo: { alignSelf: "center", minHeight: 44, justifyContent: "center", alignItems: "center" },
    enlace: { minHeight: 44, justifyContent: "center", alignSelf: "flex-start" },
    acento: { ...tipo.secundario, fontFamily: tema.fuenteSemi, color: tema.acento },
    aviso: { ...tipo.secundario, color: tema.aviso, fontFamily: tema.fuenteSemi },
    acciones: {
      paddingHorizontal: 22,
      paddingTop: 8,
      paddingBottom: 16,
      gap: 9,
      backgroundColor: tema.fondo,
    },
    confirmacion: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8,
    },
    identidad: {
      fontFamily: tema.fuenteSemi,
      fontSize: 14,
      color: tema.textoSecundario,
      flexShrink: 1,
    },
    marca: {
      fontFamily: tema.fuenteBoton,
      fontSize: 16,
      color: tema.texto,
      ...tipo.cifras,
      flexShrink: 1,
    },
    error: { ...tipo.secundario, color: tema.error },
  }),
)
