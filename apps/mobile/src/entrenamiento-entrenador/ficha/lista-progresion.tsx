import { useMemo, useState } from "react"
import { Image, Platform, StyleSheet, Text, View, useWindowDimensions } from "react-native"
import {
  compararSemanas,
  estadoDeProgresion,
  mejorSerieDeSesion,
  type ComparacionSemanal,
  type EstadoDeProgresion,
  type ListadoResultados,
  type ProgresionFuerza,
} from "@alpha-omega/shared"
import { Icono } from "../../componentes/iconos"
import { Campo, BotonEnlace } from "../../componentes/formulario"
import { normalizar } from "../../lib/busqueda"
import { fotoDeMaterial } from "../../catalogo-ejercicios/fotos-material"
import { imagenDeEjercicio } from "../../entrenamiento/sesion/imagenes-ejercicio"
import { Pulsable } from "../../componentes/pulsable"
import { radio, crearEstilos, useTema } from "../../tema"
import {
  conRirDelHistorial,
  decimal,
  historialDelEjercicio,
  serieLegible,
  semanasDeFuerza,
} from "./progresion-modelo"

function textoDelta(comparacion: ComparacionSemanal, estimado = false): string {
  const valor = estimado
    ? comparacion.diferencia1RM
    : comparacion.diferenciaKg || comparacion.diferenciaRepeticiones
  const unidad =
    estimado || comparacion.diferenciaKg !== 0 ? "kg" : Math.abs(valor) === 1 ? "rep" : "reps"
  return valor === 0 ? "Igual" : `${valor > 0 ? "+" : "−"}${decimal(Math.abs(valor))} ${unidad}`
}

export function EstadoProgresion({
  estado,
}: {
  estado: EstadoDeProgresion | null
}): React.JSX.Element | null {
  const s = useEstilos()
  if (!estado) return null
  return (
    <Text style={[s.estado, estado === "Progresa" && s.progresa, estado === "Baja" && s.baja]}>
      {estado}
    </Text>
  )
}

export function DeltaProgresion({
  comparacion,
  estimado = false,
}: {
  comparacion: ComparacionSemanal | null
  estimado?: boolean
}): React.JSX.Element | null {
  const { tema } = useTema()
  const s = useEstilos()
  if (!comparacion) return null
  const valor = estimado
    ? comparacion.diferencia1RM
    : comparacion.diferenciaKg || comparacion.diferenciaRepeticiones
  const texto = textoDelta(comparacion, estimado)
  const color = valor > 0 ? tema.exito : valor < 0 ? tema.aviso : tema.textoSecundario
  return (
    <View style={s.delta}>
      {valor !== 0 && (
        <View style={{ transform: [{ rotate: valor > 0 ? "-90deg" : "90deg" }] }}>
          <Icono nombre="adelante" tamano={16} color={color} />
        </View>
      )}
      <Text style={[s.cifra, { color }]}>{texto}</Text>
    </View>
  )
}

const TRAMO = 12

/** El catálogo histórico puede tener cientos de variantes. Indexa las sesiones en una pasada. */
function indiceDeEjercicios(
  ejercicios: ProgresionFuerza["ejercicios"],
  resultados: ListadoResultados["resultados"],
) {
  const puntos = new Map(ejercicios.map((e) => [e.ejercicioId, e.puntos]))
  const nombres = new Map(ejercicios.map((e) => [e.ejercicioId, e.nombre]))
  const sesiones = new Map<string, ListadoResultados["resultados"]>()
  const prescritos = new Set<string>()
  for (const entrada of resultados) {
    const hechas = new Set(entrada.resultado.series.filter((s) => s.hecha).map((s) => s.serieId))
    for (const e of entrada.resultado.prescripcion.ejercicios) {
      const id = e.ejercicioId
      prescritos.add(id)
      if ((e.seccion ?? "principal") !== "principal") continue
      const lista = sesiones.get(id) ?? []
      if (lista.at(-1) !== entrada) lista.push(entrada)
      sesiones.set(id, lista)
      if (!nombres.has(id) && e.series.some((s) => hechas.has(s.id))) nombres.set(id, e.nombre)
    }
  }
  return [...nombres]
    .filter(([id]) => !prescritos.has(id) || sesiones.has(id))
    .sort((a, b) => a[1].localeCompare(b[1], "es"))
    .map(([id, nombre]) => ({
      id,
      nombre,
      clave: normalizar(nombre),
      foto: imagenDeEjercicio(nombre, true) ?? fotoDeMaterial(nombre, true),
      puntos: puntos.get(id) ?? [],
      sesiones: sesiones.get(id) ?? [],
    }))
}

export function ListaProgresion({
  ejercicios,
  resultados,
  abrir,
}: {
  ejercicios: ProgresionFuerza["ejercicios"]
  resultados: ListadoResultados["resultados"]
  abrir: (ejercicioId: string) => void
}): React.JSX.Element {
  const { tema } = useTema()
  const s = useEstilos()
  const { width, fontScale = 1 } = useWindowDimensions()
  const [texto, buscar] = useState("")
  const [limite, ampliar] = useState(TRAMO)
  const indice = useMemo(() => indiceDeEjercicios(ejercicios, resultados), [ejercicios, resultados])
  if (!indice.length) return <Text style={s.tenue}>Aún sin ejercicios con historial.</Text>
  const terminos = normalizar(texto).trim().split(/\s+/).filter(Boolean)
  const visibles = terminos.length
    ? indice.filter((e) => terminos.every((t) => e.clave.includes(t)))
    : indice
  const conFotos = width >= 360 && fontScale <= 1.2 && indice.some((e) => !!e.foto)
  return (
    <View style={s.grupo}>
      <Text style={s.micro}>Ejercicios con historial</Text>
      {indice.length > 6 && (
        <Campo
          etiqueta="Buscar ejercicio"
          soloPlaceholder
          value={texto}
          onChangeText={(valor) => {
            buscar(valor)
            ampliar(TRAMO)
          }}
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="search"
        />
      )}
      {!visibles.length && (
        <Text style={s.tenue} accessibilityLiveRegion="polite">
          No hay ejercicios con ese nombre.
        </Text>
      )}
      <View style={s.lista}>
        {visibles.slice(0, limite).map(({ id, nombre, foto, puntos, sesiones }, i) => {
          const historial = historialDelEjercicio(sesiones, id)
          const semanas = semanasDeFuerza(puntos, historial)
          const estado = estadoDeProgresion(historial)
          const mejor =
            conRirDelHistorial(semanas.at(-1), historial) ??
            mejorSerieDeSesion(historial[0]?.series ?? [])
          const comparacion = compararSemanas(
            semanas.at(-1)?.serie ?? null,
            semanas.at(-2)?.serie ?? null,
          )
          const resumen = mejor
            ? `${serieLegible(mejor)} · ${mejor.rir == null ? "RIR —" : `RIR ${mejor.rir}`}`
            : "Ver sesiones"
          return (
            <Pulsable
              key={id}
              style={[s.fila, i > 0 && s.separador]}
              accessibilityHint="Abre el historial de este ejercicio"
              accessibilityLabel={
                Platform.OS === "web"
                  ? undefined
                  : `${nombre}, ${resumen}${comparacion ? `, ${textoDelta(comparacion)}` : ""}${estado ? `, ${estado}` : ""}`
              }
              onPress={() => abrir(id)}
            >
              {conFotos && (
                <View style={s.miniatura} aria-hidden>
                  {foto ? (
                    <Image source={foto} style={s.imagen} accessible={false} resizeMode="cover" />
                  ) : (
                    <Text style={s.inicial}>
                      {nombre.trim().slice(0, 1).toLocaleUpperCase("es")}
                    </Text>
                  )}
                </View>
              )}
              <View style={s.flex}>
                <Text style={s.nombre}>{nombre}</Text>
                <Text style={s.tenue}>{resumen}</Text>
              </View>
              <View style={s.derecha}>
                <DeltaProgresion comparacion={comparacion} />
                <EstadoProgresion estado={estado} />
              </View>
              <Icono nombre="adelante" color={tema.textoTenue} tamano={18} />
            </Pulsable>
          )
        })}
      </View>
      {visibles.length > limite && (
        <BotonEnlace
          texto={`Ver más ejercicios · ${visibles.length - limite} restantes`}
          onPress={() => ampliar((n) => n + TRAMO)}
        />
      )}
    </View>
  )
}

const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    grupo: { gap: 12 },
    lista: { backgroundColor: tema.superficie, borderRadius: radio.tarjeta, overflow: "hidden" },
    miniatura: {
      width: 48,
      height: 50,
      backgroundColor: tema.superficieAlta,
      borderRadius: 9,
      overflow: "hidden",
      alignItems: "center",
      justifyContent: "center",
      marginRight: 3,
    },
    imagen: { width: "100%", height: "100%" },
    inicial: { color: tema.textoTenue, fontFamily: tema.fuenteBoton, fontSize: 18 },
    fila: { minHeight: 68, padding: 12, flexDirection: "row", alignItems: "center", gap: 8 },
    separador: { borderTopWidth: 1, borderTopColor: tema.borde },
    flex: { flex: 1, gap: 4 },
    nombre: { ...tipo.cuerpo, fontFamily: tema.fuenteBoton, color: tema.texto },
    tenue: tipo.secundario,
    micro: { ...tipo.micro, color: tema.textoTenue },
    derecha: { alignItems: "flex-end", gap: 4 },
    delta: { flexDirection: "row", alignItems: "center", gap: 4 },
    cifra: { ...tipo.secundario, ...tipo.cifras },
    estado: {
      ...tipo.secundario,
      color: tema.textoSecundario,
      backgroundColor: tema.superficieAlta,
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: radio.celda,
    },
    progresa: { color: tema.exito, backgroundColor: tema.exitoSuave },
    baja: { color: tema.aviso, backgroundColor: tema.acentoSuave },
  }),
)
