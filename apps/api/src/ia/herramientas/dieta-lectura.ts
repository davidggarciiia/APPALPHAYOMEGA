import {
  metabolismoBasal,
  type Alimento,
  type Comida,
  type DocumentoDieta,
  type Macros,
  type TipoDeDia,
} from "@alpha-omega/shared"

import { DIAS, igualar, sinVacios } from "./ayuda-seguimiento.js"
import { conTilde } from "./textos-seguimiento.js"

/** Una dieta contada para leerla: qué dice, qué cambia respecto a otra y qué conviene revisar. */

const linea = ({ nombre, cantidad }: Alimento): string =>
  cantidad === null ? nombre : `${nombre} · ${cantidad}`

const leerMacros = (macros: Macros | null) =>
  macros &&
  sinVacios({
    kcal: macros.kcal,
    proteina_g: macros.proteinaG,
    hidratos_g: macros.hidratosG,
    grasa_g: macros.grasaG,
  })

export function leerComida(comida: Comida): Record<string, unknown> {
  return sinVacios({
    id: comida.id,
    nombre: comida.nombre,
    hora: comida.hora,
    indicacion: comida.indicacion,
    ...(comida.forma === "intercambio"
      ? {
          intercambio: comida.columnas.map((columna) => ({
            nombre: columna.nombre,
            alimentos: columna.alimentos.map(linea),
          })),
        }
      : {
          opciones: comida.grupos.flatMap((grupo) =>
            grupo.alternativas.map((opcion) =>
              sinVacios({
                titulo: opcion.titulo,
                grupo: grupo.nombre,
                alimentos: opcion.alimentos.map(linea),
                nota: opcion.nota,
                macros: leerMacros(opcion.macros),
              }),
            ),
          ),
        }),
  })
}

/** La misma forma que admite `guardar_borrador_dieta`. */
export function leerDocumento(documento: DocumentoDieta): Record<string, unknown> {
  const { calculo } = documento
  const nombres = new Map(documento.tiposDeDia.map((tipo) => [tipo.id, tipo.nombre]))
  return sinVacios({
    nombre: documento.nombre,
    tipos_de_dia: documento.tiposDeDia.map((tipo) =>
      sinVacios({
        id: tipo.id,
        nombre: tipo.nombre,
        objetivo: leerMacros(tipo.objetivo),
        margen_kcal: tipo.margenKcal,
        comidas: tipo.comidas.map(leerComida),
      }),
    ),
    semana:
      documento.tiposDeDia.length > 1
        ? Object.fromEntries(DIAS.map((dia, i) => [dia, nombres.get(documento.semana[i]!)]))
        : undefined,
    indicaciones: documento.indicaciones,
    suplementos: (documento.suplementos ?? []).map(({ nombre, dosis }) =>
      linea({ nombre, cantidad: dosis }),
    ),
    nota: documento.nota || null,
    registrar_comidas: documento.registroComidas ?? true,
    calculo:
      calculo &&
      sinVacios({
        peso_kg: calculo.pesoKg,
        altura_cm: calculo.alturaCm,
        edad: calculo.edad,
        sexo: calculo.sexo,
        grasa_pct: calculo.grasaPct,
        factor_actividad: calculo.factorActividad,
        nota: calculo.nota,
      }),
  })
}

/** El gasto que sale de los datos guardados, igual que lo enseña la app al profesional. */
export function leerGasto({
  calculo,
}: DocumentoDieta): { basal_kcal: number; total_kcal: number } | undefined {
  if (!calculo) return undefined
  const basal = metabolismoBasal(calculo)
  return { basal_kcal: basal, total_kcal: Math.round(basal * calculo.factorActividad) }
}

// ─── Qué leerá el cliente ───

const CIFRAS = [
  ["kcal", "kcal"],
  ["proteinaG", "g de proteína"],
  ["hidratosG", "g de hidratos"],
  ["grasaG", "g de grasa"],
] as const

const macrosEnTexto = (macros: Macros | null, margenKcal = 0): string =>
  CIFRAS.flatMap(([cifra, unidad]) => {
    const valor = macros?.[cifra] ?? null
    const margen = cifra === "kcal" && margenKcal ? ` (±${margenKcal})` : ""
    return valor === null ? [] : [`${valor} ${unidad}${margen}`]
  }).join(", ")

const objetivoEnTexto = ({ objetivo, margenKcal }: TipoDeDia): string =>
  macrosEnTexto(objetivo, margenKcal) || "sin objetivo"

/** Algo que el cliente lee, con el nombre por el que se reconoce: «la opción «Tostadas»». */
type Pieza = [que: string, texto: string]

/** Dos piezas con el mismo nombre no pueden taparse una a otra al comparar. */
const distinguir = (piezas: Pieza[]): Pieza[] =>
  piezas.map(([que, texto], i) => {
    const repetidas = piezas.slice(0, i).filter(([otra]) => otra === que).length
    return [repetidas ? `${que} (${repetidas + 1})` : que, texto]
  })

function platosDe(comida: Comida): Pieza[] {
  if (comida.forma === "intercambio")
    return comida.columnas.map(({ nombre, alimentos }) => [
      `la columna «${nombre}»`,
      alimentos.map(linea).join(" / "),
    ])
  return comida.grupos.flatMap(({ nombre, alternativas }) =>
    alternativas.map(({ titulo, alimentos, macros, nota }): Pieza => {
      const detalles = [
        macrosEnTexto(macros),
        nombre && `grupo «${nombre}»`,
        nota && `nota: “${nota}”`,
      ].filter(Boolean)
      return [
        `la opción «${titulo}»`,
        alimentos.map(linea).join(" + ") + (detalles.length ? ` (${detalles.join(", ")})` : ""),
      ]
    }),
  )
}

const FORMA = {
  alternativas: "un plato a elegir",
  intercambio: "tabla de intercambio, un alimento de cada columna",
} as const

const piezasDeComida = (comida: Comida): Pieza[] =>
  distinguir([
    ...(comida.hora ? [["la hora", comida.hora] as Pieza] : []),
    ...(comida.indicacion ? [["la indicación", `“${comida.indicacion}”`] as Pieza] : []),
    ["la forma", FORMA[comida.forma]],
    ...platosDe(comida),
  ])

const comidaEntera = (comida: Comida): string =>
  [
    `«${comida.nombre}»${comida.hora ? ` (${comida.hora})` : ""}, ${FORMA[comida.forma]}`,
    // La forma ya dice si son opciones o columnas: basta con su nombre.
    ...platosDe(comida).map(([que, texto]) => `${que.slice(que.indexOf("«"))}: ${texto}`),
    comida.indicacion && `indicación: “${comida.indicacion}”`,
  ]
    .filter(Boolean)
    .join(" | ")

const tipoEntero = (tipo: TipoDeDia): string[] => [
  `objetivo: ${objetivoEnTexto(tipo)}${tipo.comidas.length ? "" : "; sin menú"}`,
  ...tipo.comidas.map(comidaEntera),
]

const piezasGenerales = (documento: DocumentoDieta): Pieza[] =>
  distinguir([
    ["el título", `«${documento.nombre}»`],
    ...(documento.nota ? [["la nota para el cliente", `“${documento.nota}”`] as Pieza] : []),
    ...documento.indicaciones.map(({ titulo, texto }): Pieza => [
      `la indicación «${titulo}»`,
      `“${texto}”`,
    ]),
    ...(documento.suplementos ?? []).map(({ nombre, dosis }): Pieza => [
      `el suplemento «${nombre}»`,
      dosis ?? "sin dosis escrita",
    ]),
    ["marcar sus comidas como hechas", documento.registroComidas === false ? "no puede" : "puede"],
  ])

const enTodaLaDieta = (texto: string): string => `Toda la dieta · ${texto}`

/** Lo que es igual en varios tipos de día se cuenta una vez. */
function porTipo(lineas: { tipo: string; texto: string }[]): string[] {
  const grupos = new Map<string, string[]>()
  for (const { tipo, texto } of lineas)
    grupos.set(texto, [...(grupos.get(texto) ?? []), `«${tipo}»`])
  return [...grupos].map(([texto, tipos]) => `${tipos.join(", ")} · ${texto}`)
}

const tipoDelDia = ({ tiposDeDia, semana }: DocumentoDieta, i: number): string =>
  `«${tiposDeDia.find(({ id }) => id === semana[i])!.nombre}»`

/** La dieta completa en pocas líneas, para aprobarla sin haber leído otra antes. */
export const dietaEntera = (documento: DocumentoDieta): string[] => [
  ...piezasGenerales(documento).map(([que, texto]) => enTodaLaDieta(`${que}: ${texto}`)),
  ...porTipo(
    documento.tiposDeDia.flatMap((tipo) =>
      tipoEntero(tipo).map((texto) => ({ tipo: tipo.nombre, texto })),
    ),
  ),
  documento.tiposDeDia.length === 1
    ? `Semana: todos los días ${tipoDelDia(documento, 0)}`
    : `Semana: ${DIAS.map((dia, i) => `${conTilde(dia)} ${tipoDelDia(documento, i)}`).join(", ")}`,
]

// ─── Qué cambia ───

function comparar(antes: Pieza[], ahora: Pieza[]): string[] {
  const previas = new Map(antes)
  const nuevas = new Map(ahora)
  const cambios = ahora.flatMap(([que, texto]) => {
    const previo = previas.get(que)
    if (previo === undefined) return [`se añade ${que}: ${texto}`]
    return previo === texto ? [] : [`${que}: antes ${previo}; ahora ${texto}`]
  })
  for (const [que, texto] of antes) if (!nuevas.has(que)) cambios.push(`se quita ${que}: ${texto}`)
  const orden = (piezas: Pieza[], en: Map<string, string>) =>
    piezas.flatMap(([que]) => (en.has(que) ? [que] : [])).join("\n")
  if (orden(antes, nuevas) !== orden(ahora, previas)) cambios.push("cambia el orden en que se lee")
  return cambios
}

/**
 * Cada elemento con el que sustituye: por id y, si no, por nombre, que una dieta reescrita desde
 * cero trae ids nuevos. Ninguno de antes se empareja dos veces: taparía uno añadido.
 */
function emparejar<T extends { id: string; nombre: string }>(antes: T[], ahora: T[]) {
  const libres = new Set(antes)
  const tomar = (es: (uno: T) => boolean): T | undefined => {
    const previo = [...libres].find(es)
    if (previo) libres.delete(previo)
    return previo
  }
  const porId = ahora.map((uno) => tomar(({ id }) => id === uno.id))
  const parejas = ahora.map((nuevo, i) => ({
    nuevo,
    previo: porId[i] ?? tomar(({ nombre }) => igualar(nombre) === igualar(nuevo.nombre)),
  }))
  const lugares = parejas.flatMap(({ previo }) => (previo ? [antes.indexOf(previo)] : []))
  return {
    parejas,
    quitados: [...libres],
    otroOrden: lugares.some((lugar, i) => i > 0 && lugar < lugares[i - 1]!),
  }
}

const antesSeLlamaba = (previo: { nombre: string }, nuevo: { nombre: string }): string[] =>
  previo.nombre === nuevo.nombre ? [] : [`antes se llamaba «${previo.nombre}»`]

function cambiosDelTipo(antes: TipoDeDia, ahora: TipoDeDia): string[] {
  const { parejas, quitados, otroOrden } = emparejar(antes.comidas, ahora.comidas)
  return [
    ...antesSeLlamaba(antes, ahora),
    ...comparar(
      [["el objetivo", objetivoEnTexto(antes)]],
      [["el objetivo", objetivoEnTexto(ahora)]],
    ),
    ...parejas.flatMap(({ previo, nuevo }) => {
      if (!previo) return [`se añade ${comidaEntera(nuevo)}`]
      const suyos = [
        ...antesSeLlamaba(previo, nuevo),
        ...comparar(piezasDeComida(previo), piezasDeComida(nuevo)),
      ]
      return suyos.length ? [`«${nuevo.nombre}»: ${suyos.join(" | ")}`] : []
    }),
    ...quitados.map((comida) => `se quita ${comidaEntera(comida)}`),
    ...(otroOrden ? ["cambia el orden de las comidas"] : []),
  ]
}

/** Lo que notará el cliente, con el antes y el ahora. Los identificadores no cuentan. */
export function cambiosEntre(antes: DocumentoDieta, ahora: DocumentoDieta): string[] {
  const { parejas, quitados, otroOrden } = emparejar(antes.tiposDeDia, ahora.tiposDeDia)
  const previoDe = new Map(parejas.map(({ previo, nuevo }) => [nuevo.id, previo?.id]))
  const semana = DIAS.flatMap((dia, i) =>
    previoDe.get(ahora.semana[i]!) === antes.semana[i]
      ? []
      : [`${conTilde(dia)} pasa de ${tipoDelDia(antes, i)} a ${tipoDelDia(ahora, i)}`],
  )
  const cambios = [
    ...comparar(piezasGenerales(antes), piezasGenerales(ahora)).map(enTodaLaDieta),
    ...porTipo(
      parejas.flatMap(({ previo, nuevo }) =>
        (previo
          ? cambiosDelTipo(previo, nuevo)
          : ["es un tipo de día nuevo", ...tipoEntero(nuevo)]
        ).map((texto) => ({ tipo: nuevo.nombre, texto })),
      ),
    ),
    ...quitados.map((tipo) => `«${tipo.nombre}» · se quita este tipo de día`),
    ...(otroOrden ? ["Cambia el orden de los tipos de día"] : []),
    ...(semana.length ? [`Semana: ${semana.join(", ")}`] : []),
  ]
  return cambios.length ? cambios : ["Nada de lo que ve el cliente cambia"]
}

// ─── Qué conviene revisar ───

/** Lo que suman los macros si no cuadra con las kcal. 10 kcal se pierden solo al redondear. */
function sumaQueNoCuadra({ kcal, proteinaG, hidratosG, grasaG }: Macros): number | null {
  if (kcal === null || proteinaG === null || hidratosG === null || grasaG === null) return null
  const suma = proteinaG * 4 + hidratosG * 4 + grasaG * 9
  return Math.abs(suma - kcal) > Math.max(kcal * 0.1, 10) ? suma : null
}

/** Cifras que el menú deja a más de un 7 % del objetivo. Solo si todas las comidas las llevan. */
function totalesLejos({ comidas, objetivo, margenKcal = 0 }: TipoDeDia): string[] {
  const primeras = comidas.map((comida) =>
    comida.forma === "alternativas" ? comida.grupos[0]!.alternativas[0]!.macros : null,
  )
  return CIFRAS.flatMap(([cifra, unidad]) => {
    const meta = objetivo?.[cifra]
    const valores = primeras.flatMap((macros) => macros?.[cifra] ?? [])
    if (!meta || valores.length === 0 || valores.length < comidas.length) return []
    const suma = valores.reduce((total, valor) => total + valor, 0)
    const margen = Math.max(meta * 0.07, cifra === "kcal" ? margenKcal : 0)
    return Math.abs(suma - meta) > margen ? [`${suma} ${unidad} (objetivo ${meta})`] : []
  })
}

function opcionesQueNoCuadran({ comidas }: TipoDeDia): string[] {
  return comidas.flatMap((comida) =>
    comida.forma === "intercambio"
      ? []
      : comida.grupos.flatMap(({ alternativas }) =>
          alternativas.flatMap(({ titulo, macros }) => {
            const suma = macros && sumaQueNoCuadra(macros)
            return suma === null
              ? []
              : [
                  `«${titulo}» de «${comida.nombre}» dice ${macros!.kcal} kcal y sus macros suman ${suma}`,
                ]
          }),
        ),
  )
}

/** Errores fáciles de cometer al dictar una dieta. No impiden guardarla. */
export function avisosDe(documento: DocumentoDieta): string[] {
  const avisos: string[] = []
  for (const tipo of documento.tiposDeDia) {
    const { id, nombre, objetivo } = tipo
    if (!documento.semana.includes(id))
      avisos.push(`«${nombre}» no está puesto ningún día de la semana.`)
    const suma = objetivo && sumaQueNoCuadra(objetivo)
    if (objetivo?.kcal === 0) avisos.push(`«${nombre}»: el objetivo es de 0 kcal.`)
    else if (suma !== null)
      avisos.push(
        `«${nombre}»: el objetivo dice ${objetivo!.kcal} kcal, pero sus macros suman ${suma}.`,
      )
    const lejos = totalesLejos(tipo)
    if (lejos.length)
      avisos.push(
        `«${nombre}»: con la primera opción de cada comida suma ${lejos.join(", ")}: más de un 7 % de diferencia.`,
      )
  }
  const opciones = new Set(documento.tiposDeDia.flatMap(opcionesQueNoCuadran))
  if (opciones.size) avisos.push(`Opciones que no cuadran: ${[...opciones].join("; ")}.`)
  return avisos
}
