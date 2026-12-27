import { randomUUID } from "node:crypto"
import { jest } from "@jest/globals"
import { SesionesService } from "../src/entrenamiento/sesiones.service.js"
import { ConsentimientoService } from "../src/identity/consentimiento.service.js"
import request from "supertest"
import {
  BorradorSchema,
  ListadoAnterioresSchema,
  ListadoSesionesSchema,
  PREFERENCIA_INICIOS,
  PautaSemanalSchema,
  PREFERENCIA_REVISION,
  RevisionEntrenadorSchema,
  SemanaPersonalSchema,
  PlanAsignadoSchema,
  ResultadoEntrenamientoSchema,
  type GuardarBorrador,
  VERSION_CONSENTIMIENTO,
  ErrorDeApiSchema,
} from "@alpha-omega/shared"
import { entornoEntrenamiento } from "./entrenamiento-ayuda.js"
import { esperarPausa } from "./concurrencia-ayuda.js"

describe("Borrador privado y envío atómico", () => {
  let entorno: Awaited<ReturnType<typeof entornoEntrenamiento>>
  beforeAll(async () => {
    entorno = await entornoEntrenamiento("registro")
  })
  afterAll(async () => {
    await entorno?.cerrar()
  })
  async function preparar() {
    const datos = entorno.plan()
    const respuesta = await request(entorno.app.getHttpServer())
      .post(`/entrenamiento/clientes/${entorno.ids.cliente}/planes`)
      .set(entorno.como("entrenador"))
      .send(datos)
      .expect(201)
    const id = PlanAsignadoSchema.parse(respuesta.body).sesiones[0]!.agenda.id
    const series = datos.patron.sesiones[0]!.ejercicios[0]!.series
    const borrador: GuardarBorrador = {
      operacionId: randomUUID(),
      revisionPrescripcion: 0,
      revisionBorrador: 0,
      registro: {
        notas: "Nota privada",
        series: [
          {
            serieId: series[0]!.id,
            tipoMedicion: "repeticiones",
            pesoKg: 22.5,
            repeticiones: 8,
            hecha: true,
          },
          {
            serieId: series[1]!.id,
            tipoMedicion: "tiempo",
            pesoKg: null,
            segundos: 99,
            hecha: false,
          },
        ],
      },
    }
    return { id, semana: datos.semanaInicial, borrador, base: `/entrenamiento/sesiones/${id}` }
  }
  it("lleva la prescripción del diseño hasta el resultado: partes, RIR, check-in y cierre", async () => {
    const { app, como } = entorno
    const datos = entorno.plan()
    const sesion = datos.patron.sesiones[0]!
    const ejercicio = sesion.ejercicios[0]!
    const primera = ejercicio.series[0]!
    Object.assign(sesion, {
      duracion: "100–115 min",
      nota: "Banca: 60 kg de inicio para 4×6",
      partes: { calentamiento: "8–10", fuerza: "70–85", cardio: "15", calma: "5" },
    })
    Object.assign(ejercicio, {
      seccion: "principal",
      rir: { min: 2, max: 3 },
      descanso: "2–3 min",
      subidaKg: 2.5,
      alternativas: ["Press en multipower"],
      compuesto: true,
    })
    if (primera.tipoMedicion === "repeticiones") Object.assign(primera, { repeticionesMax: 12 })
    const asignado = await request(app.getHttpServer())
      .post(`/entrenamiento/clientes/${entorno.ids.cliente}/planes`)
      .set(como("entrenador"))
      .send(datos)
      .expect(201)
    const id = PlanAsignadoSchema.parse(asignado.body).sesiones[0]!.agenda.id
    const base = `/entrenamiento/sesiones/${id}`
    const leida = await request(app.getHttpServer()).get(base).set(como("cliente")).expect(200)
    expect(leida.body.prescripcion).toMatchObject({
      duracion: "100–115 min",
      partes: { fuerza: "70–85" },
      ejercicios: [{ rir: { min: 2, max: 3 }, descanso: "2–3 min", subidaKg: 2.5 }],
    })
    expect(leida.body.prescripcion.ejercicios[0].series[0].repeticionesMax).toBe(12)

    const inicio = new Date().toISOString()
    const registro = {
      notas: null,
      checkin: { sensacion: 4, molestia: "agujetas" as const },
      inicio,
      series: [
        {
          serieId: primera.id,
          tipoMedicion: "repeticiones" as const,
          pesoKg: 20,
          repeticiones: 10,
          rir: 2,
          hecha: true,
        },
      ],
    }
    await request(app.getHttpServer())
      .put(`${base}/borrador`)
      .set(como("cliente"))
      .send({ operacionId: randomUUID(), revisionPrescripcion: 0, revisionBorrador: 0, registro })
      .expect(200)
    const enviado = await request(app.getHttpServer())
      .post(`${base}/enviar`)
      .set(como("cliente"))
      .send({
        operacionId: randomUUID(),
        revisionPrescripcion: 0,
        revisionBorrador: 1,
        registro: { ...registro, cierre: { esfuerzo: 7, energia: 3, incomodo: false } },
      })
      .expect(200)
    const resultado = ResultadoEntrenamientoSchema.parse(enviado.body)
    expect(resultado).toMatchObject({
      checkin: { sensacion: 4, molestia: "agujetas" },
      cierre: { esfuerzo: 7, energia: 3, incomodo: false },
      inicio,
    })
    expect(resultado.series[0]).toMatchObject({ hecha: true, valores: { rir: 2 } })

    const rango = entorno.plan()
    const serieMala = rango.patron.sesiones[0]!.ejercicios[0]!.series[0]!
    if (serieMala.tipoMedicion === "repeticiones") Object.assign(serieMala, { repeticionesMax: 1 })
    await request(app.getHttpServer())
      .post(`/entrenamiento/clientes/${entorno.ids.cliente}/planes`)
      .set(como("entrenador"))
      .send(rango)
      .expect(400)
  })

  it("da la mejor serie de la última vez de cada ejercicio, solo a quien ve la sesión", async () => {
    const { app, como } = entorno
    const primera = await preparar()
    const series = primera.borrador.registro.series
    await request(app.getHttpServer())
      .post(`${primera.base}/enviar`)
      .set(como("cliente"))
      .send({
        ...primera.borrador,
        registro: {
          ...primera.borrador.registro,
          series: [
            { ...series[0]!, pesoKg: 25, repeticiones: 6 },
            { ...series[1]!, hecha: true, segundos: 40 },
          ],
        },
      })
      .expect(200)
    const segunda = await preparar()
    const respuesta = await request(app.getHttpServer())
      .get(`${segunda.base}/anteriores`)
      .set(como("cliente"))
      .expect(200)
    const anteriores = ListadoAnterioresSchema.parse(respuesta.body).anteriores
    expect(anteriores).toHaveLength(1)
    expect(anteriores[0]).toMatchObject({
      ejercicioId: entorno.ids.ejercicio,
      valores: { tipoMedicion: "repeticiones", pesoKg: 25, repeticiones: 6 },
    })
    await request(app.getHttpServer())
      .get(`${segunda.base}/anteriores`)
      .set(como("entrenador"))
      .expect(200)
    await request(app.getHttpServer())
      .get(`${segunda.base}/anteriores`)
      .set(como("otro"))
      .expect(404)
    await request(app.getHttpServer())
      .get(`${segunda.base}/anteriores`)
      .set(como("nutricionista"))
      .expect(403)
  })

  it("señala el inicio solo al titular si lo pide, sin exponer notas ni series en la agenda", async () => {
    const { id, base, semana, borrador } = await preparar()
    const { app, como, ids } = entorno
    const servidor = app.getHttpServer()
    const ruta = `/entrenamiento/clientes/${ids.cliente}/sesiones?semana=${semana}`
    const consultar = (rol = "cliente") =>
      request(servidor).get(ruta).set(como(rol)).set("Prefer", PREFERENCIA_INICIOS)
    const inicio = async () => {
      const consulta = await consultar().expect(200)
      expect(consulta.headers["cache-control"]).toContain("no-store")
      expect(consulta.text).not.toContain("Nota privada")
      expect(consulta.text).not.toContain("pesoKg")
      const datos = SemanaPersonalSchema.parse(consulta.body)
      expect(datos.inicios).toBeDefined()
      return datos.inicios?.[id]
    }
    await consultar("otro").expect(404)
    expect(await inicio()).toBeUndefined()
    const guardar = async (revisionBorrador: number, registro: GuardarBorrador["registro"]) =>
      request(servidor)
        .put(base + "/borrador")
        .set(como("cliente"))
        .send({ ...borrador, revisionBorrador, registro, operacionId: randomUUID() })
        .expect(200)
    const sinCompletar = {
      ...borrador.registro,
      series: borrador.registro.series.map((s) => ({ ...s, hecha: false })),
    }
    await guardar(0, sinCompletar)
    expect(await inicio()).toBeUndefined()
    const marcada = await guardar(1, borrador.registro)
    expect(await inicio()).toEqual({ inicio: null, actualizadoEn: marcada.body.actualizadoEn })
    const hora = "2026-09-14T09:00:00.000Z"
    const crono = await guardar(2, { ...sinCompletar, inicio: hora })
    expect(await inicio()).toEqual({ inicio: hora, actualizadoEn: crono.body.actualizadoEn })
    const antiguo = await request(servidor).get(ruta).set(como("cliente")).expect(200)
    const entrenador = await consultar("entrenador").expect(200)
    for (const respuesta of [antiguo, entrenador]) {
      expect(respuesta.body).not.toHaveProperty("inicios")
      expect(respuesta.text).not.toContain("Nota privada")
      expect(
        ListadoSesionesSchema.parse(respuesta.body).sesiones.some((s) => s.agenda.id === id),
      ).toBe(true)
    }
    await request(servidor)
      .post(base + "/enviar")
      .set(como("cliente"))
      .send({ ...borrador, revisionBorrador: 3, operacionId: randomUUID() })
      .expect(200)
    expect(await inicio()).toBeUndefined()
  })

  it("devuelve la rutina y la marca de inicio solo al titular, sin incluir su registro", async () => {
    const { id, base, semana, borrador } = await preparar()
    const { app, como, ids } = entorno
    const servidor = app.getHttpServer()
    const ruta = `/entrenamiento/clientes/${ids.cliente}/plan?semana=${semana}`
    const consultar = (rol = "cliente") =>
      request(servidor).get(ruta).set(como(rol)).set("Prefer", "pauta-semanal")
    const clasico = await request(servidor).get(ruta).set(como("cliente")).expect(200)
    expect(clasico.body).not.toHaveProperty("sesiones")
    const completa = await request(servidor).get(base).set(como("cliente")).expect(200)
    const estado = async () => {
      const r = await consultar().expect(200).expect("Cache-Control", "private, no-store")
      const datos = PautaSemanalSchema.parse(r.body)
      expect(r.text).not.toContain("Nota privada")
      expect(r.text).not.toContain("borrador")
      expect(r.text).not.toContain("tiempoActivoSegundos")
      expect(datos.plan).toEqual(clasico.body.plan)
      expect(datos.clienteId).toBe(ids.cliente)
      expect(datos.semana).toBe(semana)
      const dia = datos.sesiones.find((s) => s.agenda.id === id)!
      expect(dia.prescripcion).toEqual(completa.body.prescripcion)
      return dia
    }
    await consultar("entrenador").expect(403)
    await consultar("nutricionista").expect(403)
    await consultar("otro").expect(404)
    expect((await estado()).empezada).toBe(false)
    const guardar = (revisionBorrador: number, registro: GuardarBorrador["registro"]) =>
      request(servidor)
        .put(base + "/borrador")
        .set(como("cliente"))
        .send({ ...borrador, revisionBorrador, registro, operacionId: randomUUID() })
        .expect(200)
    const pendiente = {
      ...borrador.registro,
      series: borrador.registro.series.map((s) => ({ ...s, hecha: false })),
    }
    await guardar(0, pendiente)
    expect((await estado()).empezada).toBe(false)
    await guardar(1, { ...pendiente, checkin: { sensacion: 3, molestia: "nada" } })
    expect((await estado()).empezada).toBe(true)
    await guardar(2, { ...pendiente, inicio: "2026-09-14T09:00:00.000Z" })
    expect((await estado()).empezada).toBe(true)
    await guardar(3, borrador.registro)
    expect((await estado()).empezada).toBe(true)
    await request(servidor)
      .post(base + "/enviar")
      .set(como("cliente"))
      .send({ ...borrador, revisionBorrador: 4, operacionId: randomUUID() })
      .expect(200)
    expect(await estado()).toMatchObject({ empezada: false, enviadoEn: expect.any(String) })
  })

  it("comprueba si hay novedades sin devolver la sesión privada ni permitir otras cuentas", async () => {
    const { base, borrador } = await preparar()
    const { app, como } = entorno
    const servidor = app.getHttpServer()
    const estado = (rol = "cliente") =>
      request(servidor)
        .get(base + "?soloEstado=1")
        .set(como(rol))
    const inicial = {
      revisionAgenda: 0,
      revisionPrescripcion: 0,
      revisionBorrador: 0,
      permiteAjuste: true,
      enviadoEn: null,
      revisadaEn: null,
    }
    const antes = await estado().expect(200)
    expect(antes.body).toEqual(inicial)
    expect(antes.headers["cache-control"]).toContain("no-store")
    await estado("otro").expect(404)
    for (const rol of ["entrenador", "nutricionista", "empleado"]) await estado(rol).expect(403)
    await request(servidor)
      .get(base + "?soloEstado=0")
      .set(como("cliente"))
      .expect(400)
    await request(servidor)
      .get(base + "?soloEstado=1&identificar=1")
      .set(como("cliente"))
      .expect(400)
    await request(servidor)
      .put(base + "/borrador")
      .set(como("cliente"))
      .send(borrador)
      .expect(200)
    const guardado = await estado().expect(200)
    expect(guardado.body).toEqual({ ...inicial, revisionBorrador: 1, permiteAjuste: false })
    expect(guardado.text.length).toBeLessThan(180)
    const enviado = await request(servidor)
      .post(base + "/enviar")
      .set(como("cliente"))
      .send({ ...borrador, revisionBorrador: 1, operacionId: randomUUID() })
      .expect(200)
    const final = await estado().expect(200)
    expect(final.body).toEqual({
      ...guardado.body,
      enviadoEn: enviado.body.enviadoEn,
      revisionAgenda: 1,
    })
  })

  it("sincroniza solo para el propietario sin filtrar valores al entrenador", async () => {
    const { base, borrador } = await preparar()
    const { app, como } = entorno
    const guardado = await request(app.getHttpServer())
      .put(`${base}/borrador`)
      .set(como("cliente"))
      .send(borrador)
      .expect(200)
    expect(BorradorSchema.parse(guardado.body).revision).toBe(1)
    const repetido = await request(app.getHttpServer())
      .put(`${base}/borrador`)
      .set(como("cliente"))
      .send(borrador)
      .expect(200)
    expect(repetido.body).toEqual(guardado.body)
    const privado = await request(app.getHttpServer())
      .get(`${base}/borrador`)
      .set(como("cliente"))
      .expect(200)
    expect(privado.body.registro.notas).toBe("Nota privada")
    const publico = await request(app.getHttpServer()).get(base).set(como("entrenador")).expect(200)
    expect(publico.body).not.toHaveProperty("borrador")
    expect(JSON.stringify(publico.body)).not.toContain("Nota privada")
    for (const rol of ["entrenador", "nutricionista", "empleado"]) {
      await request(app.getHttpServer()).get(`${base}/borrador`).set(como(rol)).expect(403)
      await request(app.getHttpServer())
        .put(`${base}/borrador`)
        .set(como(rol))
        .send(borrador)
        .expect(403)
    }
    await request(app.getHttpServer()).get(`${base}/borrador`).set(como("otro")).expect(404)
    await request(app.getHttpServer())
      .put(`${base}/borrador`)
      .set(como("otro"))
      .send(borrador)
      .expect(404)
    await request(app.getHttpServer())
      .post(`${base}/enviar`)
      .set(como("otro"))
      .send(borrador)
      .expect(404)
    const intacto = await request(app.getHttpServer())
      .get(`${base}/borrador`)
      .set(como("cliente"))
      .expect(200)
    expect(intacto.body).toEqual(privado.body)
    await request(app.getHttpServer()).get(`${base}/resultado`).set(como("entrenador")).expect(404)
  })
  it("identifica al titular de la agenda solo si lo pide el entrenador y mantiene privado el borrador", async () => {
    const { base, borrador } = await preparar()
    const { app, como } = entorno
    const servidor = app.getHttpServer()
    await request(servidor)
      .put(base + "/borrador")
      .set(como("cliente"))
      .send(borrador)
      .expect(200)
    const normal = await request(servidor).get(base).set(como("entrenador")).expect(200)
    expect(normal.body).not.toHaveProperty("nombreCliente")
    const ruta = base + "?identificar=1"
    const detalle = await request(servidor).get(ruta).set(como("entrenador")).expect(200)
    expect(detalle.body).toEqual({ ...normal.body, nombreCliente: "cliente" })
    expect(detalle.body).not.toHaveProperty("borrador")
    expect(JSON.stringify(detalle.body)).not.toContain("Nota privada")
    await request(servidor)
      .get(base + "?identificar=0")
      .set(como("entrenador"))
      .expect(400)
    for (const rol of ["cliente", "otro", "nutricionista", "empleado"]) {
      await request(servidor).get(ruta).set(como(rol)).expect(403)
    }
  })

  it("limita la revisión al entrenador y reutiliza la pauta pendiente sin mostrar el borrador", async () => {
    const { app, como } = entorno
    const servidor = app.getHttpServer()
    const { base, borrador } = await preparar()
    const ruta = base + "?identificar=1"
    const pedir = (consulta = "", rol = "entrenador") =>
      request(servidor)
        .get(ruta + consulta)
        .set(como(rol))
        .set("Prefer", PREFERENCIA_REVISION)
    await request(servidor).get(ruta).set("Prefer", PREFERENCIA_REVISION).expect(401)
    for (const rol of ["cliente", "otro", "nutricionista", "empleado"])
      await pedir("", rol).expect(403)
    await request(servidor)
      .get(base)
      .set(como("entrenador"))
      .set("Prefer", PREFERENCIA_REVISION)
      .expect(400)
    for (const valor of ["-1", "1.2", "dos", "", "2147483648"])
      await pedir("&revisionVista=" + valor).expect(400)
    await request(servidor)
      .get("/entrenamiento/sesiones/" + randomUUID() + "?identificar=1")
      .set(como("entrenador"))
      .set("Prefer", PREFERENCIA_REVISION)
      .expect(404)
    const anterior = await request(servidor).get(ruta).set(como("entrenador")).expect(200)
    const completa = await pedir().expect(200)
    expect(completa.headers["cache-control"]).toContain("no-store")
    expect(RevisionEntrenadorSchema.parse(completa.body)).toEqual({
      vista: "pendiente",
      sesion: anterior.body,
    })
    expect((await pedir("&revisionVista=1").expect(200)).body).toEqual(completa.body)
    await request(servidor)
      .put(base + "/borrador")
      .set(como("cliente"))
      .send(borrador)
      .expect(200)
    const vigente = RevisionEntrenadorSchema.parse(
      (await pedir("&revisionVista=0").expect(200)).body,
    )
    expect(vigente).toMatchObject({
      vista: "vigente",
      sesion: {
        revisionPrescripcion: 0,
        permiteAjuste: false,
        enviadoEn: null,
        nombreCliente: "cliente",
      },
    })
    for (const campo of ["prescripcion", "revisionBorrador", "borrador", "resultado", "notas"])
      expect(vigente.sesion).not.toHaveProperty(campo)
    expect(JSON.stringify((await pedir().expect(200)).body)).not.toContain("Nota privada")
  })

  it("al entregar devuelve una sola pauta y solo los comentarios y molestias de esa sesión, sin revisarla", async () => {
    const { app, como, prisma } = entorno
    const servidor = app.getHttpServer()
    const actual = await preparar(),
      otra = await preparar()
    let comentario, molestia
    for (const { base, borrador } of [otra, actual]) {
      const mensaje = base === actual.base ? "Revisión local" : "Texto de la otra sesión"
      molestia = (
        await request(servidor)
          .post(base + "/molestias")
          .set(como("cliente"))
          .send({
            operacionId: randomUUID(),
            ejercicioPrescritoId: null,
            serie: null,
            zona: "codo",
            intensidad: 1,
            sintomas: [],
            nota: mensaje,
          })
          .expect(201)
      ).body
      await request(servidor)
        .post(base + "/enviar")
        .set(como("cliente"))
        .send(borrador)
        .expect(200)
      comentario = (
        await request(servidor)
          .post(base + "/comentarios")
          .set(como("entrenador"))
          .send({ operacionId: randomUUID(), ejercicioPrescritoId: null, texto: mensaje })
          .expect(201)
      ).body
    }
    const { id, base } = actual
    const leer = (extra: string) =>
      request(servidor)
        .get(base + extra)
        .set(como("entrenador"))
        .expect(200)
    const [normal, detalle, comparacion] = await Promise.all([
      leer("?identificar=1"),
      leer("/resultado"),
      leer("/comparacion"),
    ])
    const respuesta = await request(servidor)
      .get(base + "?identificar=1&revisionVista=0")
      .set(como("entrenador"))
      .set("Prefer", PREFERENCIA_REVISION)
      .expect(200)
    const lectura = RevisionEntrenadorSchema.parse(respuesta.body)
    expect(lectura).toMatchObject({
      vista: "enviada",
      sesion: { permiteAjuste: false, revisadaEn: null, nombreCliente: "cliente" },
      resultado: detalle.body,
      comentarios: [comentario],
      molestias: [molestia],
      comparacion: comparacion.body,
    })
    if (lectura.vista !== "enviada") throw Error("Falta la entrega")
    expect(lectura.sesion).not.toHaveProperty("prescripcion")
    expect({ ...lectura.sesion, prescripcion: lectura.resultado.prescripcion }).toEqual(normal.body)
    expect(JSON.stringify(lectura)).not.toContain("Texto de la otra sesión")
    expect(
      (await prisma.sesionEntrenamiento.findUniqueOrThrow({ where: { id } })).revisadaEn,
    ).toBeNull()
  })

  it("al recuperar dos ediciones de la misma serie conserva la última sin darla por hecha ni enviarla", async () => {
    const { base, borrador } = await preparar()
    const { app, como } = entorno
    const guardar = (datos: GuardarBorrador) =>
      request(app.getHttpServer())
        .put(`${base}/borrador`)
        .set(como("cliente"))
        .send(datos)
        .expect(200)
    const edicion = (
      revisionBorrador: number,
      pesoKg: number,
      repeticiones: number,
      rir: number,
    ): GuardarBorrador => ({
      ...borrador,
      revisionBorrador,
      operacionId: randomUUID(),
      registro: {
        ...borrador.registro,
        series: [
          {
            serieId: borrador.registro.series[0]!.serieId,
            tipoMedicion: "repeticiones",
            hecha: false,
            pesoKg,
            repeticiones,
            rir,
          },
        ],
      },
    })
    const inicial = edicion(0, 52.5, 9, 0)
    const ultima = edicion(1, 55, 10, 5)
    const guardado = await guardar(inicial)
    // Se pierde el acuse del primer guardado. El móvil lo repite antes de mandar el cambio pendiente.
    const reintento = await guardar(inicial)
    expect(reintento.body).toEqual(guardado.body)
    expect(reintento.body.registro.series[0].rir).toBe(0)
    const respuesta = await guardar(ultima)
    expect(respuesta.body.revision).toBe(2)
    // Un reintento tardío tampoco debe pisar el valor actual.
    await guardar(inicial)
    const sesion = await request(app.getHttpServer()).get(base).set(como("cliente")).expect(200)
    expect(sesion.body.borrador).toMatchObject({ revision: 2, registro: ultima.registro })
    const estado = await request(app.getHttpServer())
      .get(`${base}?soloEstado=1`)
      .set(como("cliente"))
      .expect(200)
    expect(estado.body).toMatchObject({ revisionBorrador: 2, enviadoEn: null })
    await request(app.getHttpServer()).get(`${base}/resultado`).set(como("entrenador")).expect(404)
  })

  it("confirma la operación solicitada sin volver a transmitir el registro ni perder el reintento", async () => {
    const { id, base, borrador } = await preparar()
    const { app, como } = entorno
    const guardar = (
      datos: GuardarBorrador,
      rol = "cliente",
      preferencia = "confirmacion-borrador",
    ) =>
      request(app.getHttpServer())
        .put(`${base}/borrador`)
        .set(como(rol))
        .set("Prefer", preferencia)
        .send(datos)
    const inicial = await guardar(borrador).expect(200).expect("Cache-Control", "private, no-store")
    expect(inicial.body).toEqual({
      sesionId: id,
      operacionId: borrador.operacionId,
      revision: 1,
      revisionPrescripcion: 0,
      actualizadoEn: expect.any(String),
    })
    const siguiente = {
      ...borrador,
      operacionId: randomUUID(),
      revisionBorrador: 1,
      registro: { ...borrador.registro, notas: "Segunda versión" },
    }
    expect((await guardar(siguiente).expect(200)).body.revision).toBe(2)
    expect((await guardar(borrador).expect(200)).body).toEqual(inicial.body)
    const antigua = await guardar(borrador, "cliente", "desconocida").expect(200)
    expect(antigua.body).toEqual({
      registro: borrador.registro,
      revision: 1,
      revisionPrescripcion: 0,
      actualizadoEn: inicial.body.actualizadoEn,
    })
    await guardar({ ...borrador, registro: siguiente.registro }).expect(409)
    await guardar({ ...borrador, operacionId: randomUUID() }).expect(409)
    await guardar(borrador, "entrenador").expect(403)
    await guardar(borrador, "otro").expect(404)
    const actual = await request(app.getHttpServer())
      .get(`${base}/borrador`)
      .set(como("cliente"))
      .expect(200)
    expect(actual.body).toMatchObject({ revision: 2, registro: siguiente.registro })
    await request(app.getHttpServer())
      .post(`${base}/enviar`)
      .set(como("cliente"))
      .send({ ...siguiente, revisionBorrador: 2, operacionId: randomUUID() })
      .expect(200)
    await guardar(siguiente).expect(409)
  })

  it("dos dispositivos no se pisan y una operación no acepta un cuerpo distinto", async () => {
    const { base, borrador } = await preparar()
    const { app, como } = entorno
    const guardar = (datos: GuardarBorrador) =>
      request(app.getHttpServer()).put(`${base}/borrador`).set(como("cliente")).send(datos)
    const respuestas = await Promise.all([
      guardar(borrador),
      guardar({ ...borrador, operacionId: randomUUID() }),
    ])
    expect(respuestas.map((r) => r.status).sort()).toEqual([200, 409])
    const ganadora = respuestas[0]!.status === 200 ? borrador : null
    if (ganadora)
      await guardar({ ...ganadora, registro: { ...borrador.registro, notas: "Otra nota" } }).expect(
        409,
      )
    await guardar({
      ...borrador,
      operacionId: randomUUID(),
      revisionBorrador: 1,
      registro: {
        notas: null,
        series: [{ ...borrador.registro.series[0]!, serieId: randomUUID() }],
      },
    }).expect(400)
  })
  it("envía una sola vez, cierra la agenda y elimina los valores de series omitidas", async () => {
    const { base, borrador, id } = await preparar()
    const { app, como, prisma } = entorno
    await request(app.getHttpServer())
      .put(`${base}/borrador`)
      .set(como("cliente"))
      .send(borrador)
      .expect(200)
    const envio = {
      ...borrador,
      operacionId: randomUUID(),
      revisionBorrador: 1,
      registro: {
        ...borrador.registro,
        tiempoActivoSegundos: 125,
        series: [
          borrador.registro.series[0]!,
          { ...borrador.registro.series[1]!, omitida: true as const },
        ],
      },
    }
    const enviar = () =>
      request(app.getHttpServer()).post(`${base}/enviar`).set(como("cliente")).send(envio)
    const [uno, dos] = await Promise.all([enviar(), enviar()])
    expect([uno.status, dos.status]).toEqual([200, 200])
    expect(uno.body).toEqual(dos.body)
    const resultado = ResultadoEntrenamientoSchema.parse(uno.body)
    expect(resultado.series[1]).toEqual({
      serieId: borrador.registro.series[1]!.serieId,
      hecha: false,
      omitida: true,
    })
    expect(resultado.tiempoActivoSegundos).toBe(125)
    const entrenador = await request(app.getHttpServer())
      .get(`${base}/resultado`)
      .set(como("entrenador"))
      .expect(200)
    expect(entrenador.body).toEqual(resultado)
    const fila = await prisma.sesionEntrenamiento.findUniqueOrThrow({
      where: { id },
      include: { agenda: true },
    })
    expect(fila.borrador).toBeNull()
    expect(fila.agenda.estado).toBe("cerrada")
    expect(fila.agenda.revision).toBe(1)
    expect(
      await prisma.operacionEntrenamiento.count({ where: { sesionId: id, tipo: "borrador" } }),
    ).toBe(0)
    await request(app.getHttpServer())
      .put(`${base}/borrador`)
      .set(como("cliente"))
      .send(borrador)
      .expect(409)
    await request(app.getHttpServer())
      .post(`${base}/enviar`)
      .set(como("cliente"))
      .send({ ...envio, operacionId: randomUUID() })
      .expect(409)
  })
  it("rechaza envíos vacíos sin cerrar la sesión y deniega al entrenador enviar por el cliente", async () => {
    const { base, borrador, id } = await preparar()
    const { app, como, prisma } = entorno
    await request(app.getHttpServer())
      .post(`${base}/enviar`)
      .set(como("cliente"))
      .send({ ...borrador, registro: { notas: null, series: [] } })
      .expect(400)
    await request(app.getHttpServer())
      .post(`${base}/enviar`)
      .set(como("entrenador"))
      .send(borrador)
      .expect(403)
    expect((await prisma.sesionProgramada.findUniqueOrThrow({ where: { id } })).estado).toBe(
      "abierta",
    )
  })
  it("molestias simultáneas del mismo UUID devuelven el aviso y rechazan otro contenido", async () => {
    const { base, id } = await preparar()
    const { app, como, prisma, ids } = entorno
    const datos = {
      operacionId: randomUUID(),
      ejercicioPrescritoId: null,
      serie: null,
      zona: "hombro",
      intensidad: 3,
      sintomas: [],
      nota: "Aviso sintético",
    }
    const avisar = (nota = datos.nota) =>
      request(app.getHttpServer())
        .post(`${base}/molestias`)
        .set(como("cliente"))
        .send({ ...datos, nota })
    const respuestas = await Promise.all([avisar(), avisar()])
    expect(respuestas.map((r) => r.status)).toEqual([201, 201])
    expect(respuestas[0]!.body).toEqual(respuestas[1]!.body)
    expect(ErrorDeApiSchema.parse((await avisar("Otro aviso").expect(409)).body).codigo).toBe(
      "operacion_incompatible",
    )
    expect(
      await prisma.molestia.count({
        where: { clienteId: ids.cliente!, sesionId: id, operacionId: datos.operacionId },
      }),
    ).toBe(1)
  })

  it("comentarios simultáneos del mismo UUID dejan un comentario y una novedad", async () => {
    const { base, id, borrador } = await preparar()
    const { app, como, prisma, ids } = entorno
    await request(app.getHttpServer())
      .post(`${base}/enviar`)
      .set(como("cliente"))
      .send(borrador)
      .expect(200)
    const datos = {
      operacionId: randomUUID(),
      ejercicioPrescritoId: null,
      texto: "Comentario sintético",
    }
    const comentar = () =>
      request(app.getHttpServer()).post(`${base}/comentarios`).set(como("entrenador")).send(datos)
    const respuestas = await Promise.all([comentar(), comentar()])
    expect(respuestas.map((r) => r.status)).toEqual([201, 201])
    expect(respuestas[0]!.body).toEqual(respuestas[1]!.body)
    expect(
      await prisma.comentarioSesion.count({
        where: { autorId: ids.entrenador!, operacionId: datos.operacionId },
      }),
    ).toBe(1)
    expect(
      await prisma.novedadEntrenamiento.count({ where: { sesionId: id, tipo: "comentario" } }),
    ).toBe(1)
  })

  it("mover y enviar simultáneamente terminan con una sesión cerrada y sin bloqueo circular", async () => {
    const { base, id, borrador } = await preparar()
    const { app, como, prisma } = entorno
    const [mover, enviar] = await Promise.all([
      request(app.getHttpServer())
        .patch(`/agenda/sesiones/${id}/fecha`)
        .set(como("cliente"))
        .send({ fecha: "2026-09-15", revision: 0 }),
      request(app.getHttpServer()).post(`${base}/enviar`).set(como("cliente")).send(borrador),
    ])
    expect(enviar.status).toBe(200)
    expect([200, 409]).toContain(mover.status)
    const fila = await prisma.sesionEntrenamiento.findUniqueOrThrow({
      where: { id },
      include: { agenda: true },
    })
    expect(fila.resultado).not.toBeNull()
    expect(fila.agenda.estado).toBe("cerrada")
  })

  it("una retirada posterior al guard impide crear la molestia y su novedad", async () => {
    const { base, id } = await preparar()
    const { app, como, prisma, ids } = entorno
    const servicio = app.get(ConsentimientoService)
    const original = servicio.exigirVigente.bind(servicio)
    let avisar!: () => void
    let continuar!: () => void
    const dentro = new Promise<void>((resolve) => {
      avisar = resolve
    })
    const pausa = new Promise<void>((resolve) => {
      continuar = resolve
    })
    const espia = jest.spyOn(servicio, "exigirVigente").mockImplementationOnce(async (...args) => {
      avisar()
      await pausa
      return original(...args)
    })
    const operacionId = randomUUID()
    const pendiente = request(app.getHttpServer())
      .post(`${base}/molestias`)
      .set(como("cliente"))
      .send({
        operacionId,
        ejercicioPrescritoId: null,
        serie: null,
        zona: "hombro",
        intensidad: 3,
        sintomas: [],
        nota: null,
      })
      .then((respuesta) => respuesta)
    try {
      await esperarPausa(dentro, pendiente)
      await request(app.getHttpServer()).delete("/consentimiento").set(como("cliente")).expect(200)
      continuar()
      const respuesta = await pendiente
      expect(respuesta.status).toBe(409)
      expect(ErrorDeApiSchema.parse(respuesta.body).codigo).toBe("consentimiento_pendiente")
      expect(await prisma.molestia.count({ where: { clienteId: ids.cliente!, operacionId } })).toBe(
        0,
      )
      expect(
        await prisma.novedadEntrenamiento.count({ where: { sesionId: id, tipo: "molestia" } }),
      ).toBe(0)
    } finally {
      continuar()
      await Promise.allSettled([pendiente])
      espia.mockRestore()
      await request(app.getHttpServer())
        .post("/consentimiento")
        .set(como("cliente"))
        .send({ version: VERSION_CONSENTIMIENTO, acepto: true })
        .expect(201)
    }
  })

  it.each(["borrador", "enviar"])(
    "si la baja gana después del guard, %s no persiste",
    async (accion) => {
      const { base, borrador, id } = await preparar()
      const { app, como, prisma, ids } = entorno
      const sesiones = app.get(SesionesService)
      const original = sesiones.bloquearRegistro.bind(sesiones)
      let avisar: () => void = () => undefined
      let continuar: () => void = () => undefined
      const dentro = new Promise<void>((resolve) => {
        avisar = resolve
      })
      const pausa = new Promise<void>((resolve) => {
        continuar = resolve
      })
      const espia = jest
        .spyOn(sesiones, "bloquearRegistro")
        .mockImplementationOnce(async (...args) => {
          const fila = await original(...args)
          avisar()
          await pausa
          return fila
        })
      const peticion = request(app.getHttpServer())
      const pendiente = (
        accion === "borrador" ? peticion.put(`${base}/borrador`) : peticion.post(`${base}/enviar`)
      )
        .set(como("cliente"))
        .send(borrador)
        .then((respuesta) => respuesta)
      try {
        await esperarPausa(dentro, pendiente)
        await prisma.usuario.update({ where: { id: ids.cliente }, data: { estado: "desactivado" } })
        continuar()
        expect((await pendiente).status).toBe(401)
        const fila = await prisma.sesionEntrenamiento.findUniqueOrThrow({
          where: { id },
          include: { agenda: true },
        })
        expect(fila.borrador).toBeNull()
        expect(fila.resultado).toBeNull()
        expect(fila.agenda.estado).toBe("abierta")
      } finally {
        continuar()
        await pendiente
        espia.mockRestore()
        await prisma.usuario.update({ where: { id: ids.cliente }, data: { estado: "activo" } })
      }
    },
  )
})
