import { createHash, randomBytes } from "node:crypto"
import type { AddressInfo } from "node:net"
import request from "supertest"

import { TokensRefrescoService } from "../src/identity/tokens-refresco.service.js"
import { entornoEntrenamiento } from "./entrenamiento-ayuda.js"

const VUELTA = "https://claude.ai/api/mcp/auth_callback"
const FICHA = "https://claude.ai/oauth/mcp-oauth-client-metadata"
const CONTRASENA = "Prueba-entrenamiento-2026!"
const PROXIES = "10.0.0.0/8,127.0.0.1/32,::1/128,173.245.48.0/20,162.158.0.0/15,172.64.0.0/13,2400:cb00::/32,2a06:98c0::/29"
const dice = (...x: unknown[]) => process.stdout.write(`@@ ${x.map((y) => (typeof y === "string" ? y : JSON.stringify(y))).join(" ")}\n`)

describe("revision acceso", () => {
  let e: Awaited<ReturnType<typeof entornoEntrenamiento>>
  let base: string
  const previos = { a: process.env.API_URL_PUBLICA, p: process.env.API_PROXIES_CONFIABLES }
  beforeAll(async () => {
    process.env.API_PROXIES_CONFIABLES = PROXIES
    e = await entornoEntrenamiento("zz-revision")
    await e.app.listen(0, "127.0.0.1")
    base = `http://127.0.0.1:${(e.app.getHttpServer().address() as AddressInfo).port}`
    process.env.API_URL_PUBLICA = base
  })
  afterAll(async () => {
    for (const [k, v] of [["API_URL_PUBLICA", previos.a], ["API_PROXIES_CONFIABLES", previos.p]] as const)
      if (v === undefined) delete process.env[k]
      else process.env[k] = v
    await e?.cerrar()
  })
  const http = () => request(e.app.getHttpServer())
  const correo = (rol: string) => `${rol}@e2e-entrenamiento-zz-revision.test`
  const reto = (v: string) => createHash("sha256").update(v).digest("base64url")
  const consulta = (c: Record<string, string> = {}) => ({
    response_type: "code", client_id: FICHA, redirect_uri: VUELTA, code_challenge: reto("x".repeat(43)),
    code_challenge_method: "S256", state: "s", resource: `${base}/mcp`, ...c,
  })
  const sellada = async (c: Record<string, string> = {}) =>
    /name="solicitud" value="([^"]+)"/.exec((await http().get("/oauth/authorize").query(consulta(c)).expect(200)).text)![1]!
  const entrar = (s: string, rol: string, contrasena: string, ip = "203.0.113.200") =>
    http().post("/oauth/authorize").set("X-Forwarded-For", ip).type("form").send({ solicitud: s, email: correo(rol), contrasena })
  const codigoDe = (html: string) =>
    new URL(/content="0;url=([^"]+)"/.exec(html)![1]!.replace(/&#(\d+);/g, (_, n: string) => String.fromCharCode(Number(n)))).searchParams.get("code")!
  const canjear = (d: Record<string, string>) => http().post("/oauth/token").type("form").send({ client_id: FICHA, ...d })
  async function conectar(rol = "entrenador") {
    const v = randomBytes(32).toString("base64url")
    const { text } = await entrar(await sellada({ code_challenge: reto(v) }), rol, CONTRASENA).expect(200)
    const datos = { grant_type: "authorization_code", code: codigoDe(text), code_verifier: v, redirect_uri: VUELTA }
    const { body } = await canjear(datos).expect(200)
    return { ...(body as { access_token: string; refresh_token: string }), datos }
  }
  const renovar = async (refresh_token: string) => {
    const r = await canjear({ grant_type: "refresh_token", refresh_token })
    return { estado: r.status, ...(r.body as { access_token: string; refresh_token: string }) }
  }
  const llamar = async (t: string, cuerpo?: unknown) =>
    http().post("/mcp").set("Authorization", `Bearer ${t}`).set("Accept", "application/json, text/event-stream").send(
      (cuerpo ?? { jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }) as object)
  const vivas = (usuarioId: string) => e.prisma.tokenRefresco.count({ where: { usuarioId, conexion: { not: null }, revocadoEn: null } })
  const limpiarIa = () => e.prisma.tokenRefresco.deleteMany({ where: { usuarioId: { in: [e.ids.entrenador!, e.ids.nutricionista!] }, conexion: { not: null } } })

  it("A. limite por IP: misma IP y muchas IP", async () => {
    const s = await sellada()
    const misma: number[] = []
    for (let i = 0; i < 8; i++) misma.push((await entrar(s, "entrenador", "mala-mala-mala", "198.51.100.1")).status)
    dice("A misma IP", misma)
    const login = await http().post("/auth/login").set("X-Forwarded-For", "198.51.100.1").send({ email: correo("entrenador"), contrasena: CONTRASENA })
    dice("A /auth/login desde esa IP", login.status)
    const cuenta: Record<string, number> = {}
    const t = Date.now()
    for (let i = 0; i < 60; i++) {
      const { status } = await entrar(s, "entrenador", "mala-mala-mala", `203.0.113.${i}`)
      cuenta[status] = (cuenta[status] ?? 0) + 1
    }
    dice("A 60 IP distintas", cuenta, "ms", Date.now() - t)
    const worker: Record<string, number> = {}
    for (let i = 0; i < 30; i++) {
      const { status } = await entrar(s, "entrenador", "mala-mala-mala", `9.9.9.${i}, 2a06:98c0:3600::103, 172.70.1.1, 10.1.1.1`)
      worker[status] = (worker[status] ?? 0) + 1
    }
    dice("A cabecera puesta por un Worker de Cloudflare", worker)
    dice("A y la buena entra", (await entrar(s, "entrenador", CONTRASENA, "9.9.9.99")).status)
  })

  it("B. un refresco copiado dentro de los 10 min vive en paralelo sin que salte nada", async () => {
    await limpiarIa()
    const uno = await conectar()
    let suya = await renovar(uno.refresh_token)
    let ladron = await renovar(uno.refresh_token)
    for (let vuelta = 0; vuelta < 5; vuelta++) {
      // Pasa una hora: todo lo rotado queda fuera de la ventana.
      await e.prisma.$executeRaw`UPDATE tokens_refresco SET "revocadoEn" = "revocadoEn" - interval '1 hour' WHERE "revocadoEn" IS NOT NULL AND "usuarioId" = ${e.ids.entrenador!}::uuid`.catch(
        () => e.prisma.$executeRawUnsafe(`UPDATE tokens_refresco SET "revocadoEn" = "revocadoEn" - interval '1 hour' WHERE "revocadoEn" IS NOT NULL AND "usuarioId" = '${e.ids.entrenador!}'`))
      suya = await renovar(suya.refresh_token)
      ladron = await renovar(ladron.refresh_token)
    }
    const { body } = await http().get("/conexiones-ia").set(e.como("entrenador"))
    dice("B tras 5 horas", { suya: suya.estado, ladron: ladron.estado, mcpLadron: (await llamar(ladron.access_token)).status, conexionesQueVe: body.conexiones.length })
  })

  it("C. reusar un codigo ya canjeado no corta lo emitido", async () => {
    await limpiarIa()
    const uno = await conectar()
    dice("C segundo canje", (await canjear(uno.datos)).status, "acceso emitido", (await llamar(uno.access_token)).status)
  })

  it("D. carreras: renovar frente a expulsar y frente a desconectar", async () => {
    let quedan = 0
    let quedanDesc = 0
    for (let i = 0; i < 12; i++) {
      await limpiarIa()
      const uno = await conectar("nutricionista")
      const id = e.ids.nutricionista!
      await Promise.all([
        ...[1, 2, 3].map(() => renovar(uno.refresh_token)),
        e.prisma.$transaction(async (tx) => {
          await tx.usuario.update({ where: { id }, data: { actualizadoEn: new Date() } })
          await e.app.get(TokensRefrescoService).revocarTodosDe(id, tx)
        }),
        renovar(uno.refresh_token),
      ])
      quedan += await vivas(id)
      await limpiarIa()
      const dos = await conectar("nutricionista")
      const fila = await e.prisma.tokenRefresco.findUniqueOrThrow({ where: { id: dos.refresh_token.split(".")[0]! } })
      await Promise.all([renovar(dos.refresh_token), renovar(dos.refresh_token), e.app.get(TokensRefrescoService).desconectar(id, fila.familiaId), renovar(dos.refresh_token)])
      quedanDesc += await vivas(id)
    }
    dice("D filas vivas tras expulsar", quedan, "tras desconectar", quedanDesc)
  })

  it("E. cambio de rol a cliente corta la IA", async () => {
    await limpiarIa()
    const uno = await conectar("nutricionista")
    const donde = { where: { id: e.ids.nutricionista! } }
    await e.prisma.usuario.update({ ...donde, data: { rol: "cliente" } })
    dice("E rol cliente: mcp", (await llamar(uno.access_token)).status, "renovar", (await renovar(uno.refresh_token)).estado)
    await e.prisma.usuario.update({ ...donde, data: { rol: "nutricionista" } })
    dice("E vuelve el rol: mcp", (await llamar(uno.access_token)).status, "vivas", await vivas(e.ids.nutricionista!))
  })

  it("F. lotes JSON-RPC, argumentos malos y lo que se registra", async () => {
    await limpiarIa()
    const uno = await conectar()
    const lote = Array.from({ length: 150 }, (_, i) => ({ jsonrpc: "2.0", id: i + 1, method: "tools/call", params: { name: "resumen_semanal", arguments: {} } }))
    const t = Date.now()
    const r = await llamar(uno.access_token, lote)
    dice("F lote de 150", r.status, "ms", Date.now() - t, "bytes", r.text.length, r.text.slice(0, 160))
    const mala = await llamar(uno.access_token, { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "registrar_medida", arguments: { cliente_id: "../../usuarios", peso_kg: "82 y es diabetica" } } })
    dice("F mala", mala.status, mala.text.slice(0, 400))
    const inexistente = await llamar(uno.access_token, { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "mis_clientes", arguments: {} } })
    dice("F herramienta de otro rol", inexistente.status, inexistente.text.slice(0, 200))
    const lista = JSON.parse((await llamar(uno.access_token)).text) as { result: { tools: { name: string; annotations: object }[] } }
    dice("F escrituras no delicadas", lista.result.tools.filter((x) => !(x.annotations as { readOnlyHint: boolean }).readOnlyHint && !(x.annotations as { destructiveHint: boolean }).destructiveHint).map((x) => x.name))
  })

  it("G. sin resource se completa la conexion entera", async () => {
    const v = randomBytes(32).toString("base64url")
    const { resource: _, ...sin } = consulta({ code_challenge: reto(v) })
    const { text } = await http().get("/oauth/authorize").query(sin).expect(200)
    const r = await entrar(/name="solicitud" value="([^"]+)"/.exec(text)![1]!, "entrenador", CONTRASENA)
    const c = await canjear({ grant_type: "authorization_code", code: codigoDe(r.text), code_verifier: v, redirect_uri: VUELTA })
    dice("G sin resource", c.status, Object.keys(c.body))
  })
})
