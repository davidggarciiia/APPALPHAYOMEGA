import { createHash, randomBytes } from "node:crypto"
import type { AddressInfo } from "node:net"
import { gzipSync } from "node:zlib"

import {
  Client,
  StreamableHTTPClientTransport,
  type OAuthClientInformationMixed,
  type OAuthClientProvider,
  type OAuthTokens,
} from "@modelcontextprotocol/client"
import { ConexionesIaSchema } from "@alpha-omega/shared"
import request from "supertest"

import { HERRAMIENTAS } from "../src/ia/servidor-mcp.js"
import { TokensRefrescoService } from "../src/identity/tokens-refresco.service.js"
import { entornoEntrenamiento } from "./entrenamiento-ayuda.js"

const VUELTA = "https://claude.ai/api/mcp/auth_callback"
const FICHA_CLAUDE = "https://claude.ai/oauth/mcp-oauth-client-metadata"
const CONTRASENA = "Prueba-entrenamiento-2026!"

describe("Acceso de una IA", () => {
  let entorno: Awaited<ReturnType<typeof entornoEntrenamiento>>
  let base: string
  const previa = process.env.API_URL_PUBLICA

  beforeAll(async () => {
    entorno = await entornoEntrenamiento("ia-acceso")
    await entorno.app.listen(0, "127.0.0.1")
    const { port } = entorno.app.getHttpServer().address() as AddressInfo
    base = `http://127.0.0.1:${String(port)}`
    process.env.API_URL_PUBLICA = base
  })
  afterAll(async () => {
    if (previa === undefined) delete process.env.API_URL_PUBLICA
    else process.env.API_URL_PUBLICA = previa
    await entorno?.cerrar()
  })

  const http = () => request(entorno.app.getHttpServer())
  const correo = (rol: string) => `${rol}@e2e-entrenamiento-ia-acceso.test`
  const secreto = () => randomBytes(32).toString("base64url")
  const reto = (verificador: string) => createHash("sha256").update(verificador).digest("base64url")
  const consulta = (cambios: Record<string, string> = {}) => ({
    response_type: "code",
    client_id: FICHA_CLAUDE,
    redirect_uri: VUELTA,
    code_challenge: reto("x".repeat(43)),
    code_challenge_method: "S256",
    state: "estado & raro",
    resource: `${base}/mcp`,
    ...cambios,
  })
  const sinEscapar = (html: string) =>
    html.replace(/&#(\d+);/g, (_, codigo: string) => String.fromCharCode(Number(codigo)))

  async function solicitud(cambios: Record<string, string> = {}): Promise<string> {
    const { text } = await http().get("/oauth/authorize").query(consulta(cambios)).expect(200)
    return /name="solicitud" value="([^"]+)"/.exec(text)![1]!
  }
  const entrar = (sellada: string, rol = "entrenador", contrasena = CONTRASENA) =>
    http()
      .post("/oauth/authorize")
      .type("form")
      .send({ solicitud: sellada, email: correo(rol), contrasena })
  const vueltaDe = (html: string) => new URL(sinEscapar(/content="0;url=([^"]+)"/.exec(html)![1]!))

  async function codigo(verificador: string, rol = "entrenador", cambios = {}): Promise<string> {
    const sellada = await solicitud({ code_challenge: reto(verificador), ...cambios })
    const { text } = await entrar(sellada, rol).expect(200)
    return vueltaDe(text).searchParams.get("code")!
  }
  const canjear = (datos: Record<string, string>) =>
    http()
      .post("/oauth/token")
      .type("form")
      .send({ client_id: FICHA_CLAUDE, ...datos })
  async function conectar(rol = "entrenador") {
    const verificador = secreto()
    const { body } = await canjear({
      grant_type: "authorization_code",
      code: await codigo(verificador, rol),
      code_verifier: verificador,
      redirect_uri: VUELTA,
    }).expect(200)
    return body as { access_token: string; refresh_token: string; expires_in: number }
  }
  const renovar = (refresh_token: string, cambios: Record<string, string> = {}) =>
    canjear({ grant_type: "refresh_token", refresh_token, ...cambios })
  const llamar = (token: string) =>
    http()
      .post("/mcp")
      .set("Authorization", `Bearer ${token}`)
      .set("Accept", "application/json, text/event-stream")
      .send({
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: {
          protocolVersion: "2025-06-18",
          capabilities: {},
          clientInfo: { name: "prueba", version: "1" },
        },
      })

  it("se anuncia como piden Claude y ChatGPT", async () => {
    const sin = await http().post("/mcp").send({}).expect(401)
    const ficha = /resource_metadata="([^"]+)"/.exec(sin.headers["www-authenticate"] as string)![1]!
    expect(ficha).toBe(`${base}/.well-known/oauth-protected-resource/mcp`)
    const recurso = await http().get(new URL(ficha).pathname).expect(200)
    expect(recurso.body).toMatchObject({ resource: `${base}/mcp`, authorization_servers: [base] })
    const acceso = await http().get("/.well-known/oauth-authorization-server").expect(200)
    expect(acceso.body).toMatchObject({
      issuer: base,
      code_challenge_methods_supported: ["S256"],
      token_endpoint_auth_methods_supported: ["none"],
      client_id_metadata_document_supported: true,
    })
  })

  it("solo vuelve a direcciones de confianza y nunca redirige a otra", async () => {
    for (const redirect_uri of [
      "https://claude.ai.malo.example/api/mcp/auth_callback",
      "https://claude.ai/otra",
      "https://claude.ai@malo.example/api/mcp/auth_callback",
      "http://claude.ai/api/mcp/auth_callback",
      "https://malo.example/",
      "javascript:alert(1)",
    ]) {
      const respuesta = await http()
        .get("/oauth/authorize")
        .query(consulta({ redirect_uri }))
        .expect(400)
      expect(respuesta.headers.location).toBeUndefined()
      await http()
        .post("/oauth/register")
        .send({ redirect_uris: [redirect_uri] })
        .expect(400)
    }
    await http()
      .get("/oauth/authorize")
      .query(consulta({ client_id: "https://malo.example/ficha" }))
      .expect(400)
  })

  it("exige PKCE y que el acceso sea para esta API", async () => {
    const sinReto = await http()
      .get("/oauth/authorize")
      .query(consulta({ code_challenge_method: "plain" }))
      .expect(302)
    expect(new URL(sinReto.headers.location as string).searchParams.get("error")).toBe(
      "invalid_request",
    )
    const ajeno = await http()
      .get("/oauth/authorize")
      .query(consulta({ resource: "https://otra.example/mcp" }))
      .expect(302)
    expect(new URL(ajeno.headers.location as string).searchParams.get("error")).toBe(
      "invalid_target",
    )
  })

  it("la página no ejecuta guiones ni deja escapar lo que llega en la dirección", async () => {
    const { text, headers } = await http()
      .get("/oauth/authorize")
      .query(consulta({ state: '"><script>alert(1)</script>' }))
      .expect(200)
    expect(text).not.toContain("<script")
    expect(headers["content-security-policy"]).toContain("default-src 'none'")
    expect(headers["x-frame-options"]).toBe("DENY")
    expect(text).toContain("Conectar Claude a tu cuenta")
  })

  it("entra, vuelve con el estado intacto y recibe sus tokens una sola vez", async () => {
    const verificador = secreto()
    const { text } = await entrar(await solicitud({ code_challenge: reto(verificador) })).expect(
      200,
    )
    const vuelta = vueltaDe(text)
    expect(vuelta.origin + vuelta.pathname).toBe(VUELTA)
    expect(vuelta.searchParams.get("state")).toBe("estado & raro")
    expect(vuelta.searchParams.get("iss")).toBe(base)
    const canje = {
      grant_type: "authorization_code",
      code: vuelta.searchParams.get("code")!,
      code_verifier: verificador,
      redirect_uri: VUELTA,
    }
    const { body } = await canjear(canje).expect(200)
    expect(body).toMatchObject({ token_type: "Bearer", expires_in: 900 })
    const otra = await canjear(canje).expect(400)
    expect(otra.body.error).toBe("invalid_grant")
  })

  it("un código no vale con otro verificador, otra vuelta u otro cliente", async () => {
    const verificador = secreto()
    for (const cambio of <Record<string, string>[]>[
      { code_verifier: secreto() },
      { redirect_uri: "https://claude.com/api/mcp/auth_callback" },
      { client_id: "https://claude.ai/oauth/otra" },
    ]) {
      const respuesta = await canjear({
        grant_type: "authorization_code",
        code: await codigo(verificador),
        code_verifier: verificador,
        redirect_uri: VUELTA,
        ...cambio,
      }).expect(400)
      expect(respuesta.body.error).toBe("invalid_grant")
    }
  })

  it("rechaza contraseñas malas, clientes, otras webs y solicitudes retocadas", async () => {
    const sellada = await solicitud()
    const mala = await entrar(sellada, "entrenador", "no-es-esta").expect(401)
    expect(mala.text).toContain("no son correctos")
    expect(mala.text).not.toContain("no-es-esta")
    expect((await entrar(sellada, "cliente").expect(403)).text).toContain("solo para el entrenador")
    expect((await entrar(sellada, "desactivado").expect(401)).text).toContain("no son correctos")
    await entrar(`${sellada.slice(0, -3)}AAA`).expect(400)
    await entrar(sellada).set("Sec-Fetch-Site", "cross-site").expect(400)
  })

  it("si la contraseña cambia antes del canje, el código ya no vale", async () => {
    const verificador = secreto()
    const code = await codigo(verificador, "nutricionista")
    const donde = { where: { id: entorno.ids.nutricionista! } }
    const { passwordHash } = await entorno.prisma.usuario.findUniqueOrThrow(donde)
    await entorno.prisma.usuario.update({ ...donde, data: { passwordHash: `${passwordHash!}x` } })
    try {
      await canjear({
        grant_type: "authorization_code",
        code,
        code_verifier: verificador,
        redirect_uri: VUELTA,
      }).expect(400)
    } finally {
      await entorno.prisma.usuario.update({ ...donde, data: { passwordHash } })
    }
  })

  it("el acceso de la IA no abre la app, ni el de la app abre la IA", async () => {
    const tokens = await conectar()
    await http().get("/perfil").set("Authorization", `Bearer ${tokens.access_token}`).expect(401)
    await http().post("/auth/refresh").send({ tokenRefresco: tokens.refresh_token }).expect(401)
    await llamar(tokens.access_token).expect(200)

    const { body } = await http()
      .post("/auth/login")
      .send({ email: correo("entrenador"), contrasena: CONTRASENA })
      .expect(200)
    await llamar(body.tokenAcceso as string).expect(401)
    await renovar(body.tokenRefresco as string).expect(400)
    await http().post("/auth/refresh").send({ tokenRefresco: body.tokenRefresco }).expect(200)
  })

  it("renueva, aguanta canjes repetidos y mantiene vivo el acceso anterior", async () => {
    const primera = await conectar()
    const [a, b, c] = await Promise.all([1, 2, 3].map(() => renovar(primera.refresh_token)))
    for (const respuesta of [a!, b!, c!]) expect(respuesta.status).toBe(200)
    await llamar(primera.access_token).expect(200)
    await llamar(b!.body.access_token as string).expect(200)
    await renovar(a!.body.refresh_token as string).expect(200)
    await renovar(c!.body.refresh_token as string).expect(200)
    const otra = await renovar(primera.refresh_token, {
      client_id: "https://chatgpt.com/oauth/client.json",
    }).expect(400)
    expect(otra.body.error).toBe("invalid_grant")
  })

  it("un token viejo que reaparece tarde corta la conexión entera", async () => {
    const primera = await conectar()
    const segunda = await renovar(primera.refresh_token).expect(200)
    await entorno.prisma.tokenRefresco.update({
      where: { id: primera.refresh_token.split(".")[0]! },
      data: { revocadoEn: new Date(Date.now() - 3_600_000) },
    })
    await renovar(primera.refresh_token).expect(400)
    await renovar(segunda.body.refresh_token as string).expect(400)
    await llamar(segunda.body.access_token as string).expect(401)
  })

  it("aparece en el perfil y al desconectarla deja de funcionar al momento", async () => {
    await entorno.app
      .get(TokensRefrescoService)
      .conexionesDe(entorno.ids.entrenador!)
      .then((todas) =>
        Promise.all(
          todas.map(({ id }) =>
            http().delete(`/conexiones-ia/${id}`).set(entorno.como("entrenador")).expect(204),
          ),
        ),
      )
    const tokens = await conectar()
    await renovar(tokens.refresh_token).expect(200)
    const { body } = await http().get("/conexiones-ia").set(entorno.como("entrenador")).expect(200)
    const lista = ConexionesIaSchema.parse(body)
    expect(lista.direccion).toBe(`${base}/mcp`)
    expect(lista.conexiones).toHaveLength(1)
    expect(lista.conexiones[0]!.ia).toBe("claude")
    const ruta = `/conexiones-ia/${lista.conexiones[0]!.id}`
    await http().delete(ruta).set(entorno.como("nutricionista")).expect(404)
    await http().get("/conexiones-ia").set(entorno.como("cliente")).expect(403)
    await llamar(tokens.access_token).expect(200)
    await http().delete(ruta).set(entorno.como("entrenador")).expect(204)
    await llamar(tokens.access_token).expect(401)
    await renovar(tokens.refresh_token).expect(400)
  })

  it("dar de baja la cuenta corta su IA", async () => {
    const tokens = await conectar("nutricionista")
    const donde = { where: { id: entorno.ids.nutricionista! } }
    await entorno.prisma.usuario.update({ ...donde, data: { estado: "desactivado" } })
    try {
      await llamar(tokens.access_token).expect(401)
      await renovar(tokens.refresh_token).expect(400)
    } finally {
      await entorno.prisma.usuario.update({ ...donde, data: { estado: "activo" } })
    }
  })

  it("una IA registrada solo vuelve a donde dijo, y en local cambia de puerto", async () => {
    const { body } = await http()
      .post("/oauth/register")
      .send({ client_name: "Claude Code", redirect_uris: ["http://localhost:3118/callback"] })
      .expect(201)
    const client_id = body.client_id as string
    const pedir = (redirect_uri: string) =>
      http().get("/oauth/authorize").query(consulta({ client_id, redirect_uri }))
    await pedir("http://localhost:52001/callback").expect(200)
    await pedir("http://localhost:52001/otra").expect(400)
    await pedir(VUELTA).expect(400)
  })

  it("no atiende a una web cualquiera ni cuerpos enormes", async () => {
    const { access_token } = await conectar()
    await llamar(access_token).set("Origin", "https://malo.example").expect(403)
    await llamar(access_token).set("Origin", "https://claude.ai").expect(200)
    await http()
      .post("/oauth/token")
      .type("form")
      .send({ relleno: "x".repeat(40_000) })
      .expect(413)
  })

  it("no descomprime lo que llega sin cuenta ni falla con un token imposible", async () => {
    const bomba = gzipSync(Buffer.from(`[${"{},".repeat(300_000)}{}]`))
    const headers = { "Content-Type": "application/json", "Content-Encoding": "gzip" }
    for (const ruta of ["/mcp", "/leads", "/auth/login", "/oauth/register"]) {
      const { status } = await fetch(base + ruta, { method: "POST", headers, body: bomba })
      expect(status).toBe(415)
    }
    await http().post("/auth/refresh").send({ tokenRefresco: "a\u0000b.c" }).expect(401)
  })

  it("el cliente oficial descubre, se registra, entra y renueva sin ayuda", async () => {
    const guardado: {
      cliente?: OAuthClientInformationMixed
      tokens?: OAuthTokens
      verificador?: string
      vuelta?: URLSearchParams
    } = {}
    const redirectUrl = "http://localhost:3118/callback"
    const proveedor: OAuthClientProvider = {
      redirectUrl,
      clientMetadata: {
        client_name: "Cliente oficial",
        redirect_uris: [redirectUrl],
        token_endpoint_auth_method: "none",
      },
      clientInformation: () => guardado.cliente,
      saveClientInformation: (cliente) => void (guardado.cliente = cliente),
      tokens: () => guardado.tokens,
      saveTokens: (tokens) => void (guardado.tokens = tokens),
      saveCodeVerifier: (verificador) => void (guardado.verificador = verificador),
      codeVerifier: () => guardado.verificador!,
      async redirectToAuthorization(url) {
        const { text } = await http()
          .get(url.pathname + url.search)
          .expect(200)
        const sellada = /name="solicitud" value="([^"]+)"/.exec(text)![1]!
        guardado.vuelta = vueltaDe((await entrar(sellada).expect(200)).text).searchParams
      },
    }
    const nuevo = () =>
      new StreamableHTTPClientTransport(new URL(`${base}/mcp`), { authProvider: proveedor })
    const primero = nuevo()
    await expect(new Client({ name: "a", version: "1" }).connect(primero)).rejects.toThrow()
    await primero.finishAuth(guardado.vuelta!)

    const cliente = new Client({ name: "a", version: "1" })
    await cliente.connect(nuevo())
    expect((await cliente.listTools()).tools.length).toBeGreaterThan(0)

    const antes = guardado.tokens!
    guardado.tokens = { ...antes, access_token: "caducado" }
    expect((await cliente.listTools()).tools.length).toBeGreaterThan(0)
    expect(guardado.tokens.refresh_token).not.toBe(antes.refresh_token)
    await cliente.close()
  })

  it.each(["entrenador", "nutricionista"] as const)(
    "un cliente MCP de verdad ve las herramientas del %s",
    async (rol) => {
      const { access_token } = await conectar(rol)
      const cliente = new Client({ name: "prueba", version: "1.0.0" })
      await cliente.connect(
        new StreamableHTTPClientTransport(new URL(`${base}/mcp`), {
          requestInit: { headers: { Authorization: `Bearer ${access_token}` } },
        }),
      )
      try {
        expect(cliente.getInstructions()).toContain(`en nombre de su ${rol}`)
        const { tools } = await cliente.listTools()
        const suyas = HERRAMIENTAS.filter(({ roles }) => roles.includes(rol))
        expect(tools.map(({ name }) => name).sort()).toEqual(
          suyas.map(({ nombre }) => nombre).sort(),
        )
        for (const tool of tools) {
          expect(tool.name).toMatch(/^[a-z_]{3,64}$/)
          expect(tool.annotations?.readOnlyHint).toBeDefined()
        }
      } finally {
        await cliente.close()
      }
    },
  )
})
