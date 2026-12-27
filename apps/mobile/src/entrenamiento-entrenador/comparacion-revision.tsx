import { useState } from "react"
import { Platform, Pressable, StyleSheet, Text, View } from "react-native"
import { comparacionDeRevision, type ComparacionEjercicio } from "@alpha-omega/shared"
import { Icono } from "../componentes/iconos"
import type { ApiEntrenamiento } from "../entrenamiento/api"
import { kg } from "../entrenamiento/sesion/modelo"
import { ErrorDelServidor } from "../lib/http"
import { crearEstilos, useTema } from "../tema"

/** Las versiones anteriores de la API sólo ofrecen la lista de resultados. */
export async function leerComparacion(
  api: Pick<ApiEntrenamiento, "comparacion" | "resultados">,
  clienteId: string,
  sesionId: string,
  revision: number,
  signal: AbortSignal,
): Promise<ComparacionEjercicio[]> {
  if (signal.aborted) return []
  if (api.comparacion) {
    try {
      const datos = await api.comparacion(sesionId, signal)
      return !signal.aborted &&
        datos.sesionId === sesionId &&
        datos.revisionPrescripcion === revision
        ? datos.ejercicios
        : []
    } catch (error) {
      if (signal.aborted || !(error instanceof ErrorDelServidor) || error.codigo !== 404)
        throw error
    }
  }
  const { resultados } = await api.resultados(clienteId, 60, signal)
  if (signal.aborted) return []
  const datos = comparacionDeRevision(sesionId, resultados)
  return datos && datos.revisionPrescripcion === revision ? datos.ejercicios : []
}

type Marca = ComparacionEjercicio["marcas"][number]
const valor = (marca: Marca): string => kg(marca.pesoKg) + " × " + marca.repeticiones
const fechaCorta = new Intl.DateTimeFormat("es-ES", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
})

export function CompararSeries({
  nombre,
  datos,
}: {
  nombre: string
  datos: ComparacionEjercicio
}): React.JSX.Element | null {
  const [abierta, abrir] = useState(false)
  const { tema } = useTema()
  const s = useEstilos()
  const [actual, anterior] = datos.marcas
  if (!actual || !anterior) return null
  const etiqueta = datos.estado ?? "Comparar"
  const referencia = abierta ? "Mejor serie por sesión" : "Anterior · " + valor(anterior)
  return (
    <View style={s.grupo}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          Platform.OS === "web" ? undefined : `${etiqueta} en ${nombre}. ${referencia}`
        }
        accessibilityState={{ expanded: abierta }}
        accessibilityHint="Compara kilos, repeticiones y RIR con sesiones anteriores"
        onPress={() => abrir((v) => !v)}
        style={({ pressed }) => [s.resumen, pressed && s.pulsado]}
      >
        <Text
          style={[
            s.etiqueta,
            datos.estado === "Progresa" && s.sube,
            datos.estado === "Baja" && s.baja,
          ]}
        >
          {etiqueta}
        </Text>
        <Text style={s.anterior}>{referencia}</Text>
        <View aria-hidden style={abierta ? s.arriba : s.abajo}>
          <Icono nombre="adelante" tamano={15} color={tema.textoSecundario} />
        </View>
      </Pressable>
      {abierta && (
        <View style={s.tabla}>
          {datos.marcas.map((marca, indice) => {
            const fecha =
              fechaCorta.format(new Date(marca.fecha + "T00:00:00Z")) +
              (marca.fecha.slice(0, 4) === actual.fecha.slice(0, 4)
                ? ""
                : " " + marca.fecha.slice(0, 4))
            const esfuerzo = marca.rirFinal ?? marca.rir
            const etiquetaRir = marca.rirFinal != null ? "RIR final" : "RIR"
            const rir = esfuerzo === null ? "—" : esfuerzo === 5 ? "5+" : esfuerzo
            return (
              <View
                key={indice}
                style={s.fila}
                accessible
                accessibilityRole="text"
                accessibilityLabel={`${indice === 0 ? "Sesión revisada, " : ""}${fecha}, ${valor(marca)}, ${etiquetaRir} ${esfuerzo === null ? "sin registrar" : esfuerzo === 5 ? "5 o más" : esfuerzo}`}
              >
                <Text style={[s.fecha, indice === 0 && s.activa]}>{fecha}</Text>
                <Text style={[s.valor, indice === 0 && s.activa]}>{valor(marca)}</Text>
                <Text style={s.esfuerzo}>
                  {etiquetaRir} {rir}
                </Text>
              </View>
            )
          })}
        </View>
      )}
    </View>
  )
}

const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    grupo: { backgroundColor: tema.superficie, borderRadius: 12 },
    resumen: {
      flexDirection: "row",
      alignItems: "center",
      flexWrap: "wrap",
      paddingHorizontal: 10,
      paddingVertical: 8,
      gap: 8,
      minHeight: 44,
    },
    pulsado: { opacity: 0.72 },
    etiqueta: { fontFamily: tema.fuenteBoton, fontSize: 13, color: tema.texto },
    sube: { color: tema.exito },
    baja: { color: tema.aviso },
    anterior: {
      fontFamily: tema.fuenteTexto,
      fontSize: 13,
      color: tema.textoSecundario,
      flex: 1,
      minWidth: 96,
      textAlign: "right",
    },
    arriba: { transform: [{ rotate: "-90deg" }] },
    abajo: { transform: [{ rotate: "90deg" }] },
    tabla: { paddingHorizontal: 10, paddingBottom: 6 },
    fila: {
      flexDirection: "row",
      alignItems: "center",
      flexWrap: "wrap",
      gap: 6,
      paddingVertical: 10,
      borderTopWidth: 1,
      borderTopColor: tema.borde,
    },
    fecha: {
      ...tipo.cifras,
      color: tema.textoSecundario,
      fontFamily: tema.fuenteTexto,
      fontSize: 13,
      flex: 1,
      minWidth: 70,
    },
    valor: {
      ...tipo.cifras,
      color: tema.texto,
      fontFamily: tema.fuenteSemi,
      fontSize: 14,
      flex: 1.3,
      minWidth: 92,
      textAlign: "right",
    },
    esfuerzo: {
      ...tipo.cifras,
      color: tema.textoSecundario,
      fontFamily: tema.fuenteTexto,
      fontSize: 13,
      minWidth: 76,
      textAlign: "right",
    },
    activa: { color: tema.acento },
  }),
)
