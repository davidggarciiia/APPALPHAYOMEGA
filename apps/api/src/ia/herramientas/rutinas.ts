import {
  EditarRutinaSchema,
  GuardarRutinaSchema,
  type ListadoRutinas,
  type RutinaGuardada,
} from "@alpha-omega/shared"
import { z } from "zod"

import { ErrorDeHerramienta, herramienta, validar } from "../herramienta.js"
import { consulta, recortar, sinVacios } from "./ayuda-seguimiento.js"
import { leerBase } from "./base-de-plan.js"
import { fichasDeEjercicios } from "./ejercicios-por-nombre.js"
import { conIdsPropios } from "./identificadores.js"
import { avisosDeKilos } from "./kilos.js"
import { leerRutina } from "./lecturas-entreno.js"
import { escribirSesiones, SesionesEscritas } from "./pauta.js"
import { DIAS, contar, plegar } from "./texto-entreno.js"

const SOLO_ENTRENADOR = ["entrenador"] as const

const verRutinas = herramienta({
  nombre: "ver_rutinas",
  titulo: "Ver las rutinas guardadas",
  descripcion:
    "La biblioteca de rutinas (plantillas) del entrenador. Sin rutina_id las lista por nombre con sus días. Con rutina_id devuelve esa rutina entera, escrita igual que la piden guardar_rutina y publicar_plan. Para ponérsela a un cliente usa publicar_plan con su rutina_id.",
  tipo: "lectura",
  roles: SOLO_ENTRENADOR,
  entrada: z.strictObject({
    rutina_id: z.uuid().optional().describe("Para ver una entera."),
    buscar: z.string().max(120).optional().describe("Parte del nombre, con sus tildes."),
    desde: z.int().min(0).default(0).describe("Cuántas saltarse, para ver las siguientes."),
  }),
  async hacer(contexto, { rutina_id, buscar, desde }) {
    if (rutina_id) {
      const rutina = await leerRutina(contexto, rutina_id)
      const fichas = await fichasDeEjercicios(
        contexto,
        rutina.patron.sesiones.flatMap((s) => s.ejercicios.map((e) => e.ejercicioId)),
      )
      return {
        rutina: rutina.nombre,
        rutina_id,
        revision: rutina.revision,
        sesiones: escribirSesiones(rutina.patron, (e) => fichas.get(e)?.nombre ?? e),
      }
    }
    const { rutinas, total } = await contexto.pedir<ListadoRutinas>(
      "GET",
      `/entrenamiento/rutinas${consulta({ buscar: buscar?.trim() || undefined, limite: 30, desplazamiento: desde })}`,
    )
    const { visibles, aviso } = recortar(rutinas, 30, Math.max(0, total - desde))
    return sinVacios({
      total,
      rutinas: visibles.map((r) => ({
        rutina: r.nombre,
        rutina_id: r.id,
        revision: r.revision,
        sesiones: r.patron.sesiones.map(
          (s) =>
            `${DIAS[s.diaSemana - 1]}: ${s.nombre} (${contar(s.ejercicios.length, "ejercicio")})`,
        ),
      })),
      aviso: aviso && `${aviso} Repite con desde: ${desde + visibles.length}.`,
    })
  },
})

const guardarRutina = herramienta({
  nombre: "guardar_rutina",
  titulo: "Guardar o cambiar una rutina",
  descripcion:
    "Guarda una rutina en la biblioteca del entrenador para reutilizarla con varios clientes. No le llega a nadie: para eso está publicar_plan. Para cambiar una que ya existe envía rutina_id y revision (de ver_rutinas) con las sesiones enteras, o solo el nombre para renombrarla; los planes ya publicados no cambian. También puede salir de un plan publicado (plan_id), sin los kilos de ese cliente.",
  tipo: "escritura",
  roles: SOLO_ENTRENADOR,
  entrada: z.strictObject({
    nombre: z.string().max(120).optional().describe('Obligatorio al crear: "Fuerza · 3 días".'),
    sesiones: SesionesEscritas.optional().describe("Una entrada por sesión de la semana."),
    plan_id: z
      .uuid()
      .optional()
      .describe("En lugar de sesiones: copiar la semana tipo de un plan, sin sus kilos."),
    rutina_id: z.uuid().optional().describe("Solo para cambiar una rutina que ya existe."),
    revision: z
      .int()
      .optional()
      .describe("Con rutina_id: la revisión que leíste, para no pisar cambios hechos en la app."),
  }),
  async hacer(contexto, { nombre, sesiones, plan_id, rutina_id, revision }) {
    if (rutina_id && revision === undefined)
      throw new ErrorDeHerramienta("Lee antes la rutina con ver_rutinas y envía su revision.")
    const anterior = rutina_id ? await leerRutina(contexto, rutina_id) : null
    if (anterior && anterior.revision !== revision)
      throw new ErrorDeHerramienta(
        `«${anterior.nombre}» ha cambiado desde que la leíste (revisión ${anterior.revision}). Puede que tu cambio ya esté hecho: vuelve a leerla con ver_rutinas.`,
      )
    const base =
      sesiones || plan_id || !anterior ? await leerBase(contexto, { sesiones, plan_id }) : null
    const titulo = nombre?.trim() || anterior?.nombre
    if (!titulo) throw new ErrorDeHerramienta("Falta el nombre de la rutina.")
    let patron = base?.patron ?? anterior!.patron
    if (plan_id)
      patron = {
        sesiones: patron.sesiones.map((s) => ({
          ...s,
          ejercicios: s.ejercicios.map((e) => ({
            ...e,
            // Sin kilos ni tipo de carga se leería como peso corporal.
            ...(e.series.some((serie) => serie.pesoKg !== null) && {
              tipoCarga: "conCargaExterna" as const,
            }),
            series: e.series.map((serie) => ({ ...serie, pesoKg: null })),
          })),
        })),
      }
    if (base) patron = conIdsPropios(patron, `rutina ${rutina_id ?? titulo}`)

    if (!anterior) {
      const { rutinas } = await contexto.pedir<ListadoRutinas>(
        "GET",
        `/entrenamiento/rutinas${consulta({ buscar: titulo, limite: 30 })}`,
      )
      const igual = rutinas.find((r) => plegar(r.nombre) === plegar(titulo))
      if (igual?.patron.sesiones[0]!.id === patron.sesiones[0]!.id)
        return { hecho: `«${titulo}» ya estaba guardada así.`, rutina_id: igual.id }
      if (igual)
        throw new ErrorDeHerramienta(
          `Ya hay una rutina que se llama «${igual.nombre}» (${igual.id}). Para cambiarla envía su rutina_id; para guardar otra, ponle otro nombre.`,
        )
    }
    const guardada = anterior
      ? await contexto.pedir<RutinaGuardada>(
          "PATCH",
          `/entrenamiento/rutinas/${anterior.id}`,
          validar(EditarRutinaSchema, { nombre: titulo, patron, revision }),
        )
      : await contexto.pedir<RutinaGuardada>(
          "POST",
          "/entrenamiento/rutinas",
          validar(GuardarRutinaSchema, { nombre: titulo, patron }),
        )
    return sinVacios({
      hecho: `«${guardada.nombre}» guardada en la biblioteca. Aún no la tiene ningún cliente.`,
      rutina_id: guardada.id,
      revision: guardada.revision,
      sesiones: guardada.patron.sesiones.map(
        (s) =>
          `${DIAS[s.diaSemana - 1]}: ${s.nombre} (${contar(s.ejercicios.length, "ejercicio")})`,
      ),
      avisos: base && [
        ...avisosDeKilos(
          patron.sesiones.flatMap((s) => s.ejercicios),
          base.nombres,
        ),
        ...base.avisos,
      ],
    })
  },
})

export const HERRAMIENTAS_DE_RUTINAS = [verRutinas, guardarRutina]
