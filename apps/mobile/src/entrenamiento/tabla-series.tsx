import { useEffect } from "react"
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

import type { BarraAjusteProps } from "../componentes/barra-ajuste"
import { Anillo } from "../componentes/anillo"
import { ChipsRir } from "../componentes/chips-rir"
import { FilaSerie, type CeldaSerie } from "../componentes/fila-serie"
import { Icono } from "../componentes/iconos"
import { useMovimientoReducido } from "../componentes/movimiento"
import { crearEstilos, useTema } from "../tema"
import type { EdicionRegistro, EjercicioConDistancia, SerieConDistancia } from "./registro-modelo"
import { resumenPrescrito } from "./sesion/modelo"
import { cargaSugeridaDeFase, decimalDeFase } from "./plan/ajustes-fase"

type SerieReal = EdicionRegistro["series"][number]
type Unidad = SerieConDistancia["tipoMedicion"]
export type FocoSerie = { serieId: string; celda: CeldaSerie }
export type DeshacerSerie = { mensaje: string; deshacer: () => void }
export type RecordPersonal = { serieId: string; mejora: string }

const UNIDADES = {
  repeticiones: { cabecera: "REPS", corta: "REPS", ajuste: "reps", maximo: 10000 },
  tiempo: { cabecera: "SEG", corta: "S", ajuste: "seg", maximo: 86400 },
  distancia: { cabecera: "M", corta: "M", ajuste: "m", maximo: 100000 },
} as const satisfies Record<
  Unidad,
  { cabecera: string; corta: string; ajuste: "reps" | "seg" | "m"; maximo: number }
>

function decimal(valor: number): string {
  return String(valor).replace(".", ",")
}

/** La dosis prescrita es también la sugerencia al marcar una celda vacía. */
export function cantidadObjetivo(serie: SerieConDistancia): number {
  switch (serie.tipoMedicion) {
    case "repeticiones":
      return serie.repeticiones
    case "tiempo":
      return serie.segundos
    case "distancia":
      return serie.metros
  }
}

/**
 * Carga con la que arranca una celda de peso vacía: la pauta del entrenador; si no
 * hay, la última serie del ejercicio ya escrita en esta sesión; después, la de la fase
 * y, por último, lo que se levantó la última vez («Anterior»). Es solo una sugerencia:
 * no se registra hasta que el cliente la ajusta o marca la serie.
 */
export function cargaDePartida(
  ejercicio: EjercicioConDistancia,
  series: readonly SerieReal[],
  serieId: string,
  sugerenciaDeFase: number | null = null,
  anterior?: Pick<Anterior, "valores" | "series">,
): number | null {
  const indice = ejercicio.series.findIndex((serie) => serie.id === serieId)
  if (indice < 0) return null
  const pautada = ejercicio.series[indice]!.pesoKg
  if (pautada !== null) return pautada
  for (let i = indice - 1; i >= 0; i--) {
    const texto = series.find((real) => real.serieId === ejercicio.series[i]!.id)?.peso.trim() ?? ""
    if (texto === "") continue
    const valor = Number(texto.replace(",", "."))
    if (Number.isFinite(valor) && valor >= 0) return valor
  }
  if (sugerenciaDeFase !== null) return sugerenciaDeFase
  const previa = anterior?.series?.find((serie) => serie.numero === indice + 1)?.valores.pesoKg
  return previa ?? anterior?.valores.pesoKg ?? null
}

/** La pantalla deriva su única barra fija de la serie enfocada. */
export function ajusteDeSerie(
  ejercicio: EjercicioConDistancia,
  real: SerieReal,
  celda: CeldaSerie,
  sugerenciaCarga: number | null = null,
): Pick<
  BarraAjusteProps,
  "unidad" | "valor" | "subidaKg" | "objetivo" | "minimo" | "maximo"
> | null {
  const prescrita = ejercicio.series.find((serie) => serie.id === real.serieId)
  if (!prescrita) return null
  const numero = (texto: string, sugerido: number | null): number | null => {
    if (texto.trim() === "") return sugerido
    const valor = Number(texto.replace(",", "."))
    return Number.isFinite(valor) ? valor : null
  }
  if (celda === "peso")
    return {
      unidad: "kg",
      valor: numero(real.peso, prescrita.pesoKg ?? sugerenciaCarga),
      subidaKg: ejercicio.subidaKg,
      minimo: 0,
      maximo: 1000,
    }
  if (celda === "rir")
    return {
      unidad: "rir",
      valor: real.rir ?? ejercicio.rir?.min ?? null,
      objetivo: ejercicio.rir?.min,
      minimo: 0,
      maximo: 5,
    }
  return {
    unidad: UNIDADES[prescrita.tipoMedicion].ajuste,
    valor: numero(real.valor, cantidadObjetivo(prescrita)),
    minimo: 1,
    maximo: UNIDADES[prescrita.tipoMedicion].maximo,
  }
}

function cabecera(series: SerieConDistancia[]): string {
  const unidades = new Set(series.map((serie) => serie.tipoMedicion))
  if (unidades.size <= 1) return UNIDADES[series[0]?.tipoMedicion ?? "repeticiones"].cabecera
  return (["repeticiones", "tiempo", "distancia"] as const)
    .filter((unidad) => unidades.has(unidad))
    .map((unidad) => UNIDADES[unidad].corta)
    .join(" / ")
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
  series,
  bloqueado,
  pausado = false,
  reanudar,
  cambiar,
  verTecnica,
  verMolestia,
  enCurso = null,
  anterior,
  incrementoSugerido,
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
  series: SerieReal[]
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
  incrementoSugerido?: number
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
  const modoRir = ejercicio.modoRir ?? (ejercicio.rir ? "cadaSerie" : "desactivado")
  const mostrarPeso =
    ejercicio.tipoCarga !== "sinCarga" &&
    (ejercicio.tipoCarga === "conCargaExterna" ||
      ejercicio.calibrar === true ||
      ejercicio.series.some((serie) => serie.pesoKg !== null))
  const sugerenciaCarga = cargaSugeridaDeFase(ejercicio, factorCarga, anterior?.valores)
  const porcentaje =
    factorCarga !== undefined && factorCarga !== 1
      ? decimalDeFase(Number((factorCarga * 100).toFixed(1)))
      : null
  const mostrarSugerencia =
    mostrarPeso && porcentaje !== null && ejercicio.series.some((serie) => serie.pesoKg === null)
  const pendientes = ejercicio.series.filter((prescrita) => {
    const real = series.find((serie) => serie.serieId === prescrita.id)
    return !real?.hecha && !real?.omitida
  })
  const ultimaHecha = [...ejercicio.series]
    .reverse()
    .find((prescrita) => series.find((serie) => serie.serieId === prescrita.id)?.hecha)
  const inactivo = bloqueado || pausado
  const rirEnfocado =
    enfocada?.celda === "rir" && series.find((serie) => serie.serieId === enfocada.serieId)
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
            <Text style={s.resumen}>{resumenPrescrito(ejercicio)}</Text>
            {ejercicio.dosis && <Text style={s.resumen}>{`Dosis · ${ejercicio.dosis}`}</Text>}
            {ejercicio.calibrar === true && (
              <Text style={[s.resumen, s.progresion]}>
                Carga por calibrar: encuentra tu peso en las primeras sesiones.
              </Text>
            )}
            {ejercicio.indicaciones && <Text style={s.resumen}>{ejercicio.indicaciones}</Text>}
            {ejercicio.nota && (
              <Text accessibilityLabel={`Nota del entrenador: ${ejercicio.nota}`} style={s.nota}>
                {ejercicio.nota}
              </Text>
            )}
            {ejercicio.alternativas !== undefined && ejercicio.alternativas.length > 0 && (
              <Text style={s.resumen}>{`Alternativas · ${ejercicio.alternativas.join(", ")}`}</Text>
            )}
            {mostrarPeso && incrementoSugerido !== undefined && (
              <Text style={[s.resumen, s.progresion]}>
                {`Sube carga la próxima vez · +${decimal(incrementoSugerido)} kg`}
              </Text>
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
              accessibilityLabel={`Ver técnica — ${ejercicio.nombre}`}
              onPress={verTecnica}
              style={[s.icono, individual && s.enlaceFoco]}
            >
              <Icono nombre="reproducir" color={tema.acento} tamano={22} />
              {individual && <Text style={s.accionTexto}>Ver técnica</Text>}
            </Pressable>
          )}
          {verMolestia && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Tengo una molestia — ${ejercicio.nombre}`}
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
      <View style={s.columnas} accessible={false}>
        <Text accessibilityLabel="Serie" numberOfLines={1} style={[s.etiqueta, s.numero]}>
          #
        </Text>
        {width >= 360 && fontScale <= 1.3 && <Text style={[s.etiqueta, s.anterior]}>ANT.</Text>}
        {mostrarPeso && <Text style={[s.etiqueta, s.valor]}>KG</Text>}
        <Text style={[s.etiqueta, s.valor]}>{cabecera(ejercicio.series)}</Text>
        {modoRir === "cadaSerie" && <Text style={[s.etiqueta, s.marca]}>RIR</Text>}
        <View style={s.marca} />
      </View>
      <Animated.View style={validacion}>
        {ejercicio.series.map((prescrita, n) => {
          const real = series.find((serie) => serie.serieId === prescrita.id)
          // Sin detalle (servidor antiguo) no atribuimos la mejor marca a todas las filas.
          const previa = anterior?.series?.find((serie) => serie.numero === n + 1)?.valores
          const pesoSugerido = cargaDePartida(
            ejercicio,
            series,
            prescrita.id,
            sugerenciaCarga,
            anterior,
          )
          if (!real)
            return (
              <Text key={prescrita.id} style={[s.resumen, s.aviso]} accessibilityRole="alert">
                Serie {n + 1}: registro no disponible en esta copia.
              </Text>
            )
          return (
            <View key={prescrita.id} testID={`serie-lista-${prescrita.id}`}>
              <FilaSerie
                numero={n + 1}
                etiqueta={ejercicio.nombre}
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
                    {
                      hecha: true,
                      omitida: undefined,
                      ...(real.valor.trim() === "" && {
                        valor: String(cantidadObjetivo(prescrita)),
                      }),
                      ...(real.peso.trim() === "" &&
                        mostrarPeso &&
                        pesoSugerido !== null && { peso: decimal(pesoSugerido) }),
                    },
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
      {modoRir === "cadaSerie" &&
        rirEnfocado &&
        typeof rirEnfocado.rir === "number" &&
        !inactivo && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Sin anotar el RIR de la serie ${ejercicio.series.findIndex((serie) => serie.id === rirEnfocado.serieId) + 1}`}
            onPress={() => cambiar(rirEnfocado.serieId, { rir: null })}
            style={s.enlace}
          >
            <Text style={s.resumen}>Sin anotar</Text>
          </Pressable>
        )}
      {modoRir === "alFinalizarEjercicio" &&
        pendientes.length === 0 &&
        ultimaHecha &&
        !inactivo && (
          <View testID="rir-final-lista" style={s.rirFinal}>
            <Text style={s.resumen}>RIR del ejercicio</Text>
            <ChipsRir
              etiqueta={`Repeticiones que te quedaban al terminar ${ejercicio.nombre}`}
              objetivo={ejercicio.rir?.min}
              valor={series.find((serie) => serie.serieId === ultimaHecha.id)?.rir ?? null}
              cambiar={(rir) => cambiar(ultimaHecha.id, { rir })}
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
    anterior: { width: 52 },
    valor: { flex: 1, minWidth: 52 },
    marca: { width: 44 },
    enlace: { minHeight: 44, alignSelf: "flex-end", justifyContent: "center" },
    rirFinal: { gap: 8 },
  }),
)
