import { randomUUID } from "node:crypto"
import request from "supertest"
import { z } from "zod"
import type { SesionEntrenador } from "@alpha-omega/shared"
import { lunesDeSemana, sumarDias } from "../src/agenda/fechas.js"
import { HERRAMIENTAS_DE_ENTRENAMIENTO } from "../src/ia/herramientas/entrenamiento.js"
import { entornoIa } from "./ia-ayuda.js"

const PREFIJO = "e2e-entrenamiento-ia-entrenamiento"
const PRESS = `${PREFIJO} Press banca con barra`
const REMO = `${PREFIJO} Remo en polea baja`
const PLANCHA = `${PREFIJO} Plancha abdominal`
const CORREO = `nueva@${PREFIJO}.test`

type Fila = Record<string, unknown>
/** Los campos de una entrada, a cualquier profundidad, que la IA vería sin explicación. */
function sinDescribir(esquema: unknown, ruta = ""): string[] {
  if (typeof esquema !== "object" || esquema === null) return []
  const { properties = {}, ...resto } = esquema as { properties?: Record<string, Fila> }
  return [
    ...Object.entries(properties).flatMap(([campo, valor]) => [
      ...(valor.description ? [] : [ruta + campo]),
      ...sinDescribir(valor, `${ruta}${campo}.`),
    ]),
    ...Object.values(resto).flatMap((valor) => sinDescribir(valor, ruta)),
  ]
}
type Publicado = {
  hecho: string
  plan_id: string
  avisos?: string[]
  semana_tipo?: { ejercicios: string[] }[]
  primera_semana: { sesion_id: string; fecha: string }[]
  planes_que_ya_tiene?: string
}

describe("Herramientas de entrenamiento para la IA", () => {
  let entorno: Awaited<ReturnType<typeof entornoIa>>
  let clienteId: string
  let lunes: string

  beforeAll(async () => {
    entorno = await entornoIa("entrenamiento", HERRAMIENTAS_DE_ENTRENAMIENTO)
    clienteId = entorno.ids.cliente!
    lunes = sumarDias(lunesDeSemana(entorno.contexto().hoy), 7)
    const fichas: [string, string, string][] = [
      [PRESS, "pecho", "Baja la barra al pecho."],
      [REMO, "espalda", "Lleva el agarre al ombligo."],
      [PLANCHA, "abdomen", "Mantén el cuerpo recto."],
    ]
    for (const [nombre, grupo, instrucciones] of fichas)
      await entorno.usar("crear_ejercicio", { nombre, grupo, instrucciones })
  })
  afterAll(async () => {
    await entorno?.cerrar()
  })

  const sesiones = [
    {
      dia: "lunes",
      nombre: "Torso",
      ejercicios: [
        { ejercicio: PLANCHA, seccion: "calentamiento", segundos: 30 },
        // Sin mayúsculas ni conectores: como lo escribiría una persona.
        {
          ejercicio: `${PREFIJO} press BANCA barra`,
          series: 3,
          reps: "6-8",
          kg: 60,
          rir: 2,
          descanso: "2 min",
          compuesto: true,
        },
        { ejercicio: REMO, series: 3, reps: 10 },
      ],
    },
    {
      dia: 4,
      nombre: "Torso ligero",
      ejercicios: [{ ejercicio: PRESS, series: 2, reps: 12, kg: 40 }],
    },
  ]
  const encargo = (cambios: Fila = {}): Fila => ({
    cliente_id: clienteId,
    nombre: "Bloque de fuerza",
    empieza: lunes,
    semanas: 3,
    sesiones,
    solo_comprobar: false,
    bloque: {
      objetivos: ["Ganar fuerza"],
      fases: [
        { desde: 1, hasta: 2, nombre: "Construir" },
        { desde: 3, hasta: 3, nombre: "Descarga", carga_porcentaje: 90 },
      ],
    },
    ...cambios,
  })
  const planes = (id = clienteId): Promise<number> =>
    entorno.prisma.planEntrenamiento.count({ where: { clienteId: id } })

  /** El cliente envía la sesión con todas sus series hechas como se pautaron. */
  async function enviar(
    sesionId: string,
    nota: string | null = null,
    revisionBorrador = 0,
  ): Promise<void> {
    const http = entorno.app.getHttpServer()
    const { body } = await request(http)
      .get(`/entrenamiento/sesiones/${sesionId}`)
      .set(entorno.como("cliente"))
      .expect(200)
    const { prescripcion, revisionPrescripcion } = body as SesionEntrenador
    await request(http)
      .post(`/entrenamiento/sesiones/${sesionId}/enviar`)
      .set(entorno.como("cliente"))
      .send({
        operacionId: randomUUID(),
        revisionPrescripcion,
        revisionBorrador,
        registro: {
          notas: nota,
          series: prescripcion.ejercicios.flatMap((e) =>
            e.series.map((s) => ({
              serieId: s.id,
              tipoMedicion: s.tipoMedicion,
              pesoKg: e.tipoCarga === "sinCarga" ? null : (s.pesoKg ?? 35),
              ...(s.tipoMedicion === "repeticiones"
                ? { repeticiones: s.repeticiones, rir: 2 }
                : s.tipoMedicion === "tiempo"
                  ? { segundos: s.segundos }
                  : { metros: s.metros }),
              hecha: true,
            })),
          ),
        },
      })
      .expect(200)
  }

  /** El cliente abre la sesión y guarda, sin enviarla. */
  async function empezar(sesionId: string): Promise<void> {
    await request(entorno.app.getHttpServer())
      .put(`/entrenamiento/sesiones/${sesionId}/borrador`)
      .set(entorno.como("cliente"))
      .send({
        operacionId: randomUUID(),
        revisionPrescripcion: (await verSesion(sesionId)).revision,
        revisionBorrador: 0,
        registro: { notas: "Empiezo", series: [] },
      })
      .expect(200)
  }

  it("solo las tiene el entrenador, con nombres únicos y campos explicados", () => {
    const nombres = HERRAMIENTAS_DE_ENTRENAMIENTO.map((h) => h.nombre)
    expect(new Set(nombres).size).toBe(nombres.length)
    for (const { nombre, roles, entrada } of HERRAMIENTAS_DE_ENTRENAMIENTO) {
      expect(nombre).toMatch(/^[a-z]+(_[a-z]+)*$/)
      expect(roles).toEqual(["entrenador"])
      expect(entrada.safeParse({ campo_inventado: 1 }).success).toBe(false)
      expect([nombre, sinDescribir(z.toJSONSchema(entrada, { io: "input" }))]).toEqual([nombre, []])
    }
  })

  it("la API también las rechaza si las usa un nutricionista", async () => {
    const publicar = HERRAMIENTAS_DE_ENTRENAMIENTO.find((h) => h.nombre === "publicar_plan")!
    await expect(
      publicar.hacer(entorno.contexto("nutricionista"), publicar.entrada.parse(encargo()) as never),
    ).rejects.toThrow()
    expect(await planes()).toBe(0)
  })

  it("sin decir nada, solo comprueba", async () => {
    const nada = expect.stringMatching(/^Nada todavía/)
    const alta = { nombre: "Nuria", correo: CORREO }
    expect(await entorno.usar("crear_cliente", alta)).toMatchObject({
      hecho: nada,
      correo_de_activacion: `Se enviará a ${CORREO}`,
    })
    expect(await entorno.prisma.usuario.count({ where: { email: CORREO } })).toBe(0)

    expect(
      await entorno.usar("publicar_plan", encargo({ solo_comprobar: undefined })),
    ).toMatchObject({ hecho: nada })
    expect(await planes()).toBe(0)
  })

  it("los límites de la entrada dicen qué campo falla", () => {
    const { entrada } = HERRAMIENTAS_DE_ENTRENAMIENTO.find((h) => h.nombre === "publicar_plan")!
    const { error } = entrada.safeParse(encargo({ semanas: 200 }))
    expect(error?.issues.map((i) => i.path)).toEqual([["semanas"]])
  })

  it("un id que no existe dice de dónde sale uno bueno", async () => {
    const id = randomUUID()
    const casos: [string, Fila, string][] = [
      ["ver_plan", { plan_id: id }, "ver_cliente"],
      ["ver_sesion", { sesion_id: id }, "ver_sesiones"],
      ["ver_rutinas", { rutina_id: id }, "ver_rutinas"],
      [
        "atender_molestia",
        { molestia_id: id, respuesta: "Para", solo_comprobar: false },
        "ver_molestias",
      ],
    ]
    for (const [nombre, entrada, pista] of casos)
      await expect(entorno.usar(nombre, entrada)).rejects.toThrow(pista)
  })

  it("da de alta, corrige, da de baja y reactiva a un cliente", async () => {
    const alta = await entorno.usar<{ cliente_id: string; correo_de_activacion: string }>(
      "crear_cliente",
      {
        nombre: "Nuria",
        apellidos: "Prueba",
        correo: CORREO,
        telefono: "600 000 000",
        solo_comprobar: false,
      },
    )
    expect(alta.correo_de_activacion).toMatch(/NO ha salido|Enviado a/)
    await expect(
      entorno.usar("crear_cliente", { nombre: "Nuria", correo: CORREO }),
    ).rejects.toThrow("ya es de Nuria Prueba")
    await expect(
      entorno.usar("crear_cliente", { nombre: "Nuria", correo: "sin-arroba" }),
    ).rejects.toThrow("email")

    const lista = await entorno.usar<{ clientes: Fila[] }>("buscar_clientes", { texto: "nuria pr" })
    expect(lista.clientes).toEqual([
      expect.objectContaining({ cliente_id: alta.cliente_id, estado: "pendiente" }),
    ])
    // Un correo corregido deja sin valor el enlace anterior; al reenviarlo se ve a dónde irá.
    const corregido = `nuria@${PREFIJO}.test`
    expect(
      await entorno.usar("editar_cliente", {
        cliente_id: alta.cliente_id,
        sexo: "mujer",
        correo: corregido,
      }),
    ).toMatchObject({ correo: corregido, aviso: expect.stringContaining("reenviar_activacion") })
    expect(
      await entorno.usar("cambiar_acceso_cliente", {
        cliente_id: alta.cliente_id,
        accion: "reenviar_activacion",
      }),
    ).toMatchObject({ pasaria: expect.stringContaining(`un enlace nuevo a ${corregido}`) })
    const ficha = await entorno.usar<Fila>("ver_cliente", { cliente_id: alta.cliente_id })
    expect(ficha).toMatchObject({
      cliente: "Nuria Prueba",
      telefono: "600 000 000",
      sexo: "mujer",
      plan_actual: "no tiene",
      no_consta: expect.stringContaining("sus objetivos"),
    })

    const acceso = (accion: string) =>
      entorno.usar<{ estado: string }>("cambiar_acceso_cliente", {
        cliente_id: alta.cliente_id,
        accion,
        solo_comprobar: false,
      })
    expect((await acceso("desactivar")).estado).toMatch(/^desactivado/)
    await expect(
      entorno.usar("publicar_plan", encargo({ cliente_id: alta.cliente_id })),
    ).rejects.toThrow("de baja")
    expect((await acceso("reactivar")).estado).toMatch(/^pendiente/)
  })

  it("busca varios ejercicios a la vez y no crea uno que ya existe", async () => {
    const { busquedas } = await entorno.usar<{ busquedas: { ejercicios?: Fila[] }[] }>(
      "buscar_ejercicios",
      { textos: [`${PREFIJO} press`, `${PREFIJO} polea`] },
    )
    expect(busquedas.map((b) => b.ejercicios?.map((e) => e.nombre))).toEqual([[PRESS], [REMO]])
    const errata = await entorno.usar<{ busquedas: { parecidos: Fila[]; aviso: string }[] }>(
      "buscar_ejercicios",
      { textos: [`${PREFIJO} pres banka`] },
    )
    expect(errata.busquedas[0]!.parecidos[0]).toMatchObject({ nombre: PRESS })
    expect(errata.busquedas[0]!.aviso).toContain("más se parecen")
    await expect(
      entorno.usar("crear_ejercicio", {
        nombre: `${PREFIJO} press de banca con barra`,
        grupo: "pecho",
        instrucciones: "Repetido",
      }),
    ).rejects.toThrow("Ya existe")
  })

  it("con nombres sin resolver no escribe nada y propone los parecidos de todos", async () => {
    const intento = entorno.usar(
      "publicar_plan",
      encargo({
        sesiones: [
          {
            dia: "lunes",
            nombre: "A",
            ejercicios: [
              { ejercicio: `${PREFIJO} press banca`, series: 3, reps: 8 },
              { ejercicio: `${PREFIJO} plnacha abdominl`, series: 3, segundos: 30 },
              { ejercicio: REMO, reps: 10 },
            ],
          },
        ],
      }),
    )
    const error = await intento.then(
      () => "",
      (e: Error) => e.message,
    )
    expect(error).toContain(`«${PRESS}»`)
    expect(error).toContain(`«${PLANCHA}»`)
    expect(error).toContain("falta el número de series")
    expect(await planes()).toBe(0)
  })

  it("guarda una rutina una sola vez, la edita con su revisión y la lee igual", async () => {
    const nombre = "Rutina IA de prueba"
    const guardada = await entorno.usar<{ rutina_id: string; revision: number }>("guardar_rutina", {
      nombre,
      sesiones,
    })
    const repetida = await entorno.usar<Fila>("guardar_rutina", { nombre, sesiones })
    expect(repetida.rutina_id).toBe(guardada.rutina_id)
    await expect(
      entorno.usar("guardar_rutina", { nombre, sesiones: sesiones.slice(0, 1) }),
    ).rejects.toThrow("Ya hay una rutina")

    const leida = await entorno.usar<{ revision: number; sesiones: Fila[] }>("ver_rutinas", {
      rutina_id: guardada.rutina_id,
    })
    expect(leida.sesiones).toHaveLength(2)
    const cambio = {
      rutina_id: guardada.rutina_id,
      revision: leida.revision,
      sesiones: leida.sesiones.slice(0, 1),
    }
    await entorno.usar("guardar_rutina", cambio)
    await expect(entorno.usar("guardar_rutina", cambio)).rejects.toThrow("ha cambiado")
    const lista = await entorno.usar<{ rutinas: { rutina: string; sesiones: string[] }[] }>(
      "ver_rutinas",
      { buscar: nombre },
    )
    expect(lista.rutinas).toEqual([
      expect.objectContaining({ rutina: nombre, sesiones: ["lunes: Torso (3 ejercicios)"] }),
    ])

    const comprobado = await entorno.usar<Publicado>("publicar_plan", {
      cliente_id: clienteId,
      rutina_id: guardada.rutina_id,
      semanas: 2,
      dias: ["viernes"],
      cargas: [{ ejercicio: "remo", kg: 45 }],
      solo_comprobar: true,
    })
    expect(comprobado.semana_tipo).toEqual([
      expect.objectContaining({
        dia: "viernes",
        ejercicios: expect.arrayContaining([expect.stringContaining("3 × 10 · 45 kg")]),
      }),
    ])
    expect(await planes()).toBe(0)
  })

  it("comprueba, publica, no duplica, y sustituye solo si se decide", async () => {
    const previo = await entorno.usar<Publicado>("publicar_plan", encargo({ solo_comprobar: true }))
    expect(previo.semana_tipo?.[0]?.ejercicios).toEqual([
      `[calentamiento] ${PLANCHA}: 1 × 30 s`,
      `${PRESS}: 3 × 6-8 · 60 kg · RIR 2 · descanso 2 min`,
      `${REMO}: 3 × 10 · por calibrar`,
    ])
    const deLaDescarga = expect.stringContaining(`«Descarga» no cambiará los kilos de: ${REMO}`)
    expect(previo.avisos).toEqual([deLaDescarga, expect.stringContaining(`${REMO}: sin kilos`)])
    const raro = await entorno.usar<Publicado>(
      "publicar_plan",
      encargo({
        solo_comprobar: true,
        sesiones: [
          {
            dia: 1,
            nombre: "A",
            ejercicios: [{ ejercicio: PRESS, series: 3, reps: 5, kg: 900, compuesto: true }],
          },
        ],
        bloque: { fases: [{ desde: 3, hasta: 3, nombre: "Descarga", series_porcentaje: 60 }] },
      }),
    )
    expect(raro.avisos).toEqual([
      expect.stringContaining("900 kg no parece posible"),
      expect.stringContaining(`Conservan todas las suyas: ${PRESS}`),
    ])
    expect(await planes()).toBe(0)

    const plan = await entorno.usar<Publicado>("publicar_plan", encargo())
    expect(plan.primera_semana.map((s) => s.fecha)).toEqual([
      `lunes ${lunes}`,
      `jueves ${sumarDias(lunes, 3)}`,
    ])
    const repetido = await entorno.usar<Publicado>("publicar_plan", encargo())
    expect(repetido.plan_id).toBe(plan.plan_id)
    expect(await planes()).toBe(1)

    const otro = encargo({ nombre: "Otro bloque" })
    await expect(entorno.usar("publicar_plan", otro)).rejects.toThrow("Bloque de fuerza")
    expect(await planes()).toBe(1)
    const nuevo = await entorno.usar<Publicado>("publicar_plan", {
      ...otro,
      si_ya_tiene_plan: "sustituir",
    })
    // Volver al primero después de sustituirlo no puede tomarse por una repetición.
    const vuelta = await entorno.usar<Publicado>(
      "publicar_plan",
      encargo({ si_ya_tiene_plan: "sustituir" }),
    )
    expect(new Set([plan.plan_id, nuevo.plan_id, vuelta.plan_id]).size).toBe(3)

    // El sustituido ya no aparece por ningún lado: solo queda el último.
    const ficha = await entorno.usar<Fila>("ver_cliente", { cliente_id: clienteId })
    expect(ficha).toMatchObject({
      plan_actual: "no tiene",
      plan_siguiente: {
        plan_id: vuelta.plan_id,
        quedan: `6 entrenos sin empezar desde mañana, hasta el ${sumarDias(lunes, 17)}`,
      },
    })
    expect(ficha.otros_planes).toBeUndefined()

    const leido = await entorno.usar<{ sesiones: Fila[]; plan_id: string }>("ver_plan", {
      cliente_id: clienteId,
    })
    expect(leido.plan_id).toBe(vuelta.plan_id)
    expect(leido).toMatchObject({
      plan: "Bloque de fuerza",
      bloque: { objetivos: ["Ganar fuerza"] },
    })
    // Lo leído se puede reenviar tal cual: es el mismo plan.
    const reenviado = await entorno.usar<Publicado>(
      "publicar_plan",
      encargo({ sesiones: leido.sesiones }),
    )
    expect(reenviado.plan_id).toBe(vuelta.plan_id)

    const bloque = await entorno.usar<{ bloque: Fila }>("editar_bloque", {
      plan_id: vuelta.plan_id,
      solo_comprobar: false,
      cambios: { pasos_diarios: 9000 },
    })
    expect(bloque.bloque).toMatchObject({ objetivos: ["Ganar fuerza"], pasos_diarios: 9000 })
  })

  it("repite un plan a otro cliente, y lo guarda como rutina sin sus kilos", async () => {
    const { plan_id } = await entorno.usar<{ plan_id: string }>("ver_plan", {
      cliente_id: clienteId,
    })
    const otro = entorno.ids.otro!
    const copia = {
      cliente_id: otro,
      plan_id,
      nombre: "Copia",
      semanas: 2,
      empieza: lunes,
      solo_comprobar: false,
    }
    // Dos a la vez, como cuando la IA reintenta sin esperar la respuesta.
    const [una, dos] = await Promise.all([
      entorno.usar<Publicado>("publicar_plan", copia),
      entorno.usar<Publicado>("publicar_plan", copia),
    ])
    expect(una.plan_id).toBe(dos.plan_id)
    expect(await planes(otro)).toBe(1)
    // La descarga era la tercera semana y aquí no cabe.
    expect(await entorno.usar("ver_plan", { cliente_id: otro })).toMatchObject({
      bloque: { fases: [{ desde: 1, hasta: 2, nombre: "Construir" }] },
      sesiones: [{ ejercicios: [{}, { kg: 60 }, {}] }, {}],
    })
    await entorno.usar("publicar_plan", {
      ...copia,
      nombre: "Segundo",
      si_ya_tiene_plan: "mantener_los_dos",
    })
    expect(await planes(otro)).toBe(2)

    const { rutina_id } = await entorno.usar<{ rutina_id: string }>("guardar_rutina", {
      nombre: "Desde un plan",
      plan_id,
    })
    const rutina = await entorno.usar<{ sesiones: { ejercicios: Fila[] }[] }>("ver_rutinas", {
      rutina_id,
    })
    expect(rutina.sesiones[0]!.ejercicios[1]).toMatchObject({ reps: "6-8", carga: "libre" })
    expect(JSON.stringify(rutina)).not.toContain('"kg"')
  })

  type Pendiente = { revision: number; ejercicios: { pauta: string }[] }
  const verSesion = <T = Pendiente>(sesion_id: string): Promise<T> =>
    entorno.usar<T>("ver_sesion", { sesion_id })
  async function idsDe(semana: string): Promise<string[]> {
    const { sesiones: filas } = await entorno.usar<{ sesiones: { sesion_id: string }[] }>(
      "ver_sesiones",
      { cliente_id: clienteId, desde: semana },
    )
    return filas.map((s) => s.sesion_id)
  }

  it("ajusta una sesión y las siguientes guardando la proporción de la descarga", async () => {
    const [primera] = await idsDe(lunes)
    const [descarga] = await idsDe(sumarDias(lunes, 14))
    expect(
      await entorno.usar("ajustar_sesion", {
        sesion_id: primera,
        revision: (await verSesion(primera!)).revision,
        cambios: [{ ejercicio: "press", kg: 900 }],
      }),
    ).toMatchObject({ avisos: [expect.stringContaining("900 kg es mucho más que los 60 kg")] })
    expect((await verSesion(descarga!)).ejercicios[1]!.pauta).toContain("54 kg")
    const { revision } = await verSesion(primera!)
    const ajuste = {
      sesion_id: primera,
      revision,
      solo_comprobar: false,
      alcance: "esta_y_siguientes",
      cambios: [
        { ejercicio: "press", kg: 70 },
        { ejercicio: 3, kg: 40, series: 4 },
      ],
      anadir: [{ ejercicio: PLANCHA, seccion: "final", segundos: 45 }],
    }
    const previo = await entorno.usar<{ cambiarian: unknown[] }>("ajustar_sesion", {
      ...ajuste,
      solo_comprobar: true,
    })
    expect(previo.cambiarian).toHaveLength(3)
    expect((await verSesion(primera!)).revision).toBe(revision)

    const hecho = await entorno.usar<Fila>("ajustar_sesion", ajuste)
    expect(hecho).toMatchObject({ hecho: "3 sesiones cambiadas." })
    expect(hecho.no_cambiadas).toBeUndefined()
    const pautas = (await verSesion(primera!)).ejercicios.map((e) => e.pauta)
    expect(pautas[1]).toContain("70 kg")
    expect(pautas[2]).toBe("4 × 10 · 40 kg")
    expect(pautas[3]).toBe("1 × 45 s")
    expect((await verSesion(descarga!)).ejercicios[1]!.pauta).toContain("63 kg")
    // Repetir la misma llamada no vuelve a aplicarla.
    await expect(entorno.usar("ajustar_sesion", ajuste)).rejects.toThrow("vuelve a leerla")

    // El plan sigue escrito con los kilos del primer día: se dice, con los que tocan ahora.
    const plan = await entorno.usar<{ kilos_ahora: string[] }>("ver_plan", {
      cliente_id: clienteId,
    })
    expect(plan.kilos_ahora).toEqual([
      `Torso · ${PRESS}: empezó con 60 kg; pautado el ${lunes}: 70 kg`,
      `Torso · ${REMO}: empezó sin kilos fijados; pautado el ${lunes}: 40 kg`,
    ])
  })

  it("mueve un entreno dentro de su semana y no fuera de ella", async () => {
    const [, jueves] = await idsDe(lunes)
    const mover = (fecha: string, solo_comprobar = false) =>
      entorno.usar<Fila>("mover_sesion", { sesion_id: jueves, fecha, solo_comprobar })
    await expect(mover(sumarDias(lunes, 8))).rejects.toThrow("dentro de su semana")
    expect(await mover(lunes, true)).toMatchObject({ avisos: ["Ese día ya tiene: Torso."] })
    expect(await mover(sumarDias(lunes, 4))).toMatchObject({ hecho: "Entreno movido." })
    expect(await verSesion(jueves!)).toMatchObject({
      fecha: `viernes ${sumarDias(lunes, 4)}`,
      movida_desde: sumarDias(lunes, 3),
    })
  })

  it("lee lo hecho, comenta sin duplicar, atiende la molestia y ve la progresión", async () => {
    const [primera, segunda] = await idsDe(lunes)
    await expect(
      entorno.usar("comentar_sesion", { sesion_id: primera, texto: "Bien" }),
    ).rejects.toThrow("aún no ha enviado")
    await empezar(segunda!)
    const agenda = await entorno.usar<{ sesiones: Fila[] }>("ver_sesiones", {
      cliente_id: clienteId,
      desde: lunes,
    })
    expect(agenda.sesiones.map((s) => s.estado)).toEqual(["pendiente", "empezado, sin enviar"])
    expect(await verSesion(segunda!)).toMatchObject({ estado: "empezado, sin enviar" })
    await enviar(primera!, "Me costó el remo")
    await request(entorno.app.getHttpServer())
      .post(`/entrenamiento/sesiones/${primera}/molestias`)
      .set(entorno.como("cliente"))
      .send({
        operacionId: randomUUID(),
        ejercicioPrescritoId: null,
        serie: null,
        zona: "hombro",
        intensidad: 4,
        sintomas: ["va_a_mas"],
        nota: "Al bajar",
      })
      .expect(201)

    const vista = await verSesion<{
      ejercicios: Fila[]
      molestias: { molestia_id: string }[]
      nota_del_cliente: string
    }>(primera!)
    expect(vista).toMatchObject({ nota_del_cliente: "Me costó el remo", series_hechas: "9 de 9" })
    expect(vista.ejercicios[1]).toMatchObject({
      pauta: expect.stringContaining("70 kg"),
      hecho: "70 kg × 6 (RIR 2), 70 kg × 6 (RIR 2), 70 kg × 6 (RIR 2)",
    })
    expect(vista.molestias).toEqual([
      expect.objectContaining({ zona: "Hombro", nota_del_cliente: "Al bajar" }),
    ])
    await expect(
      entorno.usar("ajustar_sesion", { sesion_id: primera, revision: 1, nombre: "Otra" }),
    ).rejects.toThrow("no se puede cambiar")

    const comentario = {
      sesion_id: primera,
      texto: "Muy buen press",
      ejercicio: "press",
      marcar_revisada: true,
      solo_comprobar: false,
    }
    await entorno.usar("comentar_sesion", comentario)
    await entorno.usar("comentar_sesion", comentario)
    expect(await entorno.prisma.comentarioSesion.count({ where: { sesionId: primera } })).toBe(1)

    const { molestia_id } = vista.molestias[0]!
    const respuesta = { molestia_id, respuesta: "Baja el peso el jueves." }
    expect(await entorno.usar("atender_molestia", respuesta)).toMatchObject({
      hecho: expect.stringMatching(/^Nada todavía/),
      molestia: { zona: "Hombro", nota_del_cliente: "Al bajar" },
      leera: respuesta.respuesta,
    })
    expect(await entorno.prisma.molestia.findUnique({ where: { id: molestia_id } })).toMatchObject({
      estado: "abierta",
    })
    await entorno.usar("atender_molestia", { ...respuesta, solo_comprobar: false })
    expect(await entorno.usar("ver_molestias", { cliente_id: clienteId })).toMatchObject({
      resumen: "No tiene molestias abiertas.",
    })

    await enviar(segunda!, null, 1)
    const cartera = await entorno.usar<{ ejercicios: Fila[] }>("ver_progresion", {
      cliente_id: clienteId,
    })
    expect(cartera.ejercicios.map((e) => e.ejercicio).sort()).toEqual([PRESS, REMO].sort())
    const press = await entorno.usar<{ ultimas_sesiones: Fila[] }>("ver_progresion", {
      cliente_id: clienteId,
      ejercicio: "press banca",
    })
    expect(press.ultimas_sesiones).toHaveLength(2)
    expect(press.ultimas_sesiones[1]).toMatchObject({ fecha: lunes, sesion_id: primera })

    // Copiar el plan del primer día haría retroceder: se compara con lo que ya mueve (70 kg).
    const siguiente = await entorno.usar<Publicado>("publicar_plan", {
      cliente_id: clienteId,
      plan_id: (await entorno.usar<Publicado>("ver_plan", { cliente_id: clienteId })).plan_id,
      nombre: "Siguiente",
      cargas: [
        { ejercicio: "press", kg: 40 },
        { ejercicio: "remo", kg: 45 },
      ],
    })
    expect(siguiente.avisos).toEqual([
      expect.stringContaining("40 kg es mucho menos que su mejor marca reciente, 70 kg × 6"),
    ])
  })

  it("en la semana en curso separa lo que ya tocaba, y dice qué plan se ha sustituido", async () => {
    const { hoy } = entorno.contexto()
    const otro = entorno.ids.otro!
    const actual = encargo({
      cliente_id: otro,
      nombre: "Actual",
      empieza: hoy,
      sesiones: [
        { ...sesiones[1], dia: "lunes" },
        { ...sesiones[1], dia: "domingo" },
      ],
      si_ya_tiene_plan: "mantener_los_dos",
    })
    await entorno.usar("publicar_plan", actual)
    const resumen = await entorno.usar<{ necesitan_atencion?: Fila[]; van_bien?: Fila[] }>(
      "resumen_semanal",
    )
    const fila = [...(resumen.necesitan_atencion ?? []), ...(resumen.van_bien ?? [])].find(
      (f) => f.cliente_id === otro,
    )
    const tocaban = hoy === lunesDeSemana(hoy) ? 0 : 1
    expect(fila?.entrenos).toBe(`0 enviados de ${tocaban} hasta hoy, ${2 - tocaban} por hacer`)

    await entorno.usar("publicar_plan", {
      ...actual,
      nombre: "Nuevo",
      empieza: lunes,
      si_ya_tiene_plan: "sustituir",
    })
    expect(await entorno.usar("ver_cliente", { cliente_id: otro })).toMatchObject({
      plan_actual: { nombre: "Actual", sustituido: `por «Nuevo» desde el ${lunes}` },
      plan_siguiente: { nombre: "Nuevo" },
    })
  })

  it("resume la semana y marca solo las notificaciones ya vistas", async () => {
    // Todavía no ha empezado: cuenta quién tiene entrenos, no quién va bien o mal.
    type Futura = { con_entrenos: Fila[]; sin_entrenos: Fila[] }
    const futura = await entorno.usar<Futura>("resumen_semanal", { fecha: lunes })
    expect(futura).not.toHaveProperty("van_bien")
    expect(futura.con_entrenos).toContainEqual(
      expect.objectContaining({ cliente_id: clienteId, entrenos: 2 }),
    )
    const despues = await entorno.usar<Futura>("resumen_semanal", { fecha: sumarDias(lunes, 28) })
    expect(despues.sin_entrenos).toContainEqual(
      expect.objectContaining({
        cliente_id: clienteId,
        motivo: expect.stringContaining("necesita un plan"),
      }),
    )

    type Novedades = { consultado_en: string; clientes?: { cliente_id: string }[] }
    const antes = await entorno.usar<Novedades>("ver_novedades")
    expect(antes.clientes?.map((c) => c.cliente_id)).toEqual([clienteId])
    const marcar = (consultado_en: string) =>
      entorno.usar<Fila>("marcar_novedades_leidas", { cliente_ids: [clienteId], consultado_en })
    expect(await marcar("2026-01-01T00:00:00.000Z")).toMatchObject({
      sin_marcar_por_tener_algo_nuevo: [{ cliente_id: clienteId }],
    })
    expect(await marcar(antes.consultado_en)).toMatchObject({
      hecho: expect.stringMatching(/^Marcadas como leídas: \d/),
    })
    expect(await entorno.usar<Novedades>("ver_novedades")).toMatchObject({
      resumen: "No hay notificaciones sin leer.",
    })
  })
})
