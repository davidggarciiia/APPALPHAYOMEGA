import type {
  ConfiguracionSeguimiento,
  Evolucion,
  Medida,
  PruebaFisica,
  ProgresionFuerza,
} from "@alpha-omega/shared"
import { fechaCorta } from "../entrenamiento/plan/modelo"
import type { Datos } from "./use-datos-progreso"
import { sentidoPeso } from "./resumen-progreso"
import { resumenDeSemana, miles, suenoLegible } from "./modelo"
import type { Comparativa } from "./tarjetas-progreso"
import type { FechasComposicion } from "./fechas-composicion"

/** Un registro que el propio cliente puede borrar desde el historial. */
export type RegistroBorrable = { tipo: "medida" | "prueba"; id: string; resumen: string }
type LineaHistorial = { texto: string; borrar?: RegistroBorrable }
export type Marca = ProgresionFuerza["ejercicios"][number]
export type Fuerza = { puntos: Marca["puntos"]; mejor: number }
export type Detalle = {
  fuerza?: Fuerza
  titulo: string
  descripcionGrafica?: string
  puntos?: { fecha: string; valor: number }[]
  /** Unidad de los puntos: rotula el eje y la descripción accesible de la gráfica. */
  unidad?: string
  historial?: Historial
  serie?: Evolucion["series"][number]
  fotos?: boolean
  valoraciones?: boolean
}
export type Fila = {
  clave: string
  nombre: string
  texto: string
  detalle?: () => Detalle
  comparativa?: Comparativa
  pesoDestacado?: boolean
  fotosCompactas?: boolean
  fechaActual?: string
}
export type Seccion = {
  titulo: string
  data: Fila[]
  fechas?: FechasComposicion[]
  marcas?: Marca[]
}

export type Apunte = { indice: number; fecha: string }
export type Historial = { recientes: Apunte[]; linea: (indice: number) => LineaHistorial }

/** La gráfica conserva el orden cronológico. Solo se da formato a las filas visibles. */
function historialDe<T extends { fecha: string }>(
  datos: T[],
  describir: (a: T) => LineaHistorial,
): Historial {
  return {
    recientes: datos.map(({ fecha }, indice) => ({ fecha, indice })).reverse(),
    linea: (indice) => describir(datos[indice]!),
  }
}

export function posicionEnTarjeta(
  filas: Fila[],
  indice: number,
): "unica" | "primera" | "intermedia" | "ultima" {
  const anterior = filas[indice - 1]?.comparativa
  const siguiente = filas[indice + 1]?.comparativa
  if (!anterior) return siguiente ? "primera" : "unica"
  return siguiente ? "intermedia" : "ultima"
}

const numero = (n: number): string => String(Number(n.toPrecision(12))).replace(".", ",")
const delta = (n: number | null, unidad: string): string =>
  n === null ? "" : ` · ${n > 0 ? "+" : n < 0 ? "−" : ""}${numero(Math.abs(n))} ${unidad}`
const fechaOrden = (
  a: { fecha: string; creadoEn: string; id: string },
  b: { fecha: string; creadoEn: string; id: string },
): number =>
  a.fecha.localeCompare(b.fecha) || a.creadoEn.localeCompare(b.creadoEn) || a.id.localeCompare(b.id)

/** «30 oct 2026»: entre registros pasan meses, así que el año cuenta. */
export const fechaLarga = (fecha: string): string => `${fechaCorta(fecha)} ${fecha.slice(0, 4)}`

/** Todo lo que lleva una medida: borrarla quita todos sus datos, no solo el que se ve. */
function resumenMedida(m: Medida): string {
  const partes = [
    m.pesoKg !== null && `peso ${numero(m.pesoKg)} kg`,
    m.cinturaCm !== null && `cintura ${numero(m.cinturaCm)} cm`,
    m.grasaPct !== null && `grasa ${numero(m.grasaPct)} %`,
    m.alturaCm !== null && `altura ${m.alturaCm} cm`,
  ].filter((parte) => parte !== false)
  return `Medida del ${fechaLarga(m.fecha)}: ${partes.join(", ")}`
}

export const textoObjetivo = (
  objetivo: NonNullable<ConfiguracionSeguimiento["objetivoPeso"]>,
): string => {
  const base =
    objetivo.direccion === "bajar"
      ? "Bajar de peso"
      : objetivo.direccion === "subir"
        ? "Subir de peso"
        : "Mantener tu peso"
  return objetivo.rangoKg
    ? `${base} · entre ${numero(objetivo.rangoKg.minimo)} y ${numero(objetivo.rangoKg.maximo)} kg`
    : base
}

export function rirAnotado(rir: number | null | undefined): string {
  return rir == null ? "" : ` · RIR ${rir === 5 ? "5+" : rir}`
}

/** Una fila solo se calcula al entrar en la ventana visible. La curva completa
 * y los textos de cada sesión se preparan al consultar una única marca. */
export function filaDeMarca(e: Marca): Fila {
  const puntos = [...e.puntos].sort((a, b) => a.fecha.localeCompare(b.fecha))
  const primero = puntos[0]!
  const mejor = puntos.reduce((a, b) =>
    b.pesoKg > a.pesoKg || (b.pesoKg === a.pesoKg && b.repeticiones > a.repeticiones) ? b : a,
  )
  const clave = `fuerza-${e.ejercicioId}`
  return {
    clave,
    nombre: e.nombre,
    texto: `${numero(mejor.pesoKg)} kg × ${mejor.repeticiones}${puntos.length > 1 ? delta(mejor.pesoKg - primero.pesoKg, "kg") : ""} · primer registro disponible`,
    comparativa: {
      id: clave,
      nombre: e.nombre,
      inicial: puntos.length > 1 ? primero.pesoKg : null,
      actual: mejor.pesoKg,
      unidad: "kg",
      repeticionesInicial: puntos.length > 1 ? primero.repeticiones : null,
      repeticionesActual: mejor.repeticiones,
      representacion: "tramo",
      descripcion: "primer registro disponible",
    },
    detalle: () => ({
      titulo: e.nombre,
      fuerza: { puntos, mejor: puntos.indexOf(mejor) },
      puntos: puntos.map((p) => ({ fecha: p.fecha, valor: p.pesoKg })),
      unidad: "kg",
      descripcionGrafica: `Evolución de ${e.nombre}: carga en kg`,
      historial: historialDe(puntos, (p) => ({
        texto: `${fechaLarga(p.fecha)}: ${numero(p.pesoKg)} kg × ${p.repeticiones}${rirAnotado(p.rir)}`,
      })),
    }),
  }
}

export function seccionesProgreso({
  datos,
  clienteId,
  evolucion,
  anterior,
  lunes,
  hayFotos,
}: {
  datos: Datos | null
  clienteId: string
  evolucion: Evolucion | null
  anterior: boolean
  lunes: string
  hayFotos: boolean
}): Seccion[] {
  const secciones: Seccion[] = []
  if (!datos) return secciones

  const activos = new Set(datos.configuracion.indicadores)
  if (hayFotos)
    secciones.push({
      titulo: "",
      data: [{ clave: "fotos-compactas", nombre: "Fotos", texto: "", fotosCompactas: true }],
    })
  const marcas = activos.has("fuerza") ? datos.fuerza.filter((e) => e.puntos.length) : []
  const medidas: Fila[] = []
  const tomas = [...datos.medidas.medidas].sort(fechaOrden)
  // Cada línea del historial lleva su medida: si la tomó el propio cliente, se puede borrar.
  const lineaDeMedida = (m: Medida, texto: string): LineaHistorial => ({
    texto,
    borrar:
      m.autorId === clienteId ? { tipo: "medida", id: m.id, resumen: resumenMedida(m) } : undefined,
  })
  // Grasa y altura las anota el cliente al añadir una medida: se enseñan aunque la
  // configuración no las nombre, para no pedir un dato que luego no se ve.
  for (const [clave, indicador, campo, nombre, unidad] of [
    ["peso", "peso", "pesoKg", "Peso", "kg"],
    ["cintura", "cintura", "cinturaCm", "Cintura", "cm"],
    ["grasa", null, "grasaPct", "Grasa corporal anotada", "%"],
  ] as const) {
    if (indicador !== null && !activos.has(indicador)) continue
    let primero: number | null = null,
      ultimo: number | null = null,
      fechaActual = "",
      cantidad = 0
    for (const toma of tomas) {
      const valor = toma[campo]
      if (valor === null) continue
      primero ??= valor
      ultimo = valor
      fechaActual = toma.fecha
      cantidad++
    }
    if (primero === null || ultimo === null) continue
    medidas.push({
      clave,
      nombre,
      fechaActual,
      texto: `${numero(ultimo)} ${unidad}${cantidad > 1 ? delta(ultimo - primero, unidad) : ""}`,
      comparativa: {
        id: clave,
        nombre,
        inicial: cantidad > 1 ? primero : null,
        actual: ultimo,
        unidad,
        descripcion: `medida del ${fechaLarga(fechaActual)}`,
      },
      detalle: () => {
        const conValor = tomas.filter((m) => m[campo] !== null)
        return {
          titulo: nombre,
          puntos: conValor.map((m) => ({ fecha: m.fecha, valor: m[campo]! })),
          unidad,
          historial: historialDe(conValor, (m) =>
            lineaDeMedida(m, `${fechaLarga(m.fecha)}: ${numero(m[campo]!)} ${unidad}`),
          ),
        }
      },
    })
  }
  const conAltura = tomas.filter((m) => m.alturaCm !== null)
  const ultimaAltura = conAltura.at(-1)
  if (ultimaAltura)
    medidas.push({
      clave: "altura",
      nombre: "Altura",
      fechaActual: ultimaAltura.fecha,
      texto: `${ultimaAltura.alturaCm} cm · ${fechaLarga(ultimaAltura.fecha)}`,
      detalle: () => ({
        titulo: "Altura",
        unidad: "cm",
        puntos: conAltura.map((m) => ({ fecha: m.fecha, valor: m.alturaCm! })),
        historial: historialDe(conAltura, (m) =>
          lineaDeMedida(m, `${fechaLarga(m.fecha)}: ${m.alturaCm} cm`),
        ),
      }),
    })
  // El contrato no distingue otros perímetros en la configuración: las medidas
  // publicadas en cm siguen el mismo control conservador que cintura.
  const publicadas = (evolucion?.series ?? []).filter(
    (serie) =>
      serie.bloque === "medidas" &&
      serie.origen === "valoracion" &&
      serie.clasificada &&
      ((serie.unidad === "cm" && activos.has("cintura")) ||
        (serie.unidad === "kg" && activos.has("peso"))) &&
      serie.puntos.length > 0,
  )
  const esCintura = (nombre: string): boolean => nombre.trim().toLowerCase() === "cintura"
  const cinturaLegacy = medidas.find((fila) => fila.clave === "cintura")
  const ultimaCinturaPublicada = publicadas
    .filter((serie) => esCintura(serie.nombre))
    .flatMap((serie) => serie.puntos)
    .reduce((fecha, punto) => (punto.fecha > fecha ? punto.fecha : fecha), "")
  const usarCinturaPublicada =
    ultimaCinturaPublicada !== "" &&
    (!cinturaLegacy || ultimaCinturaPublicada >= cinturaLegacy.fechaActual!)
  if (usarCinturaPublicada && cinturaLegacy) medidas.splice(medidas.indexOf(cinturaLegacy), 1)
  const nombresPublicados = new Map<string, number>()
  for (const serie of publicadas) {
    const nombre = serie.nombre.trim().toLowerCase()
    nombresPublicados.set(nombre, (nombresPublicados.get(nombre) ?? 0) + 1)
  }
  for (const serie of publicadas) {
    if (esCintura(serie.nombre) && cinturaLegacy && !usarCinturaPublicada) continue
    const puntos = [...serie.puntos].sort((a, b) => a.fecha.localeCompare(b.fecha))
    const primero = puntos[0]!,
      ultimo = puntos[puntos.length - 1]!
    const comparable =
      puntos.length > 1 &&
      puntos.every((punto) => punto.valoracionId !== null) &&
      new Set(puntos.map((punto) => punto.valoracionId)).size === puntos.length
    const repetido = (nombresPublicados.get(serie.nombre.trim().toLowerCase()) ?? 0) > 1
    const metodo = serie.metodo ?? "Método no especificado"
    const titulo = serie.unidad === "kg" ? `${serie.nombre} · visita` : serie.nombre
    const nombre = repetido ? `${titulo} · ${metodo}` : titulo
    medidas.push({
      clave: serie.clave,
      nombre,
      fechaActual: ultimo.fecha,
      texto: `${numero(ultimo.valor)} ${serie.unidad}${comparable ? delta(ultimo.valor - primero.valor, serie.unidad) : ""}`,
      comparativa: {
        id: serie.clave,
        nombre,
        inicial: comparable ? primero.valor : null,
        actual: ultimo.valor,
        unidad: serie.unidad,
        sentido: "neutral",
        descripcion: `Valoración publicada del ${fechaLarga(ultimo.fecha)}${repetido ? "" : ` · ${metodo}`}`,
      },
      detalle: () => ({
        titulo: `${serie.nombre} · ${metodo}`,
        puntos:
          comparable || puntos.length === 1
            ? puntos.map(({ fecha, valor }) => ({ fecha, valor }))
            : undefined,
        unidad: serie.unidad,
        descripcionGrafica: `Evolución de ${serie.nombre}: ${serie.unidad}, ${metodo}`,
        historial: historialDe(puntos, (punto) => ({
          texto: `${fechaLarga(punto.fecha)}: ${numero(punto.valor)} ${serie.unidad}${punto.corregido ? " · Corregido" : ""}`,
        })),
      }),
    })
  }
  const diario = new Map<string, number>()
  const serieDiaria = evolucion?.series.find(
    (serie) =>
      serie.clave === "h:dia:pesoKg" && serie.unidad === "kg" && serie.origen === "autorregistro",
  )
  for (const punto of serieDiaria?.puntos ?? []) diario.set(punto.fecha, punto.valor)
  for (const dia of datos.dias) if (dia.pesoKg !== null) diario.set(dia.fecha, dia.pesoKg)
  const puntosDiarios = [...diario]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([fecha, valor]) => ({ fecha, valor }))
  const ultimoPesoDiario = puntosDiarios.at(-1)
  if (activos.has("peso") && ultimoPesoDiario)
    medidas.push({
      clave: "peso-diario",
      nombre: "Peso diario",
      fechaActual: ultimoPesoDiario.fecha,
      texto: `${numero(ultimoPesoDiario.valor)} kg · ${fechaLarga(ultimoPesoDiario.fecha)}`,
      comparativa: {
        id: "peso-diario",
        nombre: "Peso diario",
        inicial: serieDiaria && puntosDiarios.length > 1 ? puntosDiarios[0]!.valor : null,
        actual: ultimoPesoDiario.valor,
        unidad: "kg",
        descripcion: `registro diario, ${fechaLarga(ultimoPesoDiario.fecha)}`,
      },
      detalle: () => ({
        titulo: "Peso diario",
        puntos: puntosDiarios,
        unidad: "kg",
        historial: historialDe(puntosDiarios, (p) => ({
          texto: `${fechaLarga(p.fecha)}: ${numero(p.valor)} kg`,
        })),
      }),
    })
  const semana = resumenDeSemana(datos.dias, lunes)
  if (activos.has("pasos") && semana.pasos !== null)
    medidas.push({
      clave: "pasos",
      nombre: "Pasos",
      texto: `${miles(semana.pasos)} de media semanal`,
    })
  if (activos.has("sueno") && semana.suenoMin !== null)
    medidas.push({
      clave: "sueno",
      nombre: "Sueño",
      texto: `${suenoLegible(semana.suenoMin)} de media semanal`,
    })
  const filaDiaria = medidas.find((fila) => fila.clave === "peso-diario")
  const filaMedida = medidas.find((fila) => fila.clave === "peso")
  const elegidaPeso =
    filaDiaria && filaMedida
      ? filaDiaria.fechaActual! >= filaMedida.fechaActual!
        ? filaDiaria
        : filaMedida
      : (filaDiaria ?? filaMedida)
  if (elegidaPeso?.comparativa) {
    const esDiaria = elegidaPeso === filaDiaria
    const { inicial, actual } = elegidaPeso.comparativa
    elegidaPeso.comparativa = {
      ...elegidaPeso.comparativa,
      nombre: esDiaria ? "Peso en ayunas" : "Peso",
      sentido:
        inicial === null
          ? "neutral"
          : sentidoPeso(datos.configuracion.objetivoPeso, inicial, actual),
    }
    elegidaPeso.pesoDestacado = true
    secciones.push({ titulo: "", data: [elegidaPeso] })
  }
  const otrasMedidas = medidas.filter((fila) => fila !== elegidaPeso)
  if (otrasMedidas.length) secciones.push({ titulo: "Medidas", data: otrasMedidas })
  const fechas: FechasComposicion[] = []
  const corporal: Fila[] = (evolucion?.series ?? []).flatMap((serie) => {
    if (
      (serie.bloque !== "bioimpedancia" && serie.bloque !== "pliegues") ||
      serie.origen !== "valoracion" ||
      !serie.clasificada ||
      !serie.puntos.length
    )
      return []
    const puntos = [...serie.puntos].sort((a, b) => a.fecha.localeCompare(b.fecha))
    const primero = puntos[0]!,
      ultimo = puntos[puntos.length - 1]!
    const comparable =
      puntos.length > 1 &&
      primero.valoracionId !== null &&
      ultimo.valoracionId !== null &&
      primero.valoracionId !== ultimo.valoracionId &&
      new Set(puntos.map((p) => p.valoracionId)).size === puntos.length &&
      puntos.every((p) => p.valoracionId !== null)
    const referencia = anterior && puntos.length > 2 ? puntos[puntos.length - 2]! : primero
    const desde = comparable ? fechaLarga(referencia.fecha) : undefined
    const hasta = fechaLarga(ultimo.fecha)
    fechas.push({
      desde,
      hasta,
      aislada: puntos.length === 1,
      varias: comparable && puntos.length > 2,
    })
    const periodo = desde
      ? desde + " → " + hasta
      : hasta + (puntos.length === 1 ? " · Una toma" : " · Última toma")
    return [
      {
        clave: serie.clave,
        nombre: serie.nombre,
        texto: `${numero(ultimo.valor)} ${serie.unidad}${comparable ? delta(ultimo.valor - referencia.valor, serie.unidad) : ""}${serie.metodo ? ` · ${serie.metodo}` : ""}`,
        comparativa: {
          id: serie.clave,
          nombre: serie.nombre,
          inicial: comparable ? referencia.valor : null,
          actual: ultimo.valor,
          unidad: serie.unidad,
          periodo,
          descripcion: [serie.metodo, periodo].filter(Boolean).join(" · "),
          representacion: serie.unidad === "%" ? "anillos" : "barras",
        },
        detalle: () => ({ titulo: "Evolución corporal", serie: { ...serie, puntos } }),
      },
    ]
  })
  if (corporal.length) {
    if (fechas.every((f) => f.desde === fechas[0]!.desde && f.hasta === fechas[0]!.hasta))
      for (const fila of corporal) if (fila.comparativa) delete fila.comparativa.periodo
    secciones.push({ titulo: "Composición", data: corporal, fechas })
  }
  if (marcas.length)
    secciones.push({
      titulo: "Fuerza",
      marcas,
      data: (marcas.length > 6 ? marcas.slice(0, 4) : marcas).map(filaDeMarca),
    })
  const pruebas: Fila[] = []
  if (activos.has("pruebas")) {
    const grupos = new Map<string, PruebaFisica[]>()
    for (const p of [...datos.pruebas].sort(fechaOrden)) {
      const clave = `${p.pruebaId ?? p.nombre}:${p.unidad}`
      const grupo = grupos.get(clave)
      if (grupo) grupo.push(p)
      else grupos.set(clave, [p])
    }
    for (const [clave, grupo] of grupos) {
      const primero = grupo[0]!,
        ultimo = grupo[grupo.length - 1]!
      pruebas.push({
        clave,
        nombre: ultimo.nombre,
        texto: `${numero(ultimo.valor)} ${ultimo.unidad}${grupo.length > 1 ? delta(ultimo.valor - primero.valor, ultimo.unidad) : ""} · ${fechaLarga(ultimo.fecha)}`,
        comparativa: {
          id: clave,
          nombre: ultimo.nombre,
          inicial: grupo.length > 1 ? primero.valor : null,
          actual: ultimo.valor,
          unidad: ultimo.unidad,
          descripcion: fechaLarga(ultimo.fecha),
          representacion: "tramo",
        },
        detalle: () => ({
          titulo: ultimo.nombre,
          unidad: ultimo.unidad,
          puntos: grupo.map(({ fecha, valor }) => ({ fecha, valor })),
          historial: historialDe(grupo, (p) => ({
            texto: `${fechaLarga(p.fecha)}: ${numero(p.valor)} ${p.unidad}`,
            borrar:
              p.autorId === clienteId
                ? {
                    tipo: "prueba" as const,
                    id: p.id,
                    resumen: `Prueba ${p.nombre} del ${fechaLarga(p.fecha)}: ${numero(p.valor)} ${p.unidad}`,
                  }
                : undefined,
          })),
        }),
      })
    }
  }
  if (pruebas.length) secciones.push({ titulo: "Pruebas", data: pruebas })

  return secciones
}
