import { useCallback, useMemo, useState } from "react"
import { useFocusEffect } from "expo-router"
import { Platform, StyleSheet, Text, View, useWindowDimensions } from "react-native"
import { estadoDeProgresion } from "@alpha-omega/shared"
import { AvisoDeError, BotonSecundario } from "../../componentes/formulario"
import { Esqueleto, GrupoEsqueletos } from "../../componentes/esqueleto"
import { Pulsable } from "../../componentes/pulsable"
import { fechaLegible } from "../../entrenamiento/fechas"
import { BotonAtras, Enlace } from "../../entrenamiento/sesion/controles"
import { faltaDe, type Falta } from "../../lib/errores"
import {
  accesoRetirado,
  leerProgresion,
  type ProgresionLeida,
  type FuentesDeEjercicio,
} from "./leer-progresion"
import { MarcaSemanal } from "./marca-semanal"
import { MiniaturaProgresion, fotoDeProgresion } from "../../entrenamiento/miniatura-progresion"
import { rirLegible } from "../../entrenamiento/rir"
import { Aparicion } from "../../componentes/aparicion"
import { alto, radio, crearEstilos } from "../../tema"
import { EstadoProgresion } from "./lista-progresion"
import {
  prescritoDeSesion,
  pautaDelEjercicio,
  serieLegible,
  semanasDeFuerza,
  type SesionDelEjercicio,
} from "./progresion-modelo"

type Propiedades = FuentesDeEjercicio & {
  volver: () => void
  ajustar: (ejercicioId: string) => void
  abrirSesion: (sesionId: string, nombre: string, prescrito: string) => void
}
const NINGUNA: SesionDelEjercicio[] = []
export function ProgresionEjercicio(props: Propiedades): React.JSX.Element {
  return <ProgresionActual key={`${props.clienteId}:${props.ejercicioId}`} {...props} />
}

function ProgresionActual({
  clienteId,
  ejercicioId,
  api,
  seguimiento,
  leerFicha,
  volver,
  ajustar,
  abrirSesion,
}: Propiedades): React.JSX.Element {
  const s = useEstilos()
  const [datos, setDatos] = useState<ProgresionLeida | null>(null)
  const [error, setError] = useState<Falta | null>(null)
  const [actualizando, actualizar] = useState(true)
  const [intento, setIntento] = useState(0)
  const [limite, setLimite] = useState(4)
  useFocusEffect(
    useCallback(() => {
      const control = new AbortController()
      const { signal } = control
      setError(null)
      actualizar(true)
      const fallo = (causa: unknown) => {
        if (signal.aborted) return
        const mensaje = faltaDe(causa, "No se pudo cargar la progresión del ejercicio.")
        if (accesoRetirado(causa)) {
          control.abort()
          setDatos(null)
          setError({ ...mensaje, reintentable: false })
        } else setError(mensaje)
        actualizar(false)
      }
      void leerProgresion(
        { clienteId, ejercicioId, api, seguimiento, leerFicha },
        signal,
        fallo,
      ).then((lectura) => {
        if (signal.aborted) return
        setDatos(lectura)
        actualizar(false)
      }, fallo)
      return () => control.abort()
    }, [clienteId, ejercicioId, api, seguimiento, leerFicha, intento]),
  )
  const historial = datos?.historial ?? NINGUNA
  const fuerza = datos?.fuerza
  const semanas = useMemo(
    () => semanasDeFuerza(fuerza?.puntos ?? [], historial),
    [fuerza, historial],
  )
  const ejercicio = historial[0]?.ejercicio
  const etiqueta = fuerza?.nombre ?? ejercicio?.nombre ?? "Ejercicio"
  const estado = useMemo(() => estadoDeProgresion(historial), [historial])
  const foto = useMemo(() => fotoDeProgresion(etiqueta), [etiqueta])
  const nombre = datos?.nombre ?? ""
  const doble =
    ejercicio &&
    ejercicio.tipoCarga !== "sinCarga" &&
    !ejercicio.calibrar &&
    ejercicio.rir &&
    ejercicio.series.every((s) => s.tipoMedicion === "repeticiones")
  const tope = ejercicio?.series.map((s) =>
    s.tipoMedicion === "repeticiones" ? (s.repeticionesMax ?? s.repeticiones) : null,
  )
  const mismoTope = tope?.length && new Set(tope).size === 1
  return (
    <View style={s.contenido}>
      <View style={s.barra}>
        <BotonAtras etiqueta="Volver a la ficha" onPress={volver} />
        <Text style={[s.tenue, { flex: 1 }]}>{nombre}</Text>
      </View>
      {error && (
        <View style={s.grupo}>
          <AvisoDeError mensaje={error.texto} />
          {error.reintentable && (
            <BotonSecundario texto="Reintentar" onPress={() => setIntento((n) => n + 1)} />
          )}
        </View>
      )}
      {!datos ? (
        !error && (
          <View
            accessible
            accessibilityLabel="Cargando progresión del ejercicio"
            accessibilityState={{ busy: true }}
          >
            <GrupoEsqueletos>
              <Esqueleto ancho="75%" alto={38} />
              <Esqueleto alto={260} />
              <Esqueleto alto={156} />
            </GrupoEsqueletos>
          </View>
        )
      ) : (
        <Aparicion style={s.contenido}>
          <View style={s.identidad}>
            {foto && <MiniaturaProgresion nombre={etiqueta} foto={foto} />}
            <View style={s.flex}>
              <Text style={s.titulo} accessibilityRole="header">
                {etiqueta.toLocaleUpperCase("es")}
              </Text>
              {(estado || doble) && (
                <View style={s.insignias}>
                  <EstadoProgresion estado={estado} />
                  {doble && <Text style={s.insignia}>Doble progresión</Text>}
                </View>
              )}
            </View>
          </View>
          {semanas.length > 0 && (
            <MarcaSemanal nombre={etiqueta} semanas={semanas} historial={historial} />
          )}
          {ejercicio && (
            <View style={s.tarjeta}>
              <View style={s.fila}>
                <View style={s.flex}>
                  <Text style={s.tenue}>Última pauta registrada</Text>
                  <Text style={s.texto}>{pautaDelEjercicio(ejercicio)}</Text>
                </View>
                {!error && !actualizando && (
                  <Enlace
                    texto="Ajustar"
                    etiqueta="Ajustar RIR pedido"
                    onPress={() => ajustar(ejercicioId)}
                  />
                )}
              </View>
              {doble && mismoTope ? (
                <Text style={s.tope}>
                  Tope de {tope[0]} reps con RIR {ejercicio.rir?.min} en todas las series.
                </Text>
              ) : null}
            </View>
          )}
          <View style={s.grupo}>
            {historial.length > 0 ? (
              <>
                <Text style={s.micro}>Últimas sesiones</Text>
                {historial.slice(0, limite).map((sesion) => (
                  <SesionProgresion
                    key={sesion.sesionId}
                    sesion={sesion}
                    abrir={() => abrirSesion(sesion.sesionId, nombre, prescritoDeSesion(sesion))}
                  />
                ))}
                {limite < historial.length && (
                  <Enlace
                    texto="Ver más"
                    etiqueta="Ver más sesiones"
                    onPress={() => setLimite((n) => n + 10)}
                  />
                )}
              </>
            ) : (
              <Text style={s.tenue}>Aún sin sesiones de este ejercicio.</Text>
            )}
          </View>
        </Aparicion>
      )}
    </View>
  )
}

function SesionProgresion({
  sesion,
  abrir,
}: {
  sesion: SesionDelEjercicio
  abrir: () => void
}): React.JSX.Element {
  const s = useEstilos()
  const { fontScale } = useWindowDimensions()
  const partes = sesion.partes ?? [{ ejercicio: sesion.ejercicio, series: sesion.series }]
  const varias = partes.length > 1
  const etiqueta = partes
    .map(({ ejercicio, series }, indice) => {
      const resumen = series
        .map(
          (serie, i) =>
            `Serie ${i + 1}, ${serieLegible(serie)}${serie.hecha ? `, RIR ${rirLegible(serie.rir, "voz")}` : ""}`,
        )
        .join(". ")
      return (
        (varias ? "Bloque " + (indice + 1) + ". " : "") +
        pautaDelEjercicio(ejercicio) +
        ". " +
        resumen
      )
    })
    .join(". ")
  return (
    <Pulsable
      testID="sesion-progresion"
      style={s.sesion}
      accessibilityHint="Abrir sesión"
      accessibilityLabel={
        Platform.OS === "web"
          ? undefined
          : `${fechaLegible(sesion.fecha)}, ${etiqueta}. Abrir sesión`
      }
      onPress={abrir}
    >
      <View style={s.cabeceraSesion}>
        <Text style={s.texto}>{fechaLegible(sesion.fecha)}</Text>
        {!varias && <Text style={s.tenue}>{pautaDelEjercicio(sesion.ejercicio)}</Text>}
      </View>
      {partes.map(({ ejercicio, series }, parte) => (
        <View key={ejercicio.id} style={s.parte}>
          {varias && (
            <Text style={s.tenue}>
              Bloque {parte + 1} · {pautaDelEjercicio(ejercicio)}
            </Text>
          )}
          <View style={s.series}>
            {series.map((serie, i) => (
              <View
                key={serie.serieId}
                style={[
                  s.serie,
                  !serie.hecha && { opacity: 0.5 },
                  {
                    flexBasis: fontScale > 1.3 ? "45%" : `${100 / Math.min(series.length, 4) - 3}%`,
                  },
                ]}
                accessible
                accessibilityLabel={
                  Platform.OS === "web"
                    ? undefined
                    : `Serie ${i + 1}, ${serieLegible(serie)}${serie.hecha ? `, RIR ${rirLegible(serie.rir, "voz")}` : ""}`
                }
              >
                <Text style={[s.valor, !serie.hecha && s.tenue]}>{serieLegible(serie)}</Text>
                {serie.hecha && (
                  <Text
                    style={[
                      s.tenue,
                      serie.rir != null &&
                      sesion.rirPorSerie[serie.serieId] &&
                      serie.rir < sesion.rirPorSerie[serie.serieId]!.min
                        ? s.aviso
                        : null,
                    ]}
                  >
                    RIR {rirLegible(serie.rir)}
                  </Text>
                )}
              </View>
            ))}
          </View>
        </View>
      ))}
    </Pulsable>
  )
}

const useEstilos = crearEstilos(({ tipo, tema }) =>
  StyleSheet.create({
    contenido: { gap: 18 },
    identidad: { flexDirection: "row", alignItems: "center", gap: 10 },
    grupo: { gap: 12 },
    barra: { minHeight: alto.barraSuperior, flexDirection: "row", alignItems: "center", gap: 12 },
    titulo: { ...tipo.tituloPantalla, fontSize: 29, lineHeight: 34, color: tema.texto },
    tenue: tipo.secundario,
    texto: { ...tipo.cuerpo, color: tema.texto, ...tipo.cifras },
    micro: { ...tipo.micro, color: tema.textoTenue },
    insignias: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    insignia: {
      ...tipo.secundario,
      backgroundColor: tema.superficieAlta,
      padding: 8,
      borderRadius: radio.celda,
    },
    tope: { ...tipo.secundario, paddingBottom: 14 },
    tarjeta: {
      backgroundColor: tema.superficie,
      borderRadius: radio.tarjeta,
      paddingHorizontal: 16,
    },
    fila: {
      minHeight: 64,
      paddingVertical: 12,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 12,
    },
    flex: { flex: 1, minWidth: 0, gap: 5 },
    sesion: { backgroundColor: tema.superficie, borderRadius: radio.tarjeta, padding: 16, gap: 16 },
    cabeceraSesion: { gap: 4 },
    parte: { gap: 8 },
    series: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    serie: { gap: 4, minHeight: 44 },
    valor: {
      ...tipo.cuerpo,
      fontSize: 14,
      fontFamily: tema.fuenteBoton,
      color: tema.texto,
      ...tipo.cifras,
    },
    aviso: { color: tema.aviso },
  }),
)
