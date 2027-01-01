import { useEffect, useState } from "react"
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native"
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from "react-native-reanimated"
import Svg, { Path } from "react-native-svg"
import type { Anterior, ValoresEjecutados } from "@alpha-omega/shared"

import { Anillo } from "../componentes/anillo"
import { ChipsRir } from "../componentes/chips-rir"
import { FilaSerie, anchoAnterior, type CeldaSerie } from "../componentes/fila-serie"
import { Icono } from "../componentes/iconos"
import { Pulsable } from "../componentes/pulsable"
import { useMovimientoReducido } from "../componentes/movimiento"
import { crearEstilos, useTema } from "../tema"
import {
  serieDeRirFinal,
  type EjercicioConDistancia,
  type SerieConDistancia,
} from "./registro-modelo"
import { objetivoDeSerie, textoRir } from "./sesion/modelo"
import { resumenDePauta } from "./plan/resumen-de-pauta"
import { cargaSugeridaDeFase, decimalDeFase } from "./plan/ajustes-fase"

import {
  UNIDADES,
  cargaDePartida,
  cantidadObjetivo,
  completarSerie,
  decimal,
  llevaPeso,
  modoDeRir,
  type SerieReal,
} from "./sesion/campos-serie"
import type { Propuesta } from "./sesion/propuesta-carga"
export { ajusteDeSerie, cargaDePartida, cantidadObjetivo } from "./sesion/campos-serie"
export type FocoSerie = { serieId: string; celda: CeldaSerie }
export type DeshacerSerie = {
  mensaje: string
  /** Una corrección durante los cinco segundos se lee del registro actual. */
  detalle?: (series: readonly SerieReal[]) => string | null
  deshacer: () => void
}
export type RecordPersonal = { serieId: string; mejora: string }

function cabecera(series: SerieConDistancia[]): string {
  const unidades = new Set(series.map((serie) => serie.tipoMedicion))
  if (unidades.size <= 1) return UNIDADES[series[0]?.tipoMedicion ?? "repeticiones"].cabecera
  return (["repeticiones", "tiempo", "distancia"] as const)
    .filter((unidad) => unidades.has(unidad))
    .map((unidad) => UNIDADES[unidad].corta)
    .join(" / ")
}

function pautaDeTabla(ejercicio: EjercicioConDistancia): {
  texto: string
  nota: string | undefined
} {
  const { series } = ejercicio
  const primera = objetivoDeSerie(series[0]!)
  const uniforme = series.every((s) => objetivoDeSerie(s) === primera)
  const resumen = ejercicio.nota || !uniforme ? resumenDePauta(ejercicio) : null
  const dosis = uniforme
    ? `${series.length} × ${primera}`
    : [`${series.length} series`, !ejercicio.dosis && resumen?.dosis].filter(Boolean).join(" · ")
  const rir = textoRir(ejercicio.rir)
  const texto = [dosis, rir && "Objetivo " + rir.replace(/5$/, "5+"), ejercicio.descanso]
    .filter(Boolean)
    .join(" · ")
  return { texto, nota: resumen?.nota }
}

function anteriorLegible(valores: ValoresEjecutados): string {
  const cantidad =
    valores.tipoMedicion === "repeticiones"
      ? String(valores.repeticiones)
      : valores.tipoMedicion === "tiempo"
        ? `${valores.segundos} s`
        : `${valores.metros} m`
  const marca = valores.pesoKg === null ? cantidad : `${decimal(valores.pesoKg)}×${cantidad}`
  return valores.rir == null ? marca : `${marca}\nRIR ${valores.rir === 5 ? "5+" : valores.rir}`
}

/** Todas las series visibles; el contenedor conserva foco, barra y deshacer comunes. */
export function TablaSeries({
  individual = false,
  ejercicio,
  etiquetaEjercicio = ejercicio.nombre,
  series,
  indiceSeries,
  bloqueado,
  pausado = false,
  reanudar,
  cambiar,
  verTecnica,
  verMolestia,
  enCurso = null,
  anterior,
  propuesta,
  factorCarga,
  recordPersonal,
  recordsCelebrados,
  enfocada = null,
  enfocar,
  avisarDeshacer,
  error,
  intentoError = 0,
}: {
  individual?: boolean
  ejercicio: EjercicioConDistancia
  etiquetaEjercicio?: string
  series: SerieReal[]
  indiceSeries?: ReadonlyMap<string, SerieReal>
  bloqueado: boolean
  /** Sesión en pausa: se ve apagada y tocar una serie ofrece continuar. */
  pausado?: boolean
  reanudar?: () => void
  cambiar: (id: string, cambio: Partial<SerieReal>) => boolean | void
  /** La técnica sigue disponible con el registro bloqueado. */
  verTecnica?: () => void
  verMolestia?: () => void
  enCurso?: string | null
  /** La mejor marca sirve para la carga; el detalle numerado, para cada fila. */
  anterior?: Pick<Anterior, "valores" | "series">
  /** El peso que toca hoy según la última vez. */
  propuesta?: Propuesta
  factorCarga?: number
  recordPersonal?: RecordPersonal | null
  recordsCelebrados?: ReadonlySet<string>
  enfocada?: FocoSerie | null
  enfocar?: (serieId: string, celda: CeldaSerie) => void
  avisarDeshacer?: (aviso: DeshacerSerie) => void
  error?: string
  intentoError?: number
}): React.JSX.Element {
  const { tema } = useTema()
  const s = useEstilos()
  const { width, fontScale } = useWindowDimensions()
  const reducido = useMovimientoReducido()
  const sacudida = useSharedValue(0)
  const validacion = useAnimatedStyle(() => ({ transform: [{ translateX: sacudida.value }] }))
  useEffect(() => {
    cancelAnimation(sacudida)
    sacudida.value =
      !error || reducido
        ? 0
        : withSequence(
            withTiming(-4, { duration: 80 }),
            withTiming(4, { duration: 80 }),
            withTiming(0, { duration: 80 }),
          )
    return () => cancelAnimation(sacudida)
  }, [error, intentoError, reducido, sacudida])
  const modoRir = modoDeRir(ejercicio)
  const pauta = pautaDeTabla(ejercicio)
  const mostrarPeso = llevaPeso(ejercicio)
  const sugerenciaCarga = ejercicio.series.every(
    (s) => s.tipoMedicion === anterior?.valores.tipoMedicion,
  )
    ? cargaSugeridaDeFase(ejercicio, factorCarga, anterior?.valores)
    : null
  const porcentaje =
    factorCarga !== undefined && factorCarga !== 1
      ? decimalDeFase(Number((factorCarga * 100).toFixed(1)))
      : null
  const mostrarSugerencia =
    mostrarPeso && porcentaje !== null && ejercicio.series.some((serie) => serie.pesoKg === null)
  const porId = indiceSeries ?? new Map(series.map((serie) => [serie.serieId, serie]))
  const pendientes = ejercicio.series.filter((prescrita) => {
    const real = porId.get(prescrita.id)
    return !real?.hecha && !real?.omitida
  })
  // Solo al llegar desde la guía. No replegar la tabla mientras se corrigen las cifras.
  const [recorte, mostrarTodo] = useState(() => {
    const indice = enCurso ? ejercicio.series.findIndex((f) => f.id === enCurso) : -1
    return indice >= 4 ? { ejercicio: ejercicio.id, desde: indice - 1 } : null
  })
  const desde =
    recorte?.ejercicio === ejercicio.id &&
    ejercicio.series.findIndex((f) => f.id === (enfocada?.serieId ?? enCurso)) >= recorte.desde
      ? recorte.desde
      : 0
  const ultimaHecha = serieDeRirFinal(ejercicio, porId)
  const inactivo = bloqueado || pausado
  /** En pausa, tocar una serie no registra nada: ofrece seguir entrenando. */
  const siPausa = (): boolean => {
    if (!pausado) return false
    reanudar?.()
    return true
  }
  const conDeshacer = (real: SerieReal, cambio: Partial<SerieReal>, mensaje: string): void => {
    if (bloqueado || siPausa()) return
    if (cambiar(real.serieId, cambio) === false) return
    const previa = {
      hecha: real.hecha,
      ...(cambio.omitida === true && { omitida: real.omitida }),
    }
    avisarDeshacer?.({
      mensaje,
      deshacer: () => cambiar(real.serieId, previa),
    })
  }
  return (
    <View style={s.bloque}>
      <View style={!individual && s.cabecera}>
        <View style={[s.cabecera, individual ? s.cabeceraFoco : s.cabeceraLista]}>
          <View style={s.titulos}>
            <Text accessibilityRole="header" style={[s.nombre, individual && s.nombreGrande]}>
              {ejercicio.nombre.toUpperCase()}
            </Text>
            <Text style={s.resumen}>{pauta.texto}</Text>
            {ejercicio.dosis && <Text style={s.resumen}>{`Dosis · ${ejercicio.dosis}`}</Text>}
            {ejercicio.calibrar === true && !anterior && (
              <Text style={[s.resumen, s.progresion]}>
                Carga por calibrar: encuentra tu peso en las primeras sesiones.
              </Text>
            )}
            {ejercicio.indicaciones && <Text style={s.resumen}>{ejercicio.indicaciones}</Text>}
            {pauta.nota && (
              <Text accessibilityLabel={`Nota del entrenador: ${pauta.nota}`} style={s.nota}>
                {pauta.nota}
              </Text>
            )}
            {ejercicio.alternativas !== undefined && ejercicio.alternativas.length > 0 && (
              <Text style={s.resumen}>{`Alternativas · ${ejercicio.alternativas.join(", ")}`}</Text>
            )}
            {propuesta && (
              <>
                <Text style={[s.resumen, propuesta.tipo !== "igual" && s.progresion]}>
                  {propuesta.titulo}
                </Text>
                <Text style={s.resumen}>{propuesta.motivo}</Text>
              </>
            )}
            {mostrarSugerencia && (
              <Text style={[s.resumen, s.aviso]}>
                {sugerenciaCarga === null
                  ? `Sugerencia · ${porcentaje} % de tu carga habitual`
                  : `Sugerencia · ${decimalDeFase(sugerenciaCarga)} kg (${porcentaje} % de la anterior)`}
              </Text>
            )}
          </View>
          {individual && (
            <Anillo
              total={ejercicio.series.length}
              hechas={ejercicio.series.length - pendientes.length}
              unidad="Series"
              etiqueta={
                ejercicio.series.length -
                pendientes.length +
                " de " +
                ejercicio.series.length +
                " series resueltas"
              }
            />
          )}
        </View>
        <View style={[s.acciones, individual && s.accionesFoco]}>
          {verTecnica && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Ver técnica — ${etiquetaEjercicio}`}
              onPress={verTecnica}
              style={[s.icono, individual && s.enlaceFoco]}
            >
              <Icono nombre="ejercicios" color={tema.acento} tamano={22} />
              {individual && <Text style={s.accionTexto}>Ver técnica</Text>}
            </Pressable>
          )}
          {verMolestia && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Tengo una molestia — ${etiquetaEjercicio}`}
              accessibilityState={{ disabled: bloqueado }}
              disabled={bloqueado}
              onPress={verMolestia}
              style={[s.icono, individual && s.enlaceFoco]}
            >
              <View aria-hidden>
                <Svg width={24} height={24} viewBox="0 0 24 24">
                  <Path
                    d="M12 3L2 21h20L12 3zM12 9v5M12 17v1"
                    fill="none"
                    stroke={tema.aviso}
                    strokeWidth={2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </Svg>
              </View>
              {individual && <Text style={s.accionTexto}>Molestia</Text>}
            </Pressable>
          )}
        </View>
      </View>
      {desde > 0 && (
        <Pulsable
          style={s.anteriores}
          onPress={() => mostrarTodo(null)}
          accessibilityLabel={`Ver las ${desde} series anteriores de ${etiquetaEjercicio}`}
        >
          <Text style={s.verTodas}>{`Ver las ${desde} series anteriores`}</Text>
        </Pulsable>
      )}
      <View style={s.columnas} accessible={false}>
        <Text accessibilityLabel="Serie" numberOfLines={1} style={[s.etiqueta, s.numero]}>
          #
        </Text>
        {width >= 360 && fontScale <= 1.3 && (
          <Text style={[s.etiqueta, { width: anchoAnterior(width) }]}>ANT.</Text>
        )}
        {mostrarPeso && <Text style={[s.etiqueta, s.valor]}>KG</Text>}
        <Text style={[s.etiqueta, s.valor]}>{cabecera(ejercicio.series)}</Text>
        {modoRir === "cadaSerie" && <Text style={[s.etiqueta, s.marca]}>RIR</Text>}
        <View style={s.marca} />
      </View>
      <Animated.View style={validacion}>
        {ejercicio.series.slice(desde).map((prescrita, i) => {
          const n = i + desde
          const real = porId.get(prescrita.id)
          // Sin detalle (servidor antiguo) no atribuimos la mejor marca a todas las filas.
          const previa = anterior?.series?.find(
            (serie) =>
              serie.numero === n + 1 && serie.valores.tipoMedicion === prescrita.tipoMedicion,
          )?.valores
          const pesoSugerido = cargaDePartida(
            ejercicio,
            porId,
            prescrita.id,
            cargaSugeridaDeFase(ejercicio, factorCarga, anterior?.valores, prescrita.tipoMedicion),
            anterior,
            propuesta?.pesoKg,
          )
          if (!real)
            return (
              <Text key={prescrita.id} style={[s.resumen, s.aviso]} accessibilityRole="alert">
                Serie {n + 1}: registro no disponible en esta copia.
              </Text>
            )
          return (
            <View
              key={prescrita.id}
              testID={`serie-lista-${prescrita.id}`}
              style={prescrita.id === enCurso && s.seleccion}
            >
              {prescrita.id === enCurso && <View pointerEvents="none" style={s.indicador} />}
              <FilaSerie
                numero={n + 1}
                etiqueta={etiquetaEjercicio}
                tipoMedicion={prescrita.tipoMedicion}
                tipoCarga={mostrarPeso ? "conCargaExterna" : "sinCarga"}
                modoRir={modoRir}
                anterior={previa && anteriorLegible(previa)}
                recordPersonal={
                  recordPersonal?.serieId === prescrita.id ? recordPersonal.mejora : undefined
                }
                destelloAlCompletar={
                  !recordsCelebrados?.has(prescrita.id) || recordPersonal?.serieId === prescrita.id
                }
                peso={real.peso}
                pesoSugerido={pesoSugerido}
                cantidad={real.valor}
                cantidadSugerida={cantidadObjetivo(prescrita)}
                rir={real.rir}
                rirObjetivo={ejercicio.rir?.min}
                hecha={real.hecha}
                omitida={real.omitida}
                primeraPendiente={prescrita.id === (enCurso ?? pendientes[0]?.id)}
                enfocada={enfocada?.serieId === prescrita.id ? enfocada.celda : null}
                deshabilitado={bloqueado}
                pausada={pausado}
                alEnfocar={(celda) => {
                  if (!bloqueado && !siPausa()) enfocar?.(prescrita.id, celda)
                }}
                alCambiarHecha={(hecha) => {
                  if (bloqueado || siPausa()) return
                  if (!hecha) {
                    cambiar(prescrita.id, { hecha: false })
                    return
                  }
                  conDeshacer(
                    real,
                    completarSerie(real, prescrita, mostrarPeso, pesoSugerido),
                    "Serie hecha",
                  )
                }}
                alOmitir={() => conDeshacer(real, { hecha: false, omitida: true }, "Serie omitida")}
                alRecuperar={() => {
                  if (!bloqueado && !siPausa())
                    cambiar(prescrita.id, { hecha: false, omitida: undefined })
                }}
              />
            </View>
          )
        })}
      </Animated.View>
      {error && (
        <Text accessibilityRole="alert" style={[s.resumen, s.aviso]}>
          {error}
        </Text>
      )}
      {ultimaHecha && !inactivo && (
        <View testID="rir-final-lista" style={s.rirFinal}>
          <Text style={s.resumen}>RIR del ejercicio</Text>
          <ChipsRir
            registro
            objetivoMaximo={ejercicio.rir?.max}
            etiqueta={`Repeticiones que te quedaban al terminar ${etiquetaEjercicio}`}
            objetivo={ejercicio.rir?.min}
            valor={ultimaHecha.rir ?? null}
            cambiar={(rir) =>
              cambiar(ultimaHecha.serieId, {
                rir: ultimaHecha.rir === rir ? null : rir,
              })
            }
          />
        </View>
      )}
    </View>
  )
}

const useEstilos = crearEstilos(({ tema }) =>
  StyleSheet.create({
    cabeceraLista: { flex: 1 },
    cabeceraFoco: { alignItems: "center", gap: 12 },
    acciones: { flexDirection: "row", gap: 4 },
    accionesFoco: { gap: 10, marginVertical: 16 },
    enlaceFoco: { flex: 1, flexDirection: "row", gap: 6, paddingHorizontal: 6, borderRadius: 14 },
    accionTexto: { fontFamily: tema.fuenteSemi, color: tema.texto, fontSize: 14, flexShrink: 1 },
    bloque: { gap: 8 },
    anteriores: {
      minHeight: 44,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: 12,
      borderWidth: 1,
      borderColor: tema.borde,
      paddingHorizontal: 8,
    },
    verTodas: {
      fontFamily: tema.fuenteSemi,
      fontSize: 14,
      color: tema.acento,
      textAlign: "center",
    },
    seleccion: { borderRadius: 9, backgroundColor: tema.acentoSuave },
    indicador: {
      position: "absolute",
      left: -6,
      top: 8,
      bottom: 8,
      width: 3,
      borderRadius: 2,
      backgroundColor: tema.acento,
    },
    cabecera: { flexDirection: "row", alignItems: "flex-start", gap: 4 },
    titulos: { flex: 1, gap: 4 },
    nombre: {
      fontFamily: tema.fuentePortada,
      fontSize: 24,
      lineHeight: 31,
      letterSpacing: -0.5,
      color: tema.texto,
    },
    nombreGrande: {
      fontFamily: tema.fuentePortada,
      fontSize: 37,
      lineHeight: 48,
      letterSpacing: -0.7,
    },
    resumen: { fontFamily: tema.fuenteTexto, fontSize: 13, lineHeight: 18, color: tema.textoTenue },
    nota: {
      fontFamily: tema.fuenteTexto,
      fontSize: 13,
      lineHeight: 18,
      color: tema.textoSecundario,
    },
    aviso: { color: tema.aviso },
    progresion: { color: tema.acento },
    icono: {
      backgroundColor: tema.superficie,
      borderRadius: 22,
      width: 44,
      minHeight: 44,
      alignItems: "center",
      justifyContent: "center",
    },
    columnas: { flexDirection: "row", gap: 6, alignItems: "center", paddingHorizontal: 8 },
    etiqueta: {
      fontFamily: tema.fuenteSemi,
      fontSize: 11,
      letterSpacing: 1.2,
      color: tema.textoTenue,
      textAlign: "center",
    },
    numero: { width: 22, minWidth: 22 },
    valor: { flex: 1, minWidth: 52 },
    marca: { width: 44 },
    rirFinal: { gap: 8 },
  }),
)
