import { memo, useCallback, useMemo, useState, type ReactNode } from "react"
import {
  FlatList,
  Keyboard,
  Platform,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native"
import type { EjercicioPrescrito, Molestia } from "@alpha-omega/shared"
import { cierreAlDesplazar } from "../../componentes/cierre-teclado"
import { buscarSesiones, indiceDeSesiones, marcaDeSesion, type Sesion } from "./buscar-sesiones"
import { fotoDeProgresion, MiniaturaProgresion } from "../../entrenamiento/miniatura-progresion"
import { Aparicion } from "../../componentes/aparicion"
import { Buscador } from "../../componentes/buscador"
import { Icono } from "../../componentes/iconos"
import { Pulsable } from "../../componentes/pulsable"
import { fechaLegible } from "../../entrenamiento/fechas"
import { espacio, radio, crearEstilos, useTema } from "../../tema"
import { calcularTarjeta } from "./calcular-tarjeta"

const claveSesion = (sesion: Sesion) => sesion.agenda.id
const mesCorto = new Intl.DateTimeFormat("es-ES", { month: "short", timeZone: "UTC" })
const nombreDia = new Intl.DateTimeFormat("es-ES", { weekday: "short", timeZone: "UTC" })

/** Historial local y virtualizado. Abrir la tarjeta sigue llevando al registro completo. */
export function SesionesDelCliente({
  resultados,
  molestias,
  abrir,
  cabecera,
}: {
  resultados: Sesion[]
  molestias: Molestia[]
  abrir: (sesionId: string, prescrito?: string) => void
  cabecera?: ReactNode
}): React.JSX.Element {
  const s = useEstilos()
  const [texto, cambiar] = useState("")
  const buscando = texto.trim() !== ""
  const abiertas = useMemo(
    () => new Set(molestias.filter((m) => m.estado === "abierta").map((m) => m.sesionId)),
    [molestias],
  )
  const indice = useMemo(
    () => (buscando ? indiceDeSesiones(resultados) : []),
    [buscando, resultados],
  )
  const busqueda = useMemo(
    () => (buscando ? buscarSesiones(indice, texto) : null),
    [texto, buscando, indice],
  )
  const sesiones = busqueda?.sesiones ?? resultados
  const pintar = useCallback(
    ({ item }: { item: Sesion }) => {
      const dato = busqueda?.coincidencias.get(item.agenda.id)
      return (
        <TarjetaSesion
          sesion={item}
          ejercicio={dato?.ejercicio}
          otras={dato?.otras ?? 0}
          molestia={abiertas.has(item.resultado.sesionId)}
          abrir={abrir}
        />
      )
    },
    [abiertas, abrir, busqueda],
  )
  const mostrarBusqueda = resultados.length >= 6 || texto !== ""
  return (
    <FlatList
      testID="historial-sesiones"
      data={sesiones}
      keyExtractor={claveSesion}
      renderItem={pintar}
      initialNumToRender={6}
      maxToRenderPerBatch={6}
      windowSize={5}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode={cierreAlDesplazar}
      contentContainerStyle={s.contenido}
      ListHeaderComponent={
        cabecera || mostrarBusqueda ? (
          <View style={s.cabecera}>
            {cabecera}
            {mostrarBusqueda && (
              <Buscador
                etiqueta="Buscar en sesiones"
                texto={texto}
                cambiar={cambiar}
                placeholder="Sesión, ejercicio o fecha"
                confirmar={Keyboard.dismiss}
                maximo={100}
              />
            )}
            {buscando && sesiones.length > 0 && (
              <Aparicion>
                <Text style={s.cuenta} accessibilityLiveRegion="polite">
                  {sesiones.length === 1 ? "1 sesión" : `${sesiones.length} sesiones`}
                </Text>
              </Aparicion>
            )}
          </View>
        ) : undefined
      }
      ListEmptyComponent={
        buscando ? (
          <Aparicion style={s.vacio}>
            <Text style={s.titulo} accessibilityLiveRegion="polite">
              Sin coincidencias
            </Text>
            <Text style={s.tenue}>Prueba con el nombre del ejercicio o una fecha como 23/12.</Text>
          </Aparicion>
        ) : (
          <Text style={s.tenue}>El cliente aún no ha enviado ninguna sesión.</Text>
        )
      }
    />
  )
}

const TarjetaSesion = memo(function TarjetaSesion({
  sesion,
  ejercicio,
  otras,
  molestia,
  abrir,
}: {
  sesion: Sesion
  ejercicio?: EjercicioPrescrito
  otras: number
  molestia: boolean
  abrir: (sesionId: string, prescrito?: string) => void
}): React.JSX.Element {
  const { tema } = useTema()
  const s = useEstilos()
  const { agenda, resultado } = sesion
  const { fontScale } = useWindowDimensions()
  const grande = fontScale > 1.3
  const fecha = new Date(`${agenda.fechaActual}T00:00:00Z`)
  const nombre = resultado.prescripcion.nombre
  const { resumen, series, bajas, fuera, omitidas, sube, completa, sinRir } = useMemo(
    () => calcularTarjeta(resultado),
    [resultado],
  )
  const etiquetas = [
    molestia ? "Molestia pendiente" : null,
    bajas ? `${bajas} ${bajas === 1 ? "serie con RIR bajo" : "series con RIR bajo"}` : null,
    fuera ? `${fuera} ${fuera === 1 ? "serie" : "series"} por debajo del objetivo` : null,
    omitidas ? `${omitidas} ${omitidas === 1 ? "serie omitida" : "series omitidas"}` : null,
    sinRir ? `${sinRir} ${sinRir === 1 ? "serie" : "series"} sin RIR` : null,
    sube ? "Cargas que suben" : null,
  ].filter((valor): valor is string => !!valor)
  const marca = ejercicio ? marcaDeSesion(sesion, ejercicio) : null
  const extra = otras ? ` +${otras}` : ""
  return (
    <Pulsable
      style={s.tarjeta}
      onPress={() => (ejercicio ? abrir(agenda.id, ejercicio.id) : abrir(agenda.id))}
      accessibilityLabel={
        Platform.OS === "web"
          ? undefined
          : [
              `${nombre} · ${fechaLegible(agenda.fechaActual)}`,
              resumen,
              ...etiquetas,
              ejercicio ? `${ejercicio.nombre}${extra}. ${marca}` : null,
            ]
              .filter(Boolean)
              .join(". ")
      }
    >
      <View style={s.fila}>
        {!grande && (
          <View style={s.fecha}>
            <Text style={s.dia}>{fecha.getUTCDate()}</Text>
            <Text style={s.mes}>{mesCorto.format(fecha).replace(".", "")}</Text>
          </View>
        )}
        <View style={s.datos}>
          <Text style={s.titulo}>{nombre}</Text>
          <View style={s.linea}>
            {completa && <Icono nombre="hecho" tamano={16} color={tema.exito} />}
            <Text style={[s.tenue, s.flex]}>
              {grande ? fechaLegible(agenda.fechaActual) : nombreDia.format(fecha).replace(".", "")}
              {resumen ? ` · ${resumen}` : ""}
            </Text>
          </View>
          {etiquetas.map((texto) => (
            <Text key={texto} style={texto === "Cargas que suben" ? s.carga : s.aviso}>
              {texto}
            </Text>
          ))}
          {series.length > 0 && (
            <View style={s.series}>
              {series.map((serie, n) => (
                <View
                  key={serie.id}
                  testID={`serie-resumen-${serie.id}`}
                  accessible
                  accessibilityLabel={`Serie ${n + 1}, ${serie.estado}`}
                  style={[
                    s.serie,
                    serie.estado === "hecha"
                      ? s.hecha
                      : serie.estado === "fuera de objetivo" || serie.estado === "sin RIR"
                        ? s.fuera
                        : s.omitida,
                  ]}
                />
              ))}
            </View>
          )}
        </View>
        <Icono nombre="adelante" color={tema.textoTenue} tamano={18} />
      </View>
      {ejercicio && (
        <View style={[s.fila, s.coincidencia]}>
          {!grande && (
            <MiniaturaProgresion
              nombre={ejercicio.nombre}
              foto={fotoDeProgresion(ejercicio.nombre)}
            />
          )}
          <View style={s.datos}>
            <Text style={s.ejercicio}>
              {ejercicio.nombre}
              {extra}
            </Text>
            <Text style={s.marca}>{marca}</Text>
          </View>
        </View>
      )}
    </Pulsable>
  )
})

const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    contenido: { gap: espacio[8] },
    cabecera: { gap: espacio[16], marginBottom: espacio[8] },
    vacio: { gap: 6, paddingVertical: 16 },
    tarjeta: {
      backgroundColor: tema.superficie,
      borderRadius: radio.tarjeta,
      paddingVertical: 15,
      paddingHorizontal: 14,
      gap: 12,
    },
    fila: { flexDirection: "row", gap: 12, alignItems: "center" },
    datos: { flex: 1, minWidth: 0, gap: 4 },
    flex: { flex: 1 },
    linea: { flexDirection: "row", gap: 5, alignItems: "center" },
    fecha: {
      minWidth: 46,
      paddingRight: 12,
      borderRightWidth: 1,
      borderRightColor: tema.borde,
      alignItems: "center",
      gap: 1,
    },
    dia: {
      fontFamily: tema.fuenteDeporte,
      color: tema.texto,
      fontSize: 28,
      lineHeight: 29,
      fontVariant: ["tabular-nums"],
    },
    mes: { ...tipo.micro, color: tema.textoSecundario, letterSpacing: 0.65 },
    cuenta: { ...tipo.micro, color: tema.textoSecundario },
    titulo: { ...tipo.fila, color: tema.texto },
    tenue: tipo.secundario,
    carga: { ...tipo.secundario, color: tema.acento },
    aviso: { ...tipo.secundario, fontFamily: tema.fuenteSemi, color: tema.aviso },
    coincidencia: { borderTopWidth: 1, borderTopColor: tema.borde, paddingTop: 12, gap: 10 },
    ejercicio: { ...tipo.cuerpo, color: tema.texto, fontFamily: tema.fuenteSemi },
    marca: { ...tipo.cifras, ...tipo.secundario, color: tema.acento, fontFamily: tema.fuenteSemi },
    series: { flexDirection: "row", flexWrap: "wrap", gap: espacio[4], marginTop: 4 },
    serie: { width: 14, height: 14, borderRadius: 4 },
    hecha: { backgroundColor: tema.exito },
    fuera: {
      borderStyle: "dashed",
      borderWidth: 1,
      borderColor: tema.aviso,
      backgroundColor: tema.acentoSuave,
    },
    omitida: { backgroundColor: tema.superficieAlta },
  }),
)
