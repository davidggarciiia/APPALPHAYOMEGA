import {
  CrearEjercicioSchema,
  GrupoMuscularSchema,
  type Ejercicio,
  type FilaDeCatalogo,
  type IndiceEjercicios,
} from "@alpha-omega/shared"
import { z } from "zod"

import { ErrorDeHerramienta, herramienta, validar } from "../herramienta.js"
import { sinVacios } from "./ayuda-seguimiento.js"
import {
  buscarEnCatalogo,
  catalogoEntero,
  elegirPorNombre,
  leerHabituales,
  ordenarPorParecido,
  porTandas,
  soloParecidos,
} from "./ejercicios-por-nombre.js"

const SOLO_ENTRENADOR = ["entrenador"] as const

const fila = (e: FilaDeCatalogo) =>
  sinVacios({
    nombre: e.nombre,
    id: e.id,
    grupo: e.grupoPrincipal,
    tambien: e.gruposSecundarios.join(", ") || null,
  })

const buscarEjercicios = herramienta({
  nombre: "buscar_ejercicios",
  titulo: "Buscar ejercicios del catálogo",
  descripcion:
    "Busca en el catálogo de la app (más de mil ejercicios, en español). Hazlo antes de escribir una rutina o un plan: solo se pueden usar ejercicios del catálogo y con su nombre. Acepta varias búsquedas a la vez para no repetir llamadas. Con habituales devuelve los que más usa el entrenador, que son los preferibles.",
  tipo: "lectura",
  roles: SOLO_ENTRENADOR,
  entrada: z.strictObject({
    textos: z
      .array(z.string().min(1).max(120))
      .max(15)
      .optional()
      .describe(
        'Una búsqueda por elemento: ["press banca", "remo polea", "gemelos sentado"]. Pocas palabras encuentran más.',
      ),
    grupo: GrupoMuscularSchema.optional().describe("Grupo muscular principal."),
    material: z
      .string()
      .max(40)
      .optional()
      .describe('Material que debe aparecer en el nombre: "mancuernas", "polea", "máquina".'),
    habituales: z
      .boolean()
      .default(false)
      .describe("true: los que más usa el entrenador en sus planes. Ignora lo demás."),
    limite: z.int().min(1).max(50).default(10).describe("Resultados por búsqueda."),
  }),
  async hacer(contexto, { textos, grupo, material, habituales, limite }) {
    if (habituales) {
      const { ejercicios } = await contexto.pedir<IndiceEjercicios>(
        "GET",
        "/ejercicios/indice/frecuentes",
      )
      return { habituales: ejercicios.map(fila) }
    }
    if (!textos?.length && !grupo && !material)
      throw new ErrorDeHerramienta("Di qué buscar: textos, grupo o material.")
    const preferidos = await leerHabituales(contexto)
    let catalogo: Promise<FilaDeCatalogo[]> | undefined
    const busquedas = await porTandas(textos?.length ? textos : [""], async (texto) => {
      const buscar = [texto.trim(), material?.trim()].filter(Boolean).join(" ").slice(0, 120)
      const { ejercicios: filas, total } = await buscarEnCatalogo(contexto, {
        buscar,
        grupoPrincipal: grupo,
        limite: 100,
      })
      if (total === 0) {
        // Una errata («sentadila») deja la búsqueda vacía: se compara con todo el catálogo.
        const todos = await (catalogo ??= catalogoEntero(contexto))
        const parecidos = soloParecidos(
          buscar,
          todos.filter((e) => !grupo || e.grupoPrincipal === grupo),
        )
        return sinVacios({
          busqueda: texto || null,
          parecidos: ordenarPorParecido(buscar, parecidos, preferidos)
            .slice(0, limite)
            .map((e) => fila(e.fila)),
          aviso:
            parecidos.length > 0
              ? "Nada con esas palabras exactas. Estos son los que más se parecen."
              : "Nada con esas palabras. Prueba con menos o con otro nombre.",
        })
      }
      const ejercicios = ordenarPorParecido(buscar, filas, preferidos).slice(0, limite)
      return sinVacios({
        busqueda: texto || null,
        ejercicios: ejercicios.map((e) => fila(e.fila)),
        aviso:
          total > ejercicios.length
            ? `Hay ${total - ejercicios.length} más. Afina la búsqueda o sube limite.`
            : null,
      })
    })
    return { busquedas }
  },
})

const crearEjercicio = herramienta({
  nombre: "crear_ejercicio",
  titulo: "Añadir un ejercicio al catálogo",
  descripcion:
    "Añade un ejercicio que no exista en el catálogo; quedará disponible para todos los planes, sin vídeo. Búscalo antes con buscar_ejercicios. Las instrucciones las leerá el cliente: escríbelas claras y sin consejos médicos.",
  tipo: "escritura",
  roles: SOLO_ENTRENADOR,
  entrada: z.strictObject({
    nombre: z
      .string()
      .describe('Con su material, como los demás: "Remo inclinado con mancuernas".'),
    grupo: GrupoMuscularSchema.describe("Grupo muscular principal."),
    grupos_secundarios: z.array(GrupoMuscularSchema).default([]).describe("Sin el principal."),
    instrucciones: z.string().describe("Cómo se hace, en un párrafo."),
    pasos: z
      .array(z.string().max(200))
      .max(10)
      .default([])
      .describe("Los pasos, hasta 10 frases cortas (200 caracteres cada una)."),
    evita: z.string().optional().describe("El error más habitual, en una frase."),
  }),
  async hacer(contexto, e) {
    const datos = validar(CrearEjercicioSchema, {
      nombre: e.nombre,
      grupoPrincipal: e.grupo,
      gruposSecundarios: e.grupos_secundarios,
      instrucciones: e.instrucciones,
      pasos: e.pasos,
      evita: e.evita ?? null,
    })
    const { ejercicios } = await buscarEnCatalogo(contexto, {
      buscar: datos.nombre,
      estado: "todos",
      limite: 100,
    })
    const existente = elegirPorNombre(datos.nombre, ejercicios)
    if (existente)
      throw new ErrorDeHerramienta(
        existente.estado === "publicado"
          ? `Ya existe «${existente.nombre}» (${existente.id}). Usa ese.`
          : `«${existente.nombre}» existe, pero está retirado. El entrenador puede reponerlo desde Ejercicios en la app.`,
      )
    const creado = await contexto.pedir<Ejercicio>("POST", "/ejercicios", datos)
    return { hecho: `«${creado.nombre}» ya está en el catálogo.`, id: creado.id }
  },
})

export const HERRAMIENTAS_DE_EJERCICIOS = [buscarEjercicios, crearEjercicio]
