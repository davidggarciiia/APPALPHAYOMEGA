// Marta recibe el plan que se acaba de publicar.
import { navegador, abrir, toma, espera, mira, botones, ir } from "./motor.mjs"
const nav = await navegador()
try {
  const p = await abrir(nav, { email: "marta.lozano@demo.alphaomega.test" })
  await espera(2500); await mira(p, "marta0"); console.log(await botones(p)); console.log((await p.evaluate(() => document.body.innerText)).replace(/\n+/g, " | ").slice(0, 600))
  await ir(p, "/entrenamiento"); await mira(p, "marta1"); console.log(await botones(p))
  await ir(p, "/")
  const t = await toma(p, process.argv[2] ?? "m-plan"); await t.corre(100); await t.pulsa("Plan", { exacto: true }); await t.corre(900, 40); await t.pulsa("Semana siguiente"); await t.corre(1100, 60); await t.fin(); await mira(p, "marta2")
} finally { await nav.close() }
