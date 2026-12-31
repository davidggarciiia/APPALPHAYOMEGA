// «Conecta tu IA»: del perfil a la dirección copiada, la página de acceso y la conexión hecha.
// Uso: node captura/ia.mjs antes | acceso | despues   (entre «acceso» y «despues» se conecta con .tmp/conectar-ia.mjs)
import { navegador, abrir, toma, espera, mira, botones, ir, busca } from "./motor.mjs"
const nav = await navegador(), q = process.argv[2]
try {
  if (q === "acceso") {
    const p = await (await nav.createBrowserContext()).newPage(); await p.close()
    const u = "http://localhost:3296/oauth/authorize?" + new URLSearchParams({ response_type: "code", client_id: "https://claude.ai/oauth/mcp-oauth-client-metadata", redirect_uri: "https://claude.ai/api/mcp/auth_callback", code_challenge: "x".repeat(43), code_challenge_method: "S256", state: "e" })
    const a = await abrir(nav, { directa: u, alto: 788 }); await espera(800); await mira(a, "acceso0"); console.log((await a.evaluate(() => document.body.innerText)).replace(/\n+/g, " | "))
    const t = await toma(a, "a-acceso"); await t.corre(300)
    await t.pulsa(await a.$("#email")); await t.escribe(process.env.SEED_ENTRENADOR_EMAIL, 1); await t.corre(120)
    await t.pulsa(await a.$("#contrasena")); await t.escribe(process.env.SEED_ENTRENADOR_PASSWORD, 1); await t.corre(300)
    await t.caja("boton", await a.$("button")); await t.fin(); await mira(a, "acceso1")
  } else {
    const p = await abrir(nav, { email: process.env.SEED_ENTRENADOR_EMAIL }); await espera(1500)
    await p.browserContext().overridePermissions("http://127.0.0.1:8198", ["clipboard-write", "clipboard-read"])
    if (q === "antes") {
      let t = await toma(p, "a-perfil"); await t.corre(100); await t.pulsa("tu perfil"); await t.corre(900, 60); await t.pulsa("Conecta tu IA"); await t.corre(1100, 60); await t.fin(); await mira(p, "ia1"); console.log(await botones(p))
      await p.evaluate(() => { navigator.clipboard.writeText = async () => {} }) // el navegador sin ventana no tiene portapapeles
      t = await toma(p, "a-copia"); await t.corre(100); await t.caja("direccion", "Tu dirección", { todo: true }).catch((e) => console.log(e.message)); await t.pulsa("Copiar"); await t.corre(900, 30); await t.fin(); await mira(p, "ia2")
    } else {
      await ir(p, "/conecta-ia"); const t = await toma(p, "a-lista"); await t.corre(400); await t.caja("claude", "Desconectar"); await t.fin(); await mira(p, "ia3"); console.log(await botones(p))
    }
  }
} finally { await nav.close() }
