import {
  metabolismoBasal,
  type Alimento,
  type Comida,
  type DocumentoDieta,
  type Macros,
  type TipoDeDia,
} from "@alpha-omega/shared"

import { DIAS, igualar, sinVacios } from "./ayuda-seguimiento.js"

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

// ─── Qué cambia ───

const sinIds = (dato: unknown): string =>
  JSON.stringify(dato, (clave: string, valor: unknown) => (clave === "id" ? undefined : valor))

function objetivoEnTexto({ objetivo, margenKcal }: TipoDeDia): string {
  if (objetivo === null) return "sin objetivo"
  const partes = [
    objetivo.kcal !== null && `${objetivo.kcal} kcal${margenKcal ? ` (±${margenKcal})` : ""}`,
    objetivo.proteinaG !== null && `${objetivo.proteinaG} g de proteína`,
    objetivo.hidratosG !== null && `${objetivo.hidratosG} g de hidratos`,
    objetivo.grasaG !== null && `${objetivo.grasaG} g de grasa`,
  ]
  return partes.filter(Boolean).join(", ")
}

const nombresDe = (lista: { nombre: string }[]): string =>
  lista.map(({ nombre }) => `«${nombre}»`).join(", ")

/** Empareja por id y, si no, por nombre: una dieta reescrita desde cero trae ids nuevos. */
function anteriorDe<T extends { id: string; nombre: string }>(lista: T[], uno: T): T | undefined {
  return (
    lista.find(({ id }) => id === uno.id) ??
    lista.find(({ nombre }) => igualar(nombre) === igualar(uno.nombre))
  )
}

function cambiosDelTipo(antes: TipoDeDia, ahora: TipoDeDia): string[] {
  const cambios: string[] = []
  const objetivos = [objetivoEnTexto(antes), objetivoEnTexto(ahora)] as const
  if (antes.nombre !== ahora.nombre) cambios.push(`antes se llamaba «${antes.nombre}»`)
  if (objetivos[0] !== objetivos[1]) cambios.push(`objetivo de ${objetivos[0]} a ${objetivos[1]}`)
  const parejas = ahora.comidas.map((comida) => ({
    comida,
    previa: anteriorDe(antes.comidas, comida),
  }))
  const nuevas = parejas.filter(({ previa }) => !previa).map(({ comida }) => comida)
  const distintas = parejas
    .filter(({ comida, previa }) => previa && sinIds(previa) !== sinIds(comida))
    .map(({ comida }) => comida)
  const quitadas = antes.comidas.filter((c) => !parejas.some(({ previa }) => previa === c))
  if (nuevas.length) cambios.push(`se añade ${nombresDe(nuevas)}`)
  if (distintas.length) cambios.push(`cambia ${nombresDe(distintas)}`)
  if (quitadas.length) cambios.push(`se quita ${nombresDe(quitadas)}`)
  if (!cambios.length && sinIds(antes.comidas) !== sinIds(ahora.comidas))
    cambios.push("cambia el orden de las comidas")
  return cambios
}

/** Lo que notará el cliente. Los identificadores internos no cuentan como cambio. */
export function cambiosEntre(antes: DocumentoDieta | null, ahora: DocumentoDieta): string[] {
  if (antes === null) {
    const tipos = ahora.tiposDeDia.map((tipo) =>
      [
        `«${tipo.nombre}»: ${objetivoEnTexto(tipo)}`,
        tipo.comidas.length ? nombresDe(tipo.comidas) : "solo objetivos, sin menú",
      ].join("; "),
    )
    return ["Es su primera dieta en la app", ...tipos]
  }
  const cambios: string[] = []
  if (antes.nombre !== ahora.nombre)
    cambios.push(`El título pasa de «${antes.nombre}» a «${ahora.nombre}»`)
  const parejas = ahora.tiposDeDia.map((tipo) => ({
    tipo,
    previo: anteriorDe(antes.tiposDeDia, tipo),
  }))
  for (const { tipo, previo } of parejas) {
    if (!previo) {
      cambios.push(`Tipo de día nuevo: «${tipo.nombre}» (${objetivoEnTexto(tipo)})`)
      continue
    }
    const suyos = cambiosDelTipo(previo, tipo)
    if (suyos.length) cambios.push(`«${tipo.nombre}»: ${suyos.join("; ")}`)
  }
  const quitados = antes.tiposDeDia.filter((t) => !parejas.some(({ previo }) => previo === t))
  if (quitados.length) cambios.push(`Se quita el tipo de día ${nombresDe(quitados)}`)
  const tipoDe = (documento: DocumentoDieta, i: number) =>
    documento.tiposDeDia.find(({ id }) => id === documento.semana[i])!.nombre
  const semana = DIAS.filter((_, i) => tipoDe(antes, i) !== tipoDe(ahora, i)).map(
    (dia) => `${dia} pasa a «${tipoDe(ahora, DIAS.indexOf(dia))}»`,
  )
  if (semana.length) cambios.push(`Semana: ${semana.join(", ")}`)
  const suplementos = [antes, ahora].map((d) => (d.suplementos ?? []).map((s) => s.nombre))
  if (sinIds(antes.suplementos ?? []) !== sinIds(ahora.suplementos ?? []))
    cambios.push(
      `Suplementos: antes ${suplementos[0]!.join(", ") || "ninguno"}; ahora ${suplementos[1]!.join(", ") || "ninguno"}`,
    )
  if (sinIds(antes.indicaciones) !== sinIds(ahora.indicaciones))
    cambios.push(
      `Indicaciones: antes ${antes.indicaciones.map((i) => i.titulo).join(", ") || "ninguna"}; ahora ${ahora.indicaciones.map((i) => i.titulo).join(", ") || "ninguna"}`,
    )
  if ((antes.nota ?? "") !== (ahora.nota ?? ""))
    cambios.push(ahora.nota ? "Cambia la nota para el cliente" : "Se quita la nota para el cliente")
  if ((antes.registroComidas ?? true) !== (ahora.registroComidas ?? true))
    cambios.push(
      ahora.registroComidas === false
        ? "El cliente deja de poder marcar sus comidas"
        : "El cliente puede marcar sus comidas",
    )
  return cambios.length ? cambios : ["Nada de lo que ve el cliente cambia"]
}

// ─── Qué conviene revisar ───

/** Errores fáciles de cometer al dictar una dieta. No impiden guardarla. */
export function avisosDe(documento: DocumentoDieta): string[] {
  const avisos: string[] = []
  for (const { id, nombre, objetivo } of documento.tiposDeDia) {
    if (!documento.semana.includes(id))
      avisos.push(`«${nombre}» no está puesto ningún día de la semana.`)
    if (!objetivo) continue
    const { kcal, proteinaG, hidratosG, grasaG } = objetivo
    if (!kcal || proteinaG === null || hidratosG === null || grasaG === null) continue
    const suma = proteinaG * 4 + hidratosG * 4 + grasaG * 9
    if (Math.abs(suma - kcal) > kcal * 0.1)
      avisos.push(`«${nombre}»: el objetivo dice ${kcal} kcal, pero sus macros suman ${suma}.`)
  }
  return avisos
}
