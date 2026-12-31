import { useMemo } from "react"
import { Platform, StyleSheet, Text, View, useWindowDimensions } from "react-native"
import {
  compararSemanas,
  estadoDeProgresion,
  mejorSerieDeSesion,
  mejorSerieDeSemana,
  type EjercicioPrescrito,
  type ListadoResultados,
} from "@alpha-omega/shared"
import { rirLegible } from "../../entrenamiento/rir"
import { MiniaturaProgresion, fotoDeProgresion } from "../../entrenamiento/miniatura-progresion"
import { Cascada } from "../../componentes/entradas"
import { Icono } from "../../componentes/iconos"
import { Pulsable } from "../../componentes/pulsable"
import { lunesDeSemana, sumarDias } from "../../entrenamiento/fechas"
import { radio, crearEstilos, useTema } from "../../tema"
import { DeltaProgresion, EstadoProgresion } from "./lista-progresion"
import { indexarHistorial, serieLegible } from "./progresion-modelo"

type CargaDeFicha = {
  ejercicio: EjercicioPrescrito
  actual: ReturnType<typeof mejorSerieDeSesion>
  anterior: ReturnType<typeof mejorSerieDeSesion>
  estado: ReturnType<typeof estadoDeProgresion>
  comparacion: ReturnType<typeof compararSemanas>
}

export function cargasDeFicha(
  resultados: ListadoResultados["resultados"],
  lunes: string,
): CargaDeFicha[] {
  const ordenados = [...resultados]
    .filter((r) => !!r.resultado.enviadoEn)
    .sort((a, b) => a.agenda.fechaActual.localeCompare(b.agenda.fechaActual))
  const fin = sumarDias(lunes, 7)
  const actuales = ordenados.filter(
    (r) => r.agenda.fechaActual >= lunes && r.agenda.fechaActual < fin,
  )
  const fuentes = [
    ...actuales,
    ...[...ordenados].filter((r) => r.agenda.fechaActual < lunes).reverse(),
  ]
  const principales = fuentes.map((r) =>
    r.resultado.prescripcion.ejercicios.filter((e) => (e.seccion ?? "principal") === "principal"),
  )
  const vigentes = actuales.length ? principales.slice(0, actuales.length) : principales
  const compuestos = vigentes.some((lista) => lista.some((e) => e.compuesto))
  const candidatos = principales.flatMap((lista) =>
    compuestos ? lista.filter((e) => e.compuesto) : lista.slice(0, 1),
  )
  const unicos = new Map<string, EjercicioPrescrito>()
  for (const ejercicio of candidatos) {
    if (!unicos.has(ejercicio.ejercicioId)) unicos.set(ejercicio.ejercicioId, ejercicio)
    if (unicos.size === 4) break
  }
  const indice = indexarHistorial(
    resultados.filter((r) => r.agenda.fechaActual < fin),
    new Set(unicos.keys()),
  )
  return [...unicos.values()].map((ejercicio) => {
    const historial = indice.get(ejercicio.ejercicioId) ?? []
    const semanaAnterior = historial.find((s) => s.fecha < lunes && mejorSerieDeSesion(s.series))
    const anterior = semanaAnterior
      ? mejorSerieDeSemana(historial, lunesDeSemana(semanaAnterior.fecha))
      : null
    const actual = mejorSerieDeSemana(historial, lunes)
    return {
      ejercicio,
      actual,
      anterior,
      estado: actual ? estadoDeProgresion(historial) : null,
      comparacion: compararSemanas(actual, anterior),
    }
  })
}

export function CargasFicha({
  resultados,
  lunes,
  abrir,
}: {
  resultados: ListadoResultados["resultados"]
  lunes: string
  abrir: (id: string) => void
}): React.JSX.Element | null {
  const { tipo, tema } = useTema()
  const s = useEstilos()
  const { width, fontScale } = useWindowDimensions()
  const compacta = width < 377 || fontScale > 1.15
  const cargas = useMemo(
    () =>
      cargasDeFicha(resultados, lunes).map((carga) => ({
        ...carga,
        foto: fotoDeProgresion(carga.ejercicio.nombre),
      })),
    [resultados, lunes],
  )
  const conFotos = width >= 320 && fontScale <= 1.35 && cargas.some((c) => !!c.foto)
  if (!cargas.length) return null
  return (
    <Cascada orden={3} style={s.grupo}>
      <View style={s.leyenda}>
        <Text style={s.micro}>Mejor serie · kg × reps</Text>
        <Text style={s.tenue}>esta semana vs anterior</Text>
      </View>
      <View style={s.lista}>
        {cargas.map(({ ejercicio, actual, anterior, estado, comparacion, foto }, i) => (
          <Pulsable
            key={ejercicio.ejercicioId}
            accessibilityLabel={
              Platform.OS === "web"
                ? undefined
                : `${ejercicio.nombre}. ${estado ? `${estado}. ` : ""}${comparacion ? `${String(comparacion.diferenciaKg || comparacion.diferenciaRepeticiones).replace(".", ",")} ${comparacion.diferenciaKg ? "kg" : "reps"}. ` : ""}${actual ? `${serieLegible(actual)}. RIR ${rirLegible(actual.rir, "voz")}` : `Sin hacer${anterior ? `, antes ${serieLegible(anterior)}` : ""}`}`
            }
            style={[s.fila, i === 0 ? s.primera : s.separador, i === cargas.length - 1 && s.ultima]}
            onPress={() => abrir(ejercicio.ejercicioId)}
          >
            {conFotos && <MiniaturaProgresion nombre={ejercicio.nombre} foto={foto} />}
            <View style={s.flex}>
              <Text style={s.nombre}>{ejercicio.nombre}</Text>
              <Text style={[s.tenue, tipo.cifras]}>
                {actual
                  ? `${serieLegible(actual)} · RIR ${rirLegible(actual.rir)}`
                  : `Sin hacer${anterior ? ` · antes ${serieLegible(anterior)}` : ""}`}
              </Text>
              {compacta && actual && (comparacion || estado) && (
                <View style={s.enLinea}>
                  <DeltaProgresion comparacion={comparacion} />
                  <EstadoProgresion estado={estado} />
                </View>
              )}
            </View>
            {!compacta && actual && (
              <View style={s.derecha}>
                <DeltaProgresion comparacion={comparacion} />
                <EstadoProgresion estado={estado} />
              </View>
            )}
            <Icono nombre="adelante" color={tema.textoTenue} tamano={18} />
          </Pulsable>
        ))}
      </View>
    </Cascada>
  )
}
const useEstilos = crearEstilos(({ tipo, tema }) =>
  StyleSheet.create({
    grupo: { gap: 12 },
    leyenda: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: 4 },
    micro: { ...tipo.micro, color: tema.textoTenue },
    tenue: tipo.secundario,
    lista: { backgroundColor: tema.superficie, borderRadius: radio.tarjeta, overflow: "hidden" },
    fila: { minHeight: 72, flexDirection: "row", alignItems: "center", padding: 12, gap: 8 },
    enLinea: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 6 },
    primera: { borderTopLeftRadius: radio.tarjeta, borderTopRightRadius: radio.tarjeta },
    ultima: { borderBottomLeftRadius: radio.tarjeta, borderBottomRightRadius: radio.tarjeta },
    separador: { borderTopWidth: 1, borderTopColor: tema.borde },
    flex: { flex: 1, minWidth: 0, gap: 4 },
    nombre: { ...tipo.cuerpo, fontFamily: tema.fuenteBoton, color: tema.texto },
    derecha: { alignItems: "flex-end", gap: 4 },
  }),
)
