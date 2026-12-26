import { Pressable, StyleSheet, Text, View } from "react-native"
import {
  PASOS_INICIALES,
  type BloqueValoracion,
  type DocumentoValoracion,
} from "@alpha-omega/shared"
import { crearEstilos } from "../tema"
import type { EdicionValoracion } from "./valoracion-modelo"

export type Paso = BloqueValoracion | "resumen"
export const TITULO_PASO: Record<Paso, string> = {
  fotos: "Fotos de partida",
  bioimpedancia: "Peso en báscula",
  medidas: "Perímetros",
  pliegues: "Plicómetro",
  pruebas: "Pruebas físicas",
  resumen: "Resumen de la visita",
}
const CORTO = ["Fotos", "Peso", "Cinta", "Pliegues", "Tests"]

/** Al volver, retomar el último bloque con datos o el siguiente si ya se revisó entero. */
export function retomar(doc: DocumentoValoracion): Paso {
  if (doc.conclusion || doc.notasInternas) return "resumen"
  if (doc.pruebas.some((r) => r.estado !== "pendiente")) return "pruebas"
  for (const bloque of ["pliegues", "medidas", "bioimpedancia"] as const) {
    const campos = doc.definiciones.corporales.filter((d) => d.bloque === bloque)
    const resultados = campos.map((d) => doc.corporales.find((r) => r.definicionId === d.id))
    if (resultados.some((r) => r && (r.estado !== "pendiente" || r.lecturas?.length))) {
      return resultados.every((r) => r && r.estado !== "pendiente")
        ? PASOS_INICIALES[PASOS_INICIALES.indexOf(bloque) + 1]!
        : bloque
    }
  }
  return "fotos"
}

export function PasosVisita({
  actual,
  ir,
  bloqueado,
  documento,
  edicion,
  fotos,
}: {
  actual: Paso
  ir: (paso: Paso) => void
  bloqueado: boolean
  documento: DocumentoValoracion
  edicion: EdicionValoracion
  fotos: number | null
}): React.JSX.Element {
  const s = useEstilos()
  const avance = PASOS_INICIALES.map((bloque, i) => {
    const campos = documento.definiciones.corporales
      .filter((d) => d.bloque === bloque)
      .map((d) => edicion.corporales[d.id])
    const pruebas = documento.definiciones.pruebas.map((d) => edicion.pruebas[d.id])
    const total = bloque === "fotos" ? 6 : bloque === "pruebas" ? pruebas.length : campos.length
    const hechos =
      bloque === "fotos"
        ? fotos
        : bloque === "pruebas"
          ? pruebas.filter((p) => p?.estado === "registrado").length
          : campos.filter((c) => c && !c.noRealizado && c.texto.trim()).length
    const omitidos =
      bloque === "pruebas"
        ? pruebas.filter((p) => p?.estado === "noRealizado").length
        : campos.filter((c) => c?.noRealizado).length
    return { bloque, i, total, hechos, omitidos }
  })
  return (
    <View style={s.grupo}>
      <View style={s.fila}>
        {avance.map(({ bloque, i, total, hechos, omitidos }) => (
          <Pressable
            key={bloque}
            accessibilityRole="button"
            accessibilityLabel={TITULO_PASO[bloque]}
            accessibilityState={{ selected: actual === bloque, disabled: bloqueado }}
            disabled={bloqueado}
            onPress={() => ir(bloque)}
            style={s.paso}
          >
            <View
              style={[
                s.rail,
                hechos !== null && hechos + omitidos === total && s.listo,
                actual === bloque && s.actual,
              ]}
            />
            <Text style={[s.texto, actual === bloque && s.activo]}>{CORTO[i]}</Text>
          </Pressable>
        ))}
      </View>
      <View style={s.fila}>
        <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={s.titulo}>
          {TITULO_PASO[actual]}
        </Text>
        {actual !== "resumen" && (
          <Text style={s.numero}>{"0" + (PASOS_INICIALES.indexOf(actual) + 1) + " / 05"}</Text>
        )}
      </View>
      {actual === "medidas" && (
        <Text style={s.ayuda}>Cinta métrica · Registra cada lado por separado en centímetros.</Text>
      )}
      {actual === "pliegues" && (
        <Text style={s.ayuda}>Lado derecho · Registra cada pliegue en milímetros.</Text>
      )}
      {actual === "resumen" && (
        <>
          {avance.map(({ bloque, hechos, total, omitidos }) => (
            <Pressable
              accessibilityRole="button"
              key={bloque}
              style={s.dato}
              disabled={bloqueado}
              onPress={() => ir(bloque)}
            >
              <Text style={s.nombre}>{TITULO_PASO[bloque]}</Text>
              <Text style={s.ayuda}>
                {hechos ?? "–"} de {total}
                {omitidos ? " · " + omitidos + " sin hacer" : ""} ›
              </Text>
            </Pressable>
          ))}
          <Text style={s.ayuda}>
            Toca un apartado para revisarlo. Los campos pendientes no se publican.
          </Text>
        </>
      )}
    </View>
  )
}
const useEstilos = crearEstilos(({ tipo, tema }) =>
  StyleSheet.create({
    grupo: { gap: 8 },
    fila: { flexDirection: "row", alignItems: "center", gap: 6 },
    paso: { flex: 1, minHeight: 44, gap: 8 },
    rail: { height: 4, backgroundColor: tema.bordeFuerte, borderRadius: 3 },
    listo: { backgroundColor: tema.exito },
    actual: { backgroundColor: tema.acento },
    texto: { ...tipo.secundario, fontSize: 12, textAlign: "center" },
    activo: { color: tema.acento, fontFamily: tema.fuenteBoton },
    titulo: { ...tipo.tituloPantalla, color: tema.texto, flex: 1 },
    numero: { ...tipo.fila, fontSize: 14, color: tema.acento },
    ayuda: { ...tipo.secundario },
    nombre: { ...tipo.cuerpo, color: tema.texto, flex: 1 },
    dato: {
      minHeight: 46,
      flexDirection: "row",
      alignItems: "center",
      borderBottomWidth: 1,
      borderColor: tema.borde,
      gap: 8,
    },
  }),
)
