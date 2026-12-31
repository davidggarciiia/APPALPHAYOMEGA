import { randomUUID } from "node:crypto"

import {
  crearPruebaEstandar,
  type ConfiguracionSeguimiento,
  type DefinicionCorporal,
  type DiaDeSeguimiento,
  type IntencionSubida,
  type Medida,
  type MedioFoto,
  type PlantillaValoracion,
  type ProximaRevision,
  type PublicacionValoracion,
  type ResultadoCorporal,
  type ResultadoPrueba,
  type SolicitudFotos,
  type ValoracionProfesional,
  type VistaFoto,
} from "@alpha-omega/shared"

import { fechaSql, sumarDias } from "../agenda/fechas.js"
import type { Cuenta } from "./api-demo.js"
import { unDecimal } from "./azar.js"
import { antesDeAhora, dia, diaDeLaSemana, instante, type ContextoDemo } from "./contexto-demo.js"
import { silueta } from "./imagen-demo.js"

// ─── Curvas inventadas ───

/** Interpolación lineal entre puntos `[día, valor]` ordenados. */
function curva(puntos: [number, number][]): (d: number) => number {
  return (d) => {
    const primero = puntos[0]!
    if (d <= primero[0]) return primero[1]
    for (let i = 1; i < puntos.length; i++) {
      const [x1, y1] = puntos[i]!
      const [x0, y0] = puntos[i - 1]!
      if (d <= x1) return y0 + ((y1 - y0) * (d - x0)) / (x1 - x0)
    }
    return puntos.at(-1)![1]
  }
}

/** Lucía: día 0 = hace 84 días (valoración inicial); día 42 = revisión; día 84 = hoy. */
const PESO_LUCIA = curva([
  [0, 72.1],
  [14, 71.2],
  [28, 70.1],
  [42, 69.2],
  [56, 68.3],
  [70, 67.3],
  [84, 66.5],
])
const CINTURA_LUCIA = curva([
  [0, 82.0],
  [42, 78.6],
  [84, 75.6],
])
const GRASA_LUCIA = curva([
  [0, 31.6],
  [42, 29.4],
  [84, 27.5],
])
/** Días de historia de Lucía: doce semanas. */
const HISTORIA = 84

// ─── Escrituras pequeñas ───

async function configurar(
  ctx: ContextoDemo,
  clienteId: string,
  documento: Omit<ConfiguracionSeguimiento, "revision">,
): Promise<void> {
  await ctx.api.pedir(ctx.entrenador, "PUT", `/seguimiento/clientes/${clienteId}/configuracion`, {
    revision: 0,
    ...documento,
  })
}

type Dia = Partial<Omit<DiaDeSeguimiento, "fecha">>
type Valores = Partial<Pick<Medida, "pesoKg" | "cinturaCm" | "grasaPct" | "alturaCm">>
type Prueba = { id: string; nombre: string; unidad: string }

// Los registros de días pasados van directos a la base, con la fecha en que se habrían anotado.

async function apuntarDias(
  ctx: ContextoDemo,
  clienteId: string,
  dias: ({ fecha: string } & Dia)[],
): Promise<void> {
  await ctx.prisma.diaSeguimiento.createMany({
    data: dias.map(({ fecha, ...datos }) => ({ clienteId, fecha: fechaSql(fecha), ...datos })),
  })
}

async function medir(
  ctx: ContextoDemo,
  clienteId: string,
  medidas: ({ fecha: string; autorId?: string } & Valores)[],
): Promise<void> {
  await ctx.prisma.medidaCorporal.createMany({
    data: medidas.map(({ fecha, autorId = clienteId, ...valores }) => ({
      clienteId,
      autorId,
      operacionId: randomUUID(),
      fecha: fechaSql(fecha),
      creadoEn: antesDeAhora(instante(fecha, 8, 20)),
      ...valores,
    })),
  })
}

async function anotarPruebas(
  ctx: ContextoDemo,
  clienteId: string,
  marcas: { fecha: string; prueba: Prueba; valor: number }[],
): Promise<void> {
  await ctx.prisma.pruebaFisica.createMany({
    data: marcas.map(({ fecha, prueba, valor }) => ({
      clienteId,
      autorId: clienteId,
      operacionId: randomUUID(),
      pruebaId: prueba.id,
      fecha: fechaSql(fecha),
      nombre: prueba.nombre,
      unidad: prueba.unidad,
      valor,
      creadoEn: antesDeAhora(instante(fecha, 19, 10)),
    })),
  })
}

// ─── Fotos ───

/** Sube una silueta inventada por el flujo real: intención, PUT al almacén y confirmación. */
async function subirFoto(
  ctx: ContextoDemo,
  cliente: Cuenta,
  destino: { tipo: "solicitud"; solicitudId: string } | { tipo: "progreso" },
  vista: VistaFoto,
  fechaToma: string,
  volumen: number,
  revisada = true,
): Promise<MedioFoto> {
  const png = silueta(vista === "frente" ? "frente" : "perfil", volumen)
  const { medio, subida } = await ctx.api.pedir<IntencionSubida>(
    cliente,
    "POST",
    "/medios/subidas",
    {
      operacionId: randomUUID(),
      clienteId: cliente.id,
      destino,
      vista,
      etiqueta: null,
      fechaToma,
      tipoMime: "image/png",
      bytes: png.length,
    },
  )
  if (subida) await ctx.api.subirArchivo(subida, png)
  const confirmado = await ctx.api.pedir<MedioFoto>(
    cliente,
    "POST",
    `/medios/${medio.id}/confirmacion`,
  )
  const subidaEn = antesDeAhora(instante(fechaToma, 8, 35))
  await ctx.prisma.medioFoto.update({
    where: { id: medio.id },
    data: {
      creadoEn: subidaEn,
      confirmadoEn: new Date(subidaEn.getTime() + 40_000),
      // Las que el cliente comparte desde Progreso esperan la revisión del entrenador.
      ...(destino.tipo === "progreso" &&
        revisada && { revisadaDirectaEn: antesDeAhora(instante(sumarDias(fechaToma, 1), 9, 40)) }),
    },
  })
  return confirmado
}

type Toma = { fecha: string; volumen: number; vistas: VistaFoto[] }

/** El entrenador pide fotos; el cliente las aporta. `revisar` cierra la solicitud. */
async function tomaPedida(
  ctx: ContextoDemo,
  cliente: Cuenta,
  toma: Toma,
  mensaje: string,
  revisar: boolean,
): Promise<MedioFoto[]> {
  const solicitud = await ctx.api.pedir<SolicitudFotos>(
    ctx.entrenador,
    "POST",
    `/seguimiento/clientes/${cliente.id}/solicitudes-fotos`,
    {
      operacionId: randomUUID(),
      vistas: toma.vistas,
      fechaLimite: sumarDias(toma.fecha, 2),
      mensaje,
    },
  )
  const medios: MedioFoto[] = []
  for (const vista of toma.vistas)
    medios.push(
      await subirFoto(
        ctx,
        cliente,
        { tipo: "solicitud", solicitudId: solicitud.id },
        vista,
        toma.fecha,
        toma.volumen,
      ),
    )
  if (revisar)
    await ctx.api.pedir(
      ctx.entrenador,
      "POST",
      `/seguimiento/clientes/${cliente.id}/solicitudes-fotos/${solicitud.id}/revision`,
      { operacionId: randomUUID() },
    )
  await ctx.prisma.solicitudFotos.update({
    where: { id: solicitud.id },
    data: {
      creadaEn: instante(sumarDias(toma.fecha, -2), 12, 30),
      recibidaEn: instante(toma.fecha, 8, 36),
      ...(revisar && { revisadaEn: instante(sumarDias(toma.fecha, 1), 9, 40) }),
    },
  })
  return medios
}

// ─── Valoraciones ───

const corporal = (
  bloque: DefinicionCorporal["bloque"],
  magnitud: DefinicionCorporal["magnitud"],
  nombre: string,
  unidad: DefinicionCorporal["unidad"],
  extra: Partial<
    Pick<DefinicionCorporal, "zona" | "lateralidad" | "instrumento" | "protocolo">
  > = {},
): DefinicionCorporal => ({
  id: randomUUID(),
  version: 1,
  bloque,
  magnitud,
  nombre,
  unidad,
  zona: extra.zona ?? null,
  lateralidad: extra.lateralidad ?? null,
  instrumento: extra.instrumento ?? null,
  protocolo: extra.protocolo ?? null,
  activa: true,
})

type Visita = {
  tipo: "inicial" | "revision"
  fecha: string
  anteriorId?: string
  cumplePauta?: number | null
  corporales: Record<string, number>
  lecturas?: Record<string, number[]>
  pruebas: Record<string, Record<string, number>>
  grasaPorPliegues?: { valorPct: number; metodo: string }
  destacados?: string[]
  conclusion: string
  notasInternas: string | null
  fotos: string[]
}

/** Crea, rellena y publica una visita, con la fecha en que se hizo. */
async function valorar(
  ctx: ContextoDemo,
  clienteId: string,
  plantilla: PlantillaValoracion,
  visita: Visita,
): Promise<PublicacionValoracion> {
  const base = `/seguimiento/clientes/${clienteId}/valoraciones`
  const bloques = [
    ...new Set([
      ...plantilla.corporales.map((d) => d.bloque),
      ...(plantilla.pruebas.length > 0 ? (["pruebas"] as const) : []),
      ...(visita.fotos.length > 0 ? (["fotos"] as const) : []),
    ]),
  ]
  const creada = await ctx.api.pedir<ValoracionProfesional>(ctx.entrenador, "POST", base, {
    operacionId: randomUUID(),
    tipo: visita.tipo,
    fechaToma: visita.fecha,
    bloques,
    ...(visita.tipo === "revision" && {
      anteriorId: visita.anteriorId,
      cumplePauta: visita.cumplePauta ?? null,
    }),
  })
  const borrador = creada.borrador!
  const corporales: ResultadoCorporal[] = borrador.documento.definiciones.corporales.map((d) => {
    const valor = visita.corporales[d.nombre]
    if (valor === undefined) return { definicionId: d.id, estado: "noRealizado", motivo: null }
    const lecturas = visita.lecturas?.[d.nombre]
    return { definicionId: d.id, estado: "registrado", valor, ...(lecturas && { lecturas }) }
  })
  const pruebas: ResultadoPrueba[] = borrador.documento.definiciones.pruebas.map((d) => {
    const valores = visita.pruebas[d.nombre]
    if (!valores)
      return { definicionId: d.id, estado: "noRealizado", motivo: "No dio tiempo en la visita" }
    return {
      definicionId: d.id,
      estado: "registrado",
      valores,
      protocoloCompleto: true,
      fecha: null,
      notas: null,
    }
  })
  const definiciones = [
    ...borrador.documento.definiciones.corporales,
    ...borrador.documento.definiciones.pruebas,
  ]
  const guardada = await ctx.api.pedir<ValoracionProfesional>(
    ctx.entrenador,
    "PUT",
    `${base}/${creada.id}`,
    {
      borradorId: borrador.id,
      revision: borrador.revision,
      fechaToma: visita.fecha,
      contenido: {
        bloques,
        corporales,
        pruebas,
        grasaPorPliegues: visita.grasaPorPliegues
          ? { ...visita.grasaPorPliegues, fecha: visita.fecha }
          : null,
        destacados: (visita.destacados ?? [])
          .map((nombre) => definiciones.find((d) => d.nombre === nombre)?.id)
          .filter((id): id is string => id !== undefined),
        conclusion: visita.conclusion,
        notasInternas: visita.notasInternas,
      },
    },
  )
  for (const medioId of visita.fotos)
    await ctx.api.pedir(ctx.entrenador, "POST", `${base}/${creada.id}/fotos`, { medioId })
  const publicada = await ctx.api.pedir<PublicacionValoracion>(
    ctx.entrenador,
    "POST",
    `${base}/${creada.id}/publicaciones`,
    {
      operacionId: randomUUID(),
      borradorId: borrador.id,
      revision: guardada.borrador!.revision,
      sustituyePublicacionId: null,
    },
  )

  // La visita, su borrador y su publicación, el día en que se hicieron.
  const empezada = instante(visita.fecha, 10, 0)
  const publicadaEn = instante(visita.fecha, 13, 20)
  await ctx.prisma.valoracion.update({ where: { id: creada.id }, data: { creadaEn: empezada } })
  await ctx.prisma.borradorValoracion.update({
    where: { id: borrador.id },
    data: { creadoEn: empezada, actualizadoEn: instante(visita.fecha, 12, 45) },
  })
  await ctx.prisma.publicacionValoracion.update({
    where: { id: publicada.id },
    data: { publicadaEn },
  })
  await ctx.prisma.operacionValoracion.updateMany({
    where: { valoracionId: creada.id },
    data: { creadoEn: empezada },
  })
  await ctx.prisma.medioFoto.updateMany({
    where: { valoracionId: creada.id, publicadaEn: { not: null } },
    data: { publicadaEn },
  })
  return publicada
}

async function pautar(
  ctx: ContextoDemo,
  clienteId: string,
  pauta: { fecha: string | null; intervaloSemanas: number | null; bloques: string[] },
): Promise<number> {
  const ruta = `/seguimiento/clientes/${clienteId}/proxima-revision`
  const actual = await ctx.api.pedir<ProximaRevision>(ctx.entrenador, "GET", ruta)
  const guardada = await ctx.api.pedir<ProximaRevision>(ctx.entrenador, "PUT", ruta, {
    revision: actual.revision,
    pauta,
  })
  return guardada.revision
}

// ─── Lucía: todo el seguimiento ───

async function seguimientoLucia(ctx: ContextoDemo): Promise<void> {
  const lucia = ctx.clientes.lucia
  const dia0 = dia(ctx, -HISTORIA)
  const pruebas: Prueba[] = [
    { id: randomUUID(), nombre: "Flexiones seguidas", unidad: "reps" },
    { id: randomUUID(), nombre: "Plancha", unidad: "s" },
    { id: randomUUID(), nombre: "Sentadillas en 1 minuto", unidad: "reps" },
  ]
  await configurar(ctx, lucia.id, {
    indicadores: ["peso", "cintura", "pasos", "sueno", "fuerza", "pruebas"],
    registrosSolicitados: [
      { indicador: "peso", frecuencia: "diaria", diaSemana: null },
      { indicador: "pasos", frecuencia: "diaria", diaSemana: null },
      { indicador: "sueno", frecuencia: "diaria", diaSemana: null },
      { indicador: "cintura", frecuencia: "semanal", diaSemana: diaDeLaSemana(dia0) },
    ],
    objetivoPeso: { direccion: "bajar", rangoKg: { minimo: 64, maximo: 66 } },
    pruebasPrescritas: pruebas,
  })

  // Registro diario: peso en ayunas casi todos los días, pasos y sueño.
  const dias: ({ fecha: string } & Dia)[] = []
  for (let d = 0; d <= HISTORIA; d++) {
    const fecha = dia(ctx, d - HISTORIA)
    const esHoy = d === HISTORIA
    if (!esHoy && ctx.azar.probabilidad(0.04)) continue
    const semana = diaDeLaSemana(fecha)
    const pasos = Math.round(
      5800 +
        3200 * (d / HISTORIA) +
        (semana === 7 ? 4200 : semana === 6 ? -900 : 0) +
        ctx.azar.ruido(1400),
    )
    dias.push({
      fecha,
      pesoKg:
        esHoy || ctx.azar.probabilidad(0.86)
          ? unDecimal(PESO_LUCIA(d) + (semana === 1 ? 0.35 : 0) + ctx.azar.ruido(0.3))
          : null,
      // La mañana de hoy: aún le queda día para llegar a su objetivo.
      pasos: esHoy ? 2140 : Math.max(1500, pasos),
      suenoMin: Math.round(415 + (semana >= 6 ? 35 : 0) + ctx.azar.ruido(45)),
      creatina: d >= 3 && !esHoy ? ctx.azar.probabilidad(0.88) : null,
    })
  }
  await apuntarDias(ctx, lucia.id, dias)

  // Medidas cada semana, el mismo día: las apunta ella; los días de visita, el entrenador.
  await medir(
    ctx,
    lucia.id,
    Array.from({ length: HISTORIA / 7 + 1 }, (_, semana) => {
      const d = semana * 7
      const fecha = dia(ctx, d - HISTORIA)
      if (d === 0 || d === 42)
        return {
          fecha,
          autorId: ctx.entrenador.id,
          pesoKg: unDecimal(PESO_LUCIA(d)),
          cinturaCm: unDecimal(CINTURA_LUCIA(d)),
          grasaPct: unDecimal(GRASA_LUCIA(d)),
          ...(d === 0 && { alturaCm: 166 }),
        }
      return {
        fecha,
        pesoKg: unDecimal(PESO_LUCIA(d) + ctx.azar.ruido(0.2)),
        cinturaCm: unDecimal(CINTURA_LUCIA(d) + ctx.azar.ruido(0.3)),
      }
    }),
  )

  // Pruebas cada cuatro semanas.
  await anotarPruebas(
    ctx,
    lucia.id,
    [
      { d: 0, valores: [8, 40, 30] },
      { d: 28, valores: [11, 55, 34] },
      { d: 56, valores: [15, 70, 37] },
      { d: HISTORIA - 1, valores: [18, 85, 40] },
    ].flatMap(({ d, valores }) =>
      pruebas.map((prueba, i) => ({
        fecha: dia(ctx, d - HISTORIA),
        prueba,
        valor: valores[i]!,
      })),
    ),
  )

  // Plantilla de valoración: medidas, pliegues, báscula y pruebas estándar.
  const cinta = { instrumento: "Cinta métrica" }
  const plicometro = { instrumento: "Plicómetro Harpenden" }
  const bascula = { instrumento: "Báscula de bioimpedancia" }
  const plantilla = await ctx.api.pedir<PlantillaValoracion>(
    ctx.entrenador,
    "PUT",
    `/seguimiento/clientes/${lucia.id}/plantilla-valoracion`,
    {
      revision: 0,
      corporales: [
        corporal("medidas", "peso", "Peso", "kg", { instrumento: "Báscula del centro" }),
        corporal("medidas", "altura", "Altura", "cm", { instrumento: "Tallímetro" }),
        corporal("medidas", "perimetro", "Cintura", "cm", {
          ...cinta,
          zona: "A la altura del ombligo",
        }),
        corporal("medidas", "perimetro", "Cadera", "cm", { ...cinta, zona: "Parte más ancha" }),
        corporal("medidas", "perimetro", "Muslo derecho", "cm", {
          ...cinta,
          zona: "Mitad del muslo",
          lateralidad: "derecha",
        }),
        corporal("medidas", "perimetro", "Brazo derecho", "cm", {
          ...cinta,
          zona: "Mitad del brazo, relajado",
          lateralidad: "derecha",
        }),
        corporal("pliegues", "pliegue", "Tríceps", "mm", { ...plicometro, lateralidad: "derecha" }),
        corporal("pliegues", "pliegue", "Suprailíaco", "mm", {
          ...plicometro,
          lateralidad: "derecha",
        }),
        corporal("pliegues", "pliegue", "Muslo", "mm", { ...plicometro, lateralidad: "derecha" }),
        corporal("bioimpedancia", "grasa", "Grasa corporal", "%", bascula),
        corporal("bioimpedancia", "masaMuscular", "Masa muscular", "kg", bascula),
        corporal("bioimpedancia", "agua", "Agua corporal", "%", bascula),
        corporal("bioimpedancia", "grasaVisceral", "Grasa visceral", "indice", bascula),
      ],
      pruebas: [
        crearPruebaEstandar("flexiones1min", randomUUID(), "Con rodillas apoyadas"),
        crearPruebaEstandar("sentadillas1min", randomUUID()),
        crearPruebaEstandar("suspension", randomUUID()),
        crearPruebaEstandar("cooper", randomUUID()),
      ],
    },
  )

  // Tres tomas de fotos, de frente y de perfil: pedida, por su cuenta y pedida
  // y aún sin revisar. Entre medias, dos fotos de frente sueltas desde Progreso.
  const toma1 = await tomaPedida(
    ctx,
    lucia,
    { fecha: dia0, volumen: 0.55, vistas: ["frente", "perfilIzquierdo"] },
    "Fotos de partida: con luz natural y ropa ajustada.",
    true,
  )
  await subirFoto(ctx, lucia, { tipo: "progreso" }, "frente", dia(ctx, -63), 0.45)
  const fecha2 = dia(ctx, -42)
  const toma2 = [
    await subirFoto(ctx, lucia, { tipo: "progreso" }, "frente", fecha2, 0.32),
    await subirFoto(ctx, lucia, { tipo: "progreso" }, "perfilIzquierdo", fecha2, 0.32),
  ]
  await subirFoto(ctx, lucia, { tipo: "progreso" }, "frente", dia(ctx, -21), 0.2)
  await tomaPedida(
    ctx,
    lucia,
    { fecha: dia(ctx, -2), volumen: 0.08, vistas: ["frente", "perfilIzquierdo"] },
    "Fotos para la revisión de la semana que viene, con la misma luz que las primeras.",
    false,
  )

  const inicial = await valorar(ctx, lucia.id, plantilla, {
    tipo: "inicial",
    fecha: dia0,
    corporales: {
      Peso: 72.1,
      Altura: 166,
      Cintura: 82,
      Cadera: 104,
      "Muslo derecho": 60.5,
      "Brazo derecho": 30.5,
      Tríceps: 24,
      Suprailíaco: 22,
      Muslo: 31,
      "Grasa corporal": 31.6,
      "Masa muscular": 45.2,
      "Agua corporal": 49.5,
      "Grasa visceral": 6,
    },
    lecturas: { Tríceps: [23.5, 24.5], Suprailíaco: [22, 22], Muslo: [30.5, 31.5] },
    grasaPorPliegues: { valorPct: 30.4, metodo: "Jackson-Pollock, 3 pliegues" },
    pruebas: {
      "Flexiones en 1 minuto": { repeticiones: 14 },
      "Sentadillas en 1 minuto": { repeticiones: 32 },
      "Aguante en barra": { duracion: 18 },
      Cooper: { distancia: 1850, duracion: 720, fcMedia: 162, fcMaxima: 181 },
    },
    conclusion:
      "Buen punto de partida. Objetivo del bloque: bajar unos 5 kg de grasa sin perder masa muscular. Tres días de fuerza, 8.000 pasos al día y dieta con un déficit suave.",
    notasInternas: "Hombro derecho algo rígido en rotación externa: vigilar en los press.",
    fotos: toma1.map((m) => m.id),
  })

  const pautaRevision = await pautar(ctx, lucia.id, {
    fecha: fecha2,
    intervaloSemanas: null,
    bloques: ["medidas", "pliegues", "bioimpedancia", "pruebas", "fotos"],
  })
  await valorar(ctx, lucia.id, plantilla, {
    tipo: "revision",
    fecha: fecha2,
    anteriorId: inicial.valoracionId,
    cumplePauta: pautaRevision,
    corporales: {
      Peso: 69.2,
      Altura: 166,
      Cintura: 78.6,
      Cadera: 101.5,
      "Muslo derecho": 58.8,
      "Brazo derecho": 30.2,
      Tríceps: 21,
      Suprailíaco: 18.5,
      Muslo: 27.5,
      "Grasa corporal": 29.4,
      "Masa muscular": 45.6,
      "Agua corporal": 51,
      "Grasa visceral": 5,
    },
    lecturas: { Tríceps: [21, 21], Suprailíaco: [18, 19], Muslo: [27.5, 27.5] },
    grasaPorPliegues: { valorPct: 27.3, metodo: "Jackson-Pollock, 3 pliegues" },
    pruebas: {
      "Flexiones en 1 minuto": { repeticiones: 19 },
      "Sentadillas en 1 minuto": { repeticiones: 38 },
      "Aguante en barra": { duracion: 27 },
      Cooper: { distancia: 2010, duracion: 720, fcMedia: 158, fcMaxima: 178 },
    },
    destacados: ["Cintura", "Grasa corporal", "Masa muscular"],
    conclusion:
      "Seis semanas muy constantes: casi 3 kg menos, 3,4 cm menos de cintura y algo más de masa muscular. Seguimos con la misma línea y subimos cargas en la fase de fuerza.",
    notasInternas: null,
    fotos: toma2.map((m) => m.id),
  })
  await pautar(ctx, lucia.id, {
    fecha: dia(ctx, 12),
    intervaloSemanas: null,
    bloques: ["medidas", "bioimpedancia", "pruebas", "fotos"],
  })
}

// ─── El resto de clientes, más ligero ───

type Habitos = {
  desde: number
  hasta: number
  probabilidad: number
  /** Peso del primer día y del último. */
  peso: [number, number]
  pasos: [number, number]
  sueno: [number, number]
}

/** Días apuntados a ratos, entre dos fechas contadas desde hoy. */
async function apuntarHabitos(ctx: ContextoDemo, clienteId: string, h: Habitos): Promise<void> {
  const total = Math.max(1, h.hasta - h.desde)
  const dias = Array.from({ length: total + 1 }, (_, d) => ({
    fecha: dia(ctx, h.desde + d),
    pesoKg: ctx.azar.probabilidad(0.45)
      ? unDecimal(h.peso[0] + ((h.peso[1] - h.peso[0]) * d) / total + ctx.azar.ruido(0.3))
      : null,
    pasos: Math.round(ctx.azar.entre(...h.pasos)),
    suenoMin: Math.round(ctx.azar.entre(...h.sueno)),
  }))
  await apuntarDias(
    ctx,
    clienteId,
    dias.filter(() => ctx.azar.probabilidad(h.probabilidad)),
  )
}

async function seguimientoMarcos(ctx: ContextoDemo): Promise<void> {
  const { marcos } = ctx.clientes
  const inicio = dia(ctx, -50)
  const dominadas: Prueba = { id: randomUUID(), nombre: "Dominadas seguidas", unidad: "reps" }
  await configurar(ctx, marcos.id, {
    indicadores: ["fuerza", "peso", "pasos", "sueno", "pruebas"],
    registrosSolicitados: [{ indicador: "peso", frecuencia: "semanal", diaSemana: 1 }],
    objetivoPeso: { direccion: "mantener", rangoKg: { minimo: 80, maximo: 82 } },
    pruebasPrescritas: [dominadas],
  })
  await apuntarHabitos(ctx, marcos.id, {
    desde: -50,
    hasta: -1,
    probabilidad: 0.6,
    peso: [81.4, 81.1],
    pasos: [6500, 11000],
    sueno: [360, 450],
  })
  await medir(ctx, marcos.id, [
    { fecha: dia(ctx, -36), pesoKg: 81.5, cinturaCm: 88.2 },
    { fecha: dia(ctx, -22), pesoKg: 81.2, cinturaCm: 87.9 },
    { fecha: dia(ctx, -8), pesoKg: 81.1, cinturaCm: 87.5 },
  ])
  await anotarPruebas(ctx, marcos.id, [
    { fecha: inicio, prueba: dominadas, valor: 9 },
    { fecha: dia(ctx, -20), prueba: dominadas, valor: 11 },
  ])

  // Valoración inicial publicada y la próxima, pautada por intervalo.
  const bascula = { instrumento: "Báscula de bioimpedancia" }
  const plantilla = await ctx.api.pedir<PlantillaValoracion>(
    ctx.entrenador,
    "PUT",
    `/seguimiento/clientes/${marcos.id}/plantilla-valoracion`,
    {
      revision: 0,
      corporales: [
        corporal("medidas", "peso", "Peso", "kg", { instrumento: "Báscula del centro" }),
        corporal("medidas", "perimetro", "Cintura", "cm", {
          instrumento: "Cinta métrica",
          zona: "A la altura del ombligo",
        }),
        corporal("bioimpedancia", "grasa", "Grasa corporal", "%", bascula),
        corporal("bioimpedancia", "masaMuscular", "Masa muscular", "kg", bascula),
      ],
      pruebas: [
        crearPruebaEstandar("dominadas", randomUUID(), "Agarre prono"),
        crearPruebaEstandar("pressBanca1rm", randomUUID()),
      ],
    },
  )
  await valorar(ctx, marcos.id, plantilla, {
    tipo: "inicial",
    fecha: inicio,
    corporales: { Peso: 81.4, Cintura: 88.5, "Grasa corporal": 19.8, "Masa muscular": 61.3 },
    pruebas: { Dominadas: { repeticiones: 9 }, "Press banca 1RM": { carga: 105 } },
    conclusion:
      "Buena base de fuerza. Bloque de 12 semanas centrado en sentadilla y press militar manteniendo el peso.",
    notasInternas: null,
    fotos: [],
  })
  await pautar(ctx, marcos.id, {
    fecha: null,
    intervaloSemanas: 12,
    bloques: ["medidas", "bioimpedancia", "pruebas"],
  })
}

type Objetivo = NonNullable<ConfiguracionSeguimiento["objetivoPeso"]>["direccion"]

/** Los demás: objetivo de peso, hábitos y un par de medidas (la primera, del entrenador). */
const RESTO: {
  clave: "sara" | "nerea" | "pablo" | "carmen" | "hugo" | "elena" | "ruben"
  objetivo: Objetivo
  habitos: Habitos
  altura: number
  cintura: [number, number]
}[] = [
  {
    clave: "sara",
    objetivo: "mantener",
    habitos: {
      desde: -30,
      hasta: 0,
      probabilidad: 0.85,
      peso: [58.4, 58],
      pasos: [5500, 9000],
      sueno: [400, 500],
    },
    altura: 163,
    cintura: [68, 67.4],
  },
  {
    // Apuntaba al principio y lo ha dejado.
    clave: "nerea",
    objetivo: "bajar",
    habitos: {
      desde: -62,
      hasta: -20,
      probabilidad: 0.4,
      peso: [68.9, 68.5],
      pasos: [3500, 7000],
      sueno: [330, 420],
    },
    altura: 161,
    cintura: [79.5, 79],
  },
  {
    clave: "pablo",
    objetivo: "mantener",
    habitos: {
      desde: -55,
      hasta: -1,
      probabilidad: 0.75,
      peso: [74.6, 73.9],
      pasos: [9500, 16000],
      sueno: [390, 470],
    },
    altura: 178,
    cintura: [80, 79],
  },
  {
    clave: "carmen",
    objetivo: "mantener",
    habitos: {
      desde: -45,
      hasta: -1,
      probabilidad: 0.7,
      peso: [66.2, 65.6],
      pasos: [4200, 7500],
      sueno: [380, 460],
    },
    altura: 158,
    cintura: [88, 86.5],
  },
  {
    clave: "hugo",
    objetivo: "mantener",
    habitos: {
      desde: -48,
      hasta: -1,
      probabilidad: 0.55,
      peso: [76.8, 76],
      pasos: [7000, 13000],
      sueno: [370, 470],
    },
    altura: 181,
    cintura: [81, 79.5],
  },
  {
    clave: "elena",
    objetivo: "bajar",
    habitos: {
      desde: -36,
      hasta: 0,
      probabilidad: 0.8,
      peso: [71.4, 69.8],
      pasos: [6000, 9500],
      sueno: [390, 460],
    },
    altura: 169,
    cintura: [83.5, 81],
  },
  {
    // Quiere ganar masa y estas dos semanas ha dormido mal y perdido peso.
    clave: "ruben",
    objetivo: "subir",
    habitos: {
      desde: -14,
      hasta: -1,
      probabilidad: 0.8,
      peso: [82.6, 81.7],
      pasos: [5000, 8500],
      sueno: [270, 350],
    },
    altura: 176,
    cintura: [84, 84.2],
  },
]

async function seguimientoResto(ctx: ContextoDemo): Promise<void> {
  const cincoKm: Prueba = { id: randomUUID(), nombre: "5 km en cinta", unidad: "s" }
  for (const { clave, objetivo, habitos, altura, cintura } of RESTO) {
    const { id } = ctx.clientes[clave]
    await configurar(ctx, id, {
      indicadores: ["peso", "pasos", "sueno", "fuerza", "pruebas"],
      registrosSolicitados: [
        { indicador: "pasos", frecuencia: "diaria", diaSemana: null },
        { indicador: "peso", frecuencia: "semanal", diaSemana: 1 },
      ],
      objetivoPeso: { direccion: objetivo, rangoKg: null },
      pruebasPrescritas: clave === "pablo" ? [cincoKm] : [],
    })
    await apuntarHabitos(ctx, id, habitos)
    await medir(ctx, id, [
      {
        fecha: dia(ctx, habitos.desde),
        autorId: ctx.entrenador.id,
        pesoKg: habitos.peso[0],
        cinturaCm: cintura[0],
        alturaCm: altura,
      },
      { fecha: dia(ctx, habitos.hasta - 1), pesoKg: habitos.peso[1], cinturaCm: cintura[1] },
    ])
  }
  await anotarPruebas(
    ctx,
    ctx.clientes.pablo.id,
    (
      [
        [-54, 1532],
        [-30, 1494],
        [-3, 1461],
      ] as const
    ).map(([d, valor]) => ({ fecha: dia(ctx, d), prueba: cincoKm, valor })),
  )
  // Hugo compartió una foto ayer desde Progreso y su entrenador aún no la ha visto.
  await subirFoto(ctx, ctx.clientes.hugo, { tipo: "progreso" }, "frente", dia(ctx, -1), 0.1, false)
}

/** Los avisos de hace más de tres días ya están leídos; los recientes, no. */
async function leerAvisos(ctx: ContextoDemo): Promise<void> {
  const clienteId = { in: Object.values(ctx.clientes).map((c) => c.id) }
  const [publicaciones, solicitudes, dietas] = await Promise.all([
    ctx.prisma.publicacionValoracion.findMany({
      where: { valoracion: { clienteId } },
      select: { id: true, publicadaEn: true, valoracion: { select: { clienteId: true } } },
    }),
    ctx.prisma.solicitudFotos.findMany({
      where: { clienteId },
      select: { id: true, clienteId: true, creadaEn: true, revisadaEn: true },
    }),
    ctx.prisma.dieta.findMany({
      where: { clienteId, publicadaEn: { not: null } },
      select: { id: true, clienteId: true, publicadaEn: true },
    }),
  ])
  const lecturas = [
    ...publicaciones.map((p) => ({
      avisoId: p.id,
      tipo: "valoracionPublicada",
      usuarioId: p.valoracion.clienteId,
      en: p.publicadaEn,
    })),
    ...solicitudes.map((s) => ({
      avisoId: s.id,
      tipo: "fotosSolicitadas",
      usuarioId: s.clienteId,
      en: s.creadaEn,
    })),
    ...solicitudes.flatMap((s) =>
      s.revisadaEn
        ? [
            {
              avisoId: s.id,
              tipo: "fotosRecibidas",
              usuarioId: ctx.entrenador.id,
              en: s.revisadaEn,
            },
          ]
        : [],
    ),
    ...dietas.map((d) => ({
      avisoId: d.id,
      tipo: "dietaPublicada",
      usuarioId: d.clienteId,
      en: d.publicadaEn!,
    })),
  ]
  await ctx.prisma.lecturaAvisoSeguimiento.createMany({
    data: lecturas
      .filter(({ en }) => Date.now() - en.getTime() > 3 * 86_400_000)
      .map(({ avisoId, tipo, usuarioId, en }) => ({
        avisoId,
        tipo,
        usuarioId,
        leidoEn: new Date(en.getTime() + 20 * 3_600_000),
      })),
    skipDuplicates: true,
  })
}

/** Después de la nutrición: sus dietas publicadas también son avisos. */
export async function sembrarSeguimiento(ctx: ContextoDemo): Promise<void> {
  await seguimientoLucia(ctx)
  await seguimientoMarcos(ctx)
  await seguimientoResto(ctx)
  await leerAvisos(ctx)
}
