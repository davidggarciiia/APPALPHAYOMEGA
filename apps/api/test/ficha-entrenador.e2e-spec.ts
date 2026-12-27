import { randomUUID } from "node:crypto"
import request from "supertest"
import {
  ComentarioSesionSchema,
  ListadoComentariosSchema,
  ListadoResultadosSchema,
  SemanaFichaSchema,
  PREFERENCIA_ACTIVIDAD,
  PREFERENCIA_ENTREGAS,
  PlanAsignadoSchema,
} from "@alpha-omega/shared"
import { entornoEntrenamiento } from "./entrenamiento-ayuda.js"

describe("Ficha del cliente para el entrenador", () => {
  let entorno: Awaited<ReturnType<typeof entornoEntrenamiento>>
  let sesionId: string
  let ejercicioPrescritoId: string
  beforeAll(async () => {
    entorno = await entornoEntrenamiento("ficha")
    const { app, como, ids } = entorno
    const datos = entorno.plan()
    const plan = PlanAsignadoSchema.parse(
      (
        await request(app.getHttpServer())
          .post(`/entrenamiento/clientes/${ids.cliente}/planes`)
          .set(como("entrenador"))
          .send(datos)
          .expect(201)
      ).body,
    )
    sesionId = plan.sesiones[0]!.agenda.id
    ejercicioPrescritoId = datos.patron.sesiones[0]!.ejercicios[0]!.id
    const serie = datos.patron.sesiones[0]!.ejercicios[0]!.series[0]!
    await request(app.getHttpServer())
      .post(`/entrenamiento/sesiones/${sesionId}/enviar`)
      .set(como("cliente"))
      .send({
        operacionId: randomUUID(),
        revisionPrescripcion: 0,
        revisionBorrador: 0,
        registro: {
          notas: "",
          series: [
            {
              serieId: serie.id,
              tipoMedicion: "repeticiones",
              pesoKg: 20,
              repeticiones: 10,
              hecha: true,
              rir: 2,
            },
          ],
          checkin: { sensacion: 4, molestia: "nada" },
          cierre: { esfuerzo: 7, energia: 3, incomodo: false },
          inicio: "2026-09-14T17:00:00.000Z",
        },
      })
      .expect(200)
  })
  afterAll(async () => {
    await entorno?.cerrar()
  })

  it("el entrenador lista los resultados recientes con check-in y cierre", async () => {
    const { app, como, ids } = entorno
    const r = await request(app.getHttpServer())
      .get(`/entrenamiento/clientes/${ids.cliente}/resultados?limite=5`)
      .set(como("entrenador"))
      .expect(200)
    const { resultados } = ListadoResultadosSchema.parse(r.body)
    expect(resultados).toHaveLength(1)
    expect(resultados[0]!.agenda.id).toBe(sesionId)
    expect(resultados[0]!.resultado.cierre).toEqual({ esfuerzo: 7, energia: 3, incomodo: false })
    await request(app.getHttpServer())
      .get(`/entrenamiento/clientes/${ids.otro}/resultados`)
      .set(como("cliente"))
      .expect(404)
  })

  it("la actividad del entrenador detecta entregas y respuestas sin incluir datos del registro", async () => {
    const { app, como, ids } = entorno
    const servidor = app.getHttpServer()
    const ruta = (clienteId = ids.cliente) =>
      `/entrenamiento/clientes/${clienteId}/sesiones?semana=2026-09-14`
    const consultar = (rol = "entrenador", clienteId = ids.cliente) =>
      request(servidor).get(ruta(clienteId)).set(como(rol)).set("Prefer", PREFERENCIA_ACTIVIDAD)
    const resultados = (preferencia: string, rol = "entrenador", clienteId = ids.cliente) =>
      request(servidor)
        .get(`/entrenamiento/clientes/${clienteId}/resultados?limite=1`)
        .set(como(rol))
        .set("Prefer", preferencia)
    const estado = async () => {
      const r = await consultar().expect(200)
      expect(r.headers["cache-control"]).toContain("no-store")
      for (const excluido of [
        "notas",
        "registro",
        "nota de prueba",
        "respuesta de prueba",
        "sintomas",
        "borrador",
        "pesoKg",
        "inicios",
        "checkin",
      ]) {
        expect(r.text).not.toContain(excluido)
      }
      const datos = SemanaFichaSchema.parse(r.body)
      expect(datos.actividad?.entregas).toEqual([[sesionId, datos.sesiones[0]!.agenda.revision]])
      const soloEntregas = await resultados(PREFERENCIA_ENTREGAS).expect(200)
      expect(soloEntregas.headers["cache-control"]).toContain("no-store")
      expect(soloEntregas.body).toEqual({ entregas: datos.actividad!.entregas })
      const completa = await resultados(PREFERENCIA_ACTIVIDAD).expect(200)
      expect(completa.body).toEqual(datos.actividad)
      return datos.actividad!.avisos
    }
    const antigua = await request(servidor).get(ruta()).set(como("entrenador")).expect(200)
    expect(antigua.body).not.toHaveProperty("actividad")
    for (const rol of ["cliente", "otro", "nutricionista", "empleado"])
      await consultar(rol).expect(403)
    await consultar("entrenador", randomUUID()).expect(404)
    for (const preferencia of [PREFERENCIA_ACTIVIDAD, PREFERENCIA_ENTREGAS]) {
      await resultados(preferencia, "cliente").expect(403)
      await resultados(preferencia, "nutricionista").expect(403)
      await resultados(preferencia, "entrenador", randomUUID()).expect(404)
    }
    const vacia = await consultar("entrenador", ids.otro).expect(200)
    expect(vacia.body.actividad.entregas).toEqual([])
    expect(await estado()).toEqual({ total: 0, abiertos: 0, ultimo: null, atendido: null })
    const aviso = await request(servidor)
      .post(`/entrenamiento/sesiones/${sesionId}/molestias`)
      .set(como("cliente"))
      .send({
        operacionId: randomUUID(),
        ejercicioPrescritoId,
        serie: 1,
        zona: "hombro",
        intensidad: 4,
        sintomas: [],
        nota: "nota de prueba",
      })
      .expect(201)
    expect(await estado()).toEqual({
      total: 1,
      abiertos: 1,
      ultimo: aviso.body.creadaEn,
      atendido: null,
    })
    const atendida = await request(servidor)
      .post(`/entrenamiento/molestias/${aviso.body.id}/atender`)
      .set(como("entrenador"))
      .send({ respuesta: "respuesta de prueba" })
      .expect(200)
    expect(await estado()).toEqual({
      total: 1,
      abiertos: 0,
      ultimo: aviso.body.creadaEn,
      atendido: atendida.body.atendidaEn,
    })
  })

  it("comenta la sesión o un ejercicio; repetir la operación no duplica", async () => {
    const { app, como } = entorno
    const http = app.getHttpServer()
    const operacionId = randomUUID()
    const cuerpo = {
      operacionId,
      ejercicioPrescritoId,
      texto: "Buena calibración. Mantén la carga.",
    }
    const primero = ComentarioSesionSchema.parse(
      (
        await request(http)
          .post(`/entrenamiento/sesiones/${sesionId}/comentarios`)
          .set(como("entrenador"))
          .send(cuerpo)
          .expect(201)
      ).body,
    )
    expect(primero.autor.rol).toBe("entrenador")
    expect(primero.ejercicio).toEqual(expect.any(String))
    const repetido = await request(http)
      .post(`/entrenamiento/sesiones/${sesionId}/comentarios`)
      .set(como("entrenador"))
      .send(cuerpo)
      .expect(201)
    expect(repetido.body.id).toBe(primero.id)
    await request(http)
      .post(`/entrenamiento/sesiones/${sesionId}/comentarios`)
      .set(como("cliente"))
      .send({ operacionId: randomUUID(), ejercicioPrescritoId: null, texto: "¡Gracias!" })
      .expect(201)

    const listado = ListadoComentariosSchema.parse(
      (
        await request(http)
          .get(`/entrenamiento/sesiones/${sesionId}/comentarios`)
          .set(como("cliente"))
          .expect(200)
      ).body,
    )
    expect(listado.comentarios.map((c) => c.texto)).toEqual([
      "Buena calibración. Mantén la carga.",
      "¡Gracias!",
    ])
    const clienteFeed = await request(http)
      .get(`/entrenamiento/clientes/${entorno.ids.cliente}/novedades`)
      .set(como("cliente"))
      .expect(200)
    expect(
      clienteFeed.body.novedades.filter((n: { tipo: string }) => n.tipo === "comentario"),
    ).toHaveLength(1)
    const entrenadorFeed = await request(http)
      .get(`/entrenamiento/clientes/${entorno.ids.cliente}/novedades`)
      .set(como("entrenador"))
      .expect(200)
    expect(
      entrenadorFeed.body.novedades.filter((n: { tipo: string }) => n.tipo === "comentario"),
    ).toHaveLength(1)
    expect(
      (
        await request(http)
          .get(`/entrenamiento/sesiones/${sesionId}`)
          .set(como("entrenador"))
          .expect(200)
      ).body.revisadaEn,
    ).toBeNull()
  })

  it("rechaza ejercicios ajenos, textos vacíos y a quien no es de la sesión", async () => {
    const { app, como } = entorno
    const http = app.getHttpServer()
    await request(http)
      .post(`/entrenamiento/sesiones/${sesionId}/comentarios`)
      .set(como("entrenador"))
      .send({ operacionId: randomUUID(), ejercicioPrescritoId: randomUUID(), texto: "Hola" })
      .expect(400)
    await request(http)
      .post(`/entrenamiento/sesiones/${sesionId}/comentarios`)
      .set(como("entrenador"))
      .send({ operacionId: randomUUID(), ejercicioPrescritoId: null, texto: "   " })
      .expect(400)
    await request(http)
      .post(`/entrenamiento/sesiones/${sesionId}/comentarios`)
      .set(como("otro"))
      .send({ operacionId: randomUUID(), ejercicioPrescritoId: null, texto: "Hola" })
      .expect(404)
    await request(http)
      .get(`/entrenamiento/sesiones/${sesionId}/comentarios`)
      .set(como("nutricionista"))
      .expect(403)
  })

  it("la ficha omite la revisión y el detalle conserva el histórico y su contrato", async () => {
    const { app, como, ids } = entorno
    const http = app.getHttpServer()
    const listar = async () =>
      ListadoResultadosSchema.parse(
        (
          await request(http)
            .get(`/entrenamiento/clientes/${ids.cliente}/resultados?limite=60`)
            .set(como("entrenador"))
            .expect(200)
        ).body,
      )
    const antes = await listar()
    expect(antes.resultados[0]).not.toHaveProperty("revisadaEn")
    const antigua = structuredClone(antes)
    delete antigua.resultados[0]!.revisadaEn
    expect(ListadoResultadosSchema.safeParse(antigua).success).toBe(true)
    antigua.resultados[0]!.revisadaEn = "fecha inválida"
    expect(ListadoResultadosSchema.safeParse(antigua).success).toBe(false)
    const revisada = await request(http)
      .put(`/entrenamiento/sesiones/${sesionId}/revision`)
      .set(como("entrenador"))
      .expect(200)
    const despues = await listar()
    expect(despues.resultados[0]).not.toHaveProperty("revisadaEn")
    expect(despues.resultados[0]?.resultado).toEqual(antes.resultados[0]?.resultado)
    expect(revisada.body.revisadaEn).toEqual(expect.any(String))
    const detalle = await request(http)
      .get(`/entrenamiento/sesiones/${sesionId}`)
      .set(como("entrenador"))
      .expect(200)
    expect(detalle.body.revisadaEn).toBe(revisada.body.revisadaEn)
  })
})
