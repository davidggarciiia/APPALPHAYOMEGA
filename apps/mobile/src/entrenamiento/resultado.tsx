import { Fragment, memo, useMemo, useState, type ReactNode } from "react"
import { StyleSheet, Text, View, useWindowDimensions } from "react-native"
import { Pulsable } from "../componentes/pulsable"
import { MiniaturaEjercicio } from "../catalogo-ejercicios/miniatura-ejercicio"
import type { Registro, ResultadoEntrenamiento, ValoresEjecutados } from "@alpha-omega/shared"
import type {
  EjercicioConDistancia,
  PrescripcionConDistancia,
  SerieConDistancia,
} from "./registro-modelo"
import { ejerciciosOrdenados, kg, resumenPrescrito } from "./sesion/modelo"
import { alto, espacio, radio, crearEstilos } from "../tema"

export { ConfirmacionSesion } from "./confirmacion-sesion"

export type ResultadoConDistancia = ResultadoEntrenamiento

/** «8 rep · 60 kg», «30 s» o «20 m · 32 kg»: cada cantidad en su unidad. */
export function valoresLegibles(serie: SerieConDistancia | ValoresEjecutados): string {
  const peso = serie.pesoKg === null ? "" : ` · ${kg(serie.pesoKg)}`
  switch (serie.tipoMedicion) {
    case "repeticiones":
      return `${serie.repeticiones} rep${peso}`
    case "tiempo":
      return `${serie.segundos} s${peso}`
    case "distancia":
      return `${serie.metros} m${peso}`
  }
}

/** La tabla conserva la unidad y el rango prescrito, con la carga delante. */
export function valoresDeFila(
  serie: SerieConDistancia | ValoresEjecutados | Registro["series"][number],
): string {
  let cantidad: string
  switch (serie.tipoMedicion) {
    case "repeticiones": {
      const maximo = "repeticionesMax" in serie ? serie.repeticionesMax : undefined
      cantidad =
        maximo !== undefined && maximo !== serie.repeticiones
          ? `${serie.repeticiones}–${maximo}`
          : String(serie.repeticiones ?? "—")
      break
    }
    case "tiempo":
      cantidad = `${serie.segundos ?? "—"} s`
      break
    case "distancia":
      cantidad = `${serie.metros ?? "—"} m`
      break
  }
  return serie.pesoKg === null
    ? `${cantidad}${serie.tipoMedicion === "repeticiones" ? " rep" : ""}`
    : `${kg(serie.pesoKg)} × ${cantidad}`
}

function cantidadDe(
  serie: SerieConDistancia | ValoresEjecutados | Registro["series"][number],
): number | null {
  switch (serie.tipoMedicion) {
    case "repeticiones":
      return serie.repeticiones
    case "tiempo":
      return serie.segundos
    case "distancia":
      return serie.metros
  }
}

export function PrescripcionVisible({
  prescripcion,
  resultado,
  registro,
  revision,
}: {
  prescripcion: PrescripcionConDistancia
  resultado?: ResultadoConDistancia
  /** Copia comprometida del envío pendiente; no equivale a un resultado del servidor. */
  registro?: Registro
  /** La revisión usa las mismas filas, con la prescripción delante y acciones por ejercicio. */
  revision?: {
    destacada?: { ejercicio: string; serie?: string; deBusqueda?: boolean }
    bloque?: (ejercicio: EjercicioConDistancia, tabla: ReactNode) => ReactNode
  }
}): React.JSX.Element {
  const estilos = useEstilos()
  const receta = resultado?.prescripcion ?? prescripcion
  const { width, fontScale } = useWindowDimensions()
  const compacta = width < 360
  const ejercicios = ejerciciosOrdenados(receta)
  const destacada = revision?.destacada
  const elegida = destacada && ejercicios.find((e) => e.id === destacada.ejercicio)
  // Reordenar por referencia conserva los borradores de comentarios y el orden del resto.
  const visibles = elegida
    ? [elegida, ...ejercicios.filter((e) => e.id !== elegida.id)]
    : ejercicios
  const reales = useMemo(
    () => new Map(resultado?.series.map((serie) => [serie.serieId, serie])),
    [resultado?.series],
  )
  const comprometidas = useMemo(
    () => new Map(!resultado ? registro?.series.map((serie) => [serie.serieId, serie]) : undefined),
    [resultado, registro?.series],
  )
  const notas = resultado ? resultado.notas : registro?.notas
  return (
    <View style={estilos.contenedor}>
      {visibles.map((e) => {
        const tabla = (
          <TablaDeSeries
            e={e}
            compacta={compacta}
            revision={!!revision}
            resumible={!!revision?.bloque}
            conDatos={!!(resultado || registro)}
            reales={reales}
            comprometidas={comprometidas}
            seleccion={elegida?.id === e.id ? destacada?.serie : undefined}
            deBusqueda={elegida?.id === e.id && destacada?.deBusqueda}
          />
        )
        if (revision?.bloque) return <Fragment key={e.id}>{revision.bloque(e, tabla)}</Fragment>
        return (
          <View key={e.id} style={estilos.ejercicio}>
            <View style={estilos.cabecera}>
              {width >= 360 && fontScale <= 1.3 && (
                <MiniaturaEjercicio nombre={e.nombre} compacta />
              )}
              <View style={estilos.textos}>
                <Text
                  style={[estilos.nombre, revision && estilos.nombreRevision]}
                  accessibilityRole="header"
                >
                  {e.nombre}
                </Text>
                {revision && <Text style={estilos.indicaciones}>{resumenPrescrito(e)}</Text>}
              </View>
            </View>
            {e.indicaciones && <Text style={estilos.indicaciones}>{e.indicaciones}</Text>}
            {tabla}
          </View>
        )
      })}
      {notas && !revision && (
        <View style={estilos.notas}>
          <Text style={estilos.nombre}>Notas del entrenamiento</Text>
          <Text style={estilos.texto}>{notas}</Text>
        </View>
      )}
    </View>
  )
}

/** Aislar las filas evita reconstruirlas al comentar o desplegar otra comparación. */
const TablaDeSeries = memo(function TablaDeSeries({
  e,
  compacta,
  revision,
  resumible,
  conDatos,
  reales,
  comprometidas,
  seleccion,
  deBusqueda,
}: {
  e: EjercicioConDistancia
  compacta: boolean
  revision: boolean
  resumible: boolean
  conDatos: boolean
  reales: ReadonlyMap<string, ResultadoConDistancia["series"][number]>
  comprometidas: ReadonlyMap<string, Registro["series"][number]>
  seleccion?: string
  deBusqueda?: boolean
}) {
  const estilos = useEstilos()
  const [mostrarTodas, verTodas] = useState(false)
  const plegar =
    resumible &&
    e.series.length > 6 &&
    !mostrarTodas &&
    (!seleccion || e.series.slice(0, 4).some((s) => s.id === seleccion))
  const series = plegar ? e.series.slice(0, 4) : e.series
  return (
    <>
      <View style={estilos.lista}>
        <View style={[estilos.columnas, compacta && estilos.estrecha]} accessible={false}>
          <Text
            style={[
              estilos.micro,
              estilos.numero,
              revision && estilos.numeroRevision,
              compacta && estilos.numeroEstrecho,
            ]}
          >
            {revision && !compacta ? "SERIE" : "Nº"}
          </Text>
          {revision && <Text style={[estilos.micro, estilos.objetivo]}>PRESCRITO</Text>}
          <Text style={[estilos.micro, estilos.hecho]}>HECHO</Text>
          {!revision && <Text style={[estilos.micro, estilos.objetivo]}>OBJETIVO</Text>}
          <Text style={[estilos.micro, estilos.rir]}>RIR</Text>
        </View>
        {series.map((s, n) => {
          const esMarca = seleccion === s.id
          const avisoMarca = deBusqueda ? ". Serie de la búsqueda" : ". Mejor serie de la sesión"
          const recibida = reales.get(s.id)
          const comprometida = comprometidas.get(s.id)
          const real = recibida ?? comprometida
          const omitida = real && !real.hecha && real.omitida
          const valores = recibida?.hecha
            ? recibida.valores
            : comprometida?.hecha
              ? comprometida
              : undefined
          const hecho = valores
            ? valoresDeFila(valores)
            : omitida
              ? "Omitida"
              : conDatos
                ? "Sin hacer"
                : "—"
          const objetivo = valoresDeFila(s)
          const rir = valores?.rir
          const rango = e.rir
            ? e.rir.min === e.rir.max
              ? String(e.rir.min)
              : `${e.rir.min}–${e.rir.max}`
            : null
          const etiquetaRir = `RIR ${rir === 5 ? "5 o más" : (rir ?? "sin registrar")}${rango ? `, objetivo ${rango}` : ""}`
          const cantidad = valores ? cantidadDe(valores) : null
          const minimo = cantidadDe(s)
          const bajo =
            valores &&
            (valores.tipoMedicion !== s.tipoMedicion ||
              (cantidad !== null && minimo !== null && cantidad < minimo) ||
              (rir != null && e.rir && rir < e.rir.min))
          const cumple = valores && !bajo && (!e.rir || rir != null)
          const delta =
            valores?.pesoKg != null && s.pesoKg !== null && valores.pesoKg > s.pesoKg
              ? valores.pesoKg - s.pesoKg
              : null
          return (
            <View
              key={s.id}
              accessible
              accessibilityRole="text"
              accessibilityLabel={`Serie ${n + 1}. Hecho: ${hecho}. Objetivo: ${objetivo}. ${etiquetaRir}${esMarca ? avisoMarca : ""}${revision && valores ? (bajo ? ". Por debajo del objetivo" : cumple ? ". Cumple el objetivo" : "") : ""}`}
              style={[
                estilos.renglon,
                compacta && estilos.estrecha,
                (revision ? cumple : real?.hecha) && estilos.filaHecha,
                revision && bajo && estilos.filaBaja,
                esMarca && estilos.seleccionada,
                omitida && estilos.omitida,
              ]}
            >
              <Text
                style={[
                  estilos.indicaciones,
                  estilos.numero,
                  revision && estilos.numeroRevision,
                  compacta && estilos.numeroEstrecho,
                ]}
              >
                {n + 1}
                {esMarca ? " ★" : ""}
              </Text>
              {revision && <Text style={[estilos.indicaciones, estilos.objetivo]}>{objetivo}</Text>}
              <View style={estilos.hecho}>
                <Text
                  style={[
                    estilos.valor,
                    compacta && estilos.valorEstrecho,
                    !real?.hecha && estilos.indicaciones,
                  ]}
                >
                  {hecho}
                </Text>
                {revision && delta !== null && (
                  <Text style={estilos.delta}>
                    +{String(Number(delta.toFixed(2))).replace(".", ",")}
                  </Text>
                )}
              </View>
              {!revision && (
                <Text style={[estilos.indicaciones, estilos.objetivo]}>{objetivo}</Text>
              )}
              <Text
                accessibilityLabel={etiquetaRir}
                style={[
                  estilos.valor,
                  estilos.rir,
                  rir != null && e.rir && rir < e.rir.min && estilos.aviso,
                ]}
              >
                {rir == null ? "—" : rir === 5 ? "5+" : rir}
              </Text>
            </View>
          )
        })}
      </View>

      {plegar && (
        <Pulsable
          accessibilityLabel={`Ver las ${e.series.length} series de ${e.nombre}`}
          onPress={() => verTodas(true)}
          style={estilos.verTodas}
        >
          <Text style={estilos.mas}>Ver las {e.series.length} series</Text>
        </Pulsable>
      )}
    </>
  )
})

const useEstilos = crearEstilos(({ tipo, tema }) =>
  StyleSheet.create({
    contenedor: { gap: espacio[24] },
    ejercicio: { gap: espacio[8] },
    cabecera: { flexDirection: "row", alignItems: "flex-start", gap: espacio[8] },
    textos: { flex: 1, minWidth: 0, gap: espacio[4] },
    nombre: { ...tipo.titulo, color: tema.texto, fontSize: 18, lineHeight: 22 },
    nombreRevision: { ...tipo.titulo },
    indicaciones: { ...tipo.secundario, ...tipo.cifras },
    lista: { gap: espacio[4] },
    verTodas: {
      minHeight: alto.tactil,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: radio.celda,
      backgroundColor: tema.superficie,
    },
    mas: { ...tipo.secundario, color: tema.acento, fontFamily: tema.fuenteSemi },
    columnas: {
      flexDirection: "row",
      gap: espacio[8],
      paddingHorizontal: espacio[8],
      paddingVertical: espacio[4],
    },
    micro: { ...tipo.micro, color: tema.textoTenue },
    renglon: {
      minHeight: alto.tactil,
      flexDirection: "row",
      alignItems: "center",
      gap: espacio[8],
      padding: espacio[8],
      borderRadius: radio.celda,
    },
    numero: { width: 22 },
    numeroRevision: { width: 44 },
    numeroEstrecho: { width: 28 },
    estrecha: { gap: 4 },
    valorEstrecho: { fontSize: 14 },
    hecho: { flex: 1, minWidth: 0 },
    objetivo: { flex: 1, minWidth: 0 },
    rir: { width: 32, textAlign: "center" },
    valor: { ...tipo.cuerpo, ...tipo.cifras, color: tema.texto, fontFamily: tema.fuenteBoton },
    filaHecha: { backgroundColor: tema.exitoFila },
    filaBaja: { backgroundColor: tema.acentoSuave },
    seleccionada: { borderWidth: 1, borderColor: tema.acento, padding: espacio[8] - 1 },
    delta: { ...tipo.secundario, ...tipo.cifras, color: tema.acento, fontSize: 12 },
    omitida: { backgroundColor: tema.superficie },
    aviso: { color: tema.aviso },
    notas: { gap: espacio[8] },
    texto: { ...tipo.cuerpo, color: tema.texto },
  }),
)
