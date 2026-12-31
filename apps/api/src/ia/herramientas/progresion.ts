import {
  estadoDeProgresion,
  type DetalleProgresion,
  type ProgresionFuerza,
} from "@alpha-omega/shared"
import { z } from "zod"

import { herramienta } from "../herramienta.js"
import { IdCliente, leerCliente, recortar, sinVacios } from "./ayuda-seguimiento.js"
import { encontrarEnLista, resolverUno } from "./ejercicios-por-nombre.js"
import { hechoEnTexto, numero, pautaEnTexto } from "./texto-entreno.js"

type Punto = ProgresionFuerza["ejercicios"][number]["puntos"][number]
const marca = (p: Punto): string =>
  `${numero(p.pesoKg)} kg × ${p.repeticiones} (${p.fecha}; 1RM estimado ${numero(p.estimado)} kg)`
const mejorDe = (puntos: readonly Punto[]): Punto =>
  puntos.reduce((mejor, p) => (p.estimado > mejor.estimado ? p : mejor))

function enCorto(puntos: readonly Punto[]) {
  const ultima = puntos.at(-1)!
  const mejor = mejorDe(puntos)
  return {
    sesiones: puntos.length,
    primera: puntos.length > 1 ? marca(puntos[0]!) : null,
    ultima: marca(ultima),
    mejor: mejor === ultima ? "la última" : marca(mejor),
  }
}

const verProgresion = herramienta({
  nombre: "ver_progresion",
  titulo: "Progresión de un cliente",
  descripcion:
    "Cómo evolucionan las cargas de un cliente. Sin ejercicio: todos los que hace con peso, con su primera, última y mejor marca. Con ejercicio: sus últimas sesiones, lo pautado frente a lo hecho y si progresa, está estancado o baja. Úsala antes de fijar kilos en un plan o de subirle la carga.",
  tipo: "lectura",
  roles: ["entrenador"],
  entrada: z.strictObject({
    cliente_id: IdCliente,
    ejercicio: z.string().min(1).optional().describe("Nombre o id de uno, para verlo a fondo."),
    limite: z
      .int()
      .min(1)
      .max(40)
      .default(12)
      .describe("Cuántas sesiones ver del ejercicio, o cuántos ejercicios si no dices uno."),
  }),
  async hacer(contexto, { cliente_id, ejercicio, limite }) {
    const cliente = await leerCliente(contexto, cliente_id)
    const base = `/entrenamiento/clientes/${cliente_id}`
    const fuerza = await contexto.pedir<ProgresionFuerza>("GET", `${base}/fuerza`)
    const conMarcas = fuerza.ejercicios
      .filter((e) => e.puntos.length > 0)
      .map((e) => ({ ...e, id: e.ejercicioId }))
    if (ejercicio === undefined) {
      const ordenados = conMarcas.sort((a, b) =>
        b.puntos.at(-1)!.fecha.localeCompare(a.puntos.at(-1)!.fecha),
      )
      const { visibles, aviso } = recortar(ordenados, limite)
      return sinVacios({
        cliente: cliente.nombre,
        resumen: ordenados.length === 0 ? "Aún no ha enviado series con peso." : null,
        ejercicios: visibles.map((e) =>
          sinVacios({ ejercicio: e.nombre, ejercicio_id: e.id, ...enCorto(e.puntos) }),
        ),
        aviso,
      })
    }
    const elegido =
      conMarcas.find((e) => e.id === ejercicio) ??
      encontrarEnLista(ejercicio, conMarcas) ??
      (await resolverUno(contexto, ejercicio))
    const detalle = await contexto.pedir<DetalleProgresion>(
      "GET",
      `${base}/progresion/${elegido.id}`,
    )
    if (detalle.sesiones.length === 0)
      return {
        cliente: cliente.nombre,
        ejercicio: elegido.nombre,
        resumen: "No lo ha hecho en ningún entreno enviado.",
      }
    const sesiones = [...detalle.sesiones].sort(
      (a, b) => b.fecha.localeCompare(a.fecha) || b.enviadoEn.localeCompare(a.enviadoEn),
    )
    const { visibles, aviso } = recortar(sesiones, limite)
    const hechas = (s: (typeof sesiones)[number]) =>
      s.series.flatMap((x) => (x.hecha ? [{ ...x.valores, serieId: x.serieId, hecha: true }] : []))
    return sinVacios({
      cliente: cliente.nombre,
      ejercicio: elegido.nombre,
      estado: estadoDeProgresion(sesiones.map((s) => ({ ...s, series: hechas(s) }))),
      ...(detalle.puntos.length > 0 && enCorto(detalle.puntos)),
      ultimas_sesiones: visibles.map((s) => ({
        fecha: s.fecha,
        sesion_id: s.sesionId,
        pauta: s.ejercicios.map(pautaEnTexto).join(" / "),
        hecho:
          s.series.flatMap((x) => (x.hecha ? [hechoEnTexto(x.valores)] : [])).join(", ") || "nada",
      })),
      aviso,
    })
  },
})

export const HERRAMIENTAS_DE_PROGRESION = [verProgresion]
