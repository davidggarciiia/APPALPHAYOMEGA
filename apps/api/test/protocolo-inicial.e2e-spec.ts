import { randomUUID } from "node:crypto"
import request from "supertest"
import {
  PASOS_INICIALES,
  ValoracionProfesionalSchema,
  PublicacionValoracionSchema,
  VERSION_CONSENTIMIENTO,
} from "@alpha-omega/shared"
import { entornoEntrenamiento } from "./entrenamiento-ayuda.js"
import { ConsentimientoService } from "../src/identity/consentimiento.service.js"

it("alta guiada: exige consentimiento, crea una sola plantilla y conserva resultados al retomar y publicar", async () => {
  const e = await entornoEntrenamiento("alta-guiada")
  try {
    const cliente = e.ids.cliente!
    const base = "/seguimiento/clientes/" + cliente + "/valoraciones"
    const http = e.app.getHttpServer()
    const auth = e.como("entrenador")
    const peticion = {
      operacionId: randomUUID(),
      tipo: "inicial",
      protocoloInicial: true,
      bloques: PASOS_INICIALES,
      fechaToma: "2026-10-10",
    }
    const crear = () => request(http).post(base).set(auth).send(peticion)
    const consentimiento = e.app.get(ConsentimientoService)
    await consentimiento.retirar(cliente)
    await crear().expect(409)
    expect(await e.prisma.plantillaValoracion.count({ where: { clienteId: cliente } })).toBe(0)
    await consentimiento.aceptar(cliente, { version: VERSION_CONSENTIMIENTO, acepto: true })
    const v = ValoracionProfesionalSchema.parse((await crear().expect(201)).body)
    expect((await crear().expect(201)).body.id).toBe(v.id)
    await request(http)
      .post(base)
      .set(auth)
      .send({ ...peticion, operacionId: randomUUID() })
      .expect(409)
    const b = v.borrador!
    const d = b.documento
    expect(d.bloques).toEqual(PASOS_INICIALES)
    expect(d.definiciones.corporales.map((c) => c.nombre)).toEqual([
      "Peso",
      "Brazo",
      "Brazo",
      "Pecho",
      "Abdomen",
      "Cadera",
      "Glúteo",
      "Pierna",
      "Pierna",
      "Brazo",
      "Tríceps",
      "Subescapular",
      "Suprailíaco",
    ])
    expect(
      d.definiciones.corporales
        .slice(-4)
        .every((c) => c.lateralidad === "derecha" && c.unidad === "mm"),
    ).toBe(true)
    expect(d.definiciones.pruebas).toHaveLength(12)
    const { definiciones, ...contenido } = d
    const url = base + "/" + v.id
    const prueba = definiciones.pruebas.find((p) => p.observacional)!
    const resultado = {
      definicionId: prueba.id,
      estado: "registrado",
      notas: null,
      protocoloCompleto: true,
      valores: {},
      fecha: null,
    }
    const datos = {
      borradorId: b.id,
      revision: b.revision,
      fechaToma: b.fechaToma,
      contenido: {
        ...contenido,
        notasInternas: "Solo de prueba",
        corporales: [
          { definicionId: definiciones.corporales[0]!.id, estado: "registrado", valor: 75.5 },
        ],
        pruebas: [resultado],
      },
    }
    await request(http).put(url).set(auth).send(datos).expect(400)
    const guardar = {
      ...datos,
      contenido: {
        ...datos.contenido,
        pruebas: [{ ...resultado, notas: "Observación sintética" }],
      },
    }
    await request(http).put(url).set(auth).send(guardar).expect(200)
    const leida = ValoracionProfesionalSchema.parse(
      (await request(http).get(url).set(auth).expect(200)).body,
    )
    expect(leida.borrador!.documento.corporales[0]).toMatchObject({ valor: 75.5 })
    const publicada = PublicacionValoracionSchema.parse(
      (
        await request(http)
          .post(url + "/publicaciones")
          .set(auth)
          .send({
            operacionId: randomUUID(),
            borradorId: b.id,
            revision: leida.borrador!.revision,
            sustituyePublicacionId: null,
          })
          .expect(201)
      ).body,
    )
    expect(publicada.documento.pruebas).toHaveLength(1)
    expect(publicada.documento.pruebas[0]).toMatchObject({
      notas: "Observación sintética",
      valores: {},
    })
    expect(publicada.documento).not.toHaveProperty("notasInternas")
  } finally {
    await e.cerrar()
  }
}, 60000)
