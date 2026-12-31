// Formulario público y llegada del lead a la app. La conversación externa no se abre: solo se lee su dirección.
import { writeFileSync } from "node:fs"
import { execFileSync } from "node:child_process"
import { navegador, abrir, toma, espera, mira, botones, ir } from "./motor.mjs"
const nav = await navegador()
const MOVIL = "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36"
try {
  const p = await abrir(nav, { ruta: "/unete?utm_source=ig&utm_campaign=enero", ua: MOVIL, alto: 788 })
  await espera(1500)
  let t = await toma(p, "u-form")
  await t.corre(500); t.marca("toca"); await t.pulsa("Entrenamiento personal"); await t.corre(350); t.marca("nombre")
  await t.pulsa("Nombre", { todo: false }).catch(async () => t.pulsa(await p.$("input[name=nombre], #nombre"))); await t.escribe("Carla Ríos", 2); await t.corre(150); t.marca("tel")
  await t.pulsa(await p.$("input[type=tel], input[inputmode=tel]")); await t.escribe("612 345 678", 2); await t.corre(300); await t.fin(); await mira(p, "u1")
  t = await toma(p, "u-envia")
  await t.corre(100); await t.pulsa("Quiero empezar"); await t.corre(2200, 80); await t.fin(); await mira(p, "u2"); console.log((await p.evaluate(() => document.body.innerText)).replace(/\n+/g, " | ").slice(0, 500))
  // La base pone la hora real; las tomas viven en la hora fija de RELOJ.
  execFileSync("docker", ["exec", "alpha-omega-db", "psql", "-U", process.env.POSTGRES_USER, "-d", process.env.POSTGRES_DB, "-c", "update leads set \"creadoEn\" = '2026-12-31T22:44:00Z' where nombre = 'Carla Ríos'"])
  const e = await abrir(nav, { email: process.env.SEED_ENTRENADOR_EMAIL })
  await espera(2500)
  t = await toma(e, "l-panel"); await t.corre(200); await t.pulsa("leads nuevos"); await t.corre(1300, 60); await t.fin(); await mira(e, "l1"); console.log((await botones(e)).slice(0, 12))
  await e.evaluate(() => { window.open = (u) => { window.__abierto = String(u); return { closed: false, focus() {}, close() {}, opener: null } } })
  t = await toma(e, "l-wa"); await t.corre(100); await t.pulsa("WhatsApp a Carla Ríos"); await t.corre(1200, 60); await t.fin(); await mira(e, "l2")
  const u = await e.evaluate(() => window.__abierto); const m = u && new URL(u).searchParams.get("text"); console.log(u?.split("?")[0], "|", m)
  if (m) writeFileSync("src/saludo.json", JSON.stringify({ saludo: m }))
} finally { await nav.close() }
