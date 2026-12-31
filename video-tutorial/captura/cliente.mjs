// Tomas del cliente (Lucía). Uso: node captura/cliente.mjs [hoy|sesion|resto]
import { navegador, abrir, toma, espera, mira, botones, tocar, ir, busca } from "./motor.mjs"
const nav = await navegador()
const q = process.argv[2] ?? "todo"
const si = (x) => q === "todo" || q === x
try {
  const p = await abrir(nav, { email: "cliente@demo.alphaomega.test" })
  await espera(2500)
  if (si("hoy")) {
    const t = await toma(p, "c-hoy")
    await t.caja("empezar", "Empezar"); await t.corre(300)
    await t.caja("saludo", "Hola, Lucía")
    await t.baja(330, 1100); t.marca("abajo")
    await t.caja("semana", "Tu semana"); await t.caja("registro", "Registro diario"); await t.caja("peso", "66,7 kg")
    await t.corre(300); t.marca("sube"); await t.baja(-330, 900); await t.corre(200); await t.fin()
  }
  if (si("sesion")) {
    let t = await toma(p, "c-empezar")
    await t.pulsa("Empezar"); await t.corre(1500, 50); await t.fin()
    await espera(1200)
    await tocar(p, "Registrar serie 1"); await espera(700); await tocar(p, "Siguiente"); await espera(3500)
    await p.evaluate(() => window.__reloj.salta(7 * 60000)); await espera(1200)
    t = await toma(p, "c-tecnica")
    await t.corre(200); await t.caja("nota", "Hip thrust: pausa"); await t.caja("titulo", "HIP THRUST CON BARRA").catch(() => 0)
    t.marca("toca"); await t.pulsa("Ver técnica"); await t.corre(700, 120); t.marca("video"); await t.corre(3400); await t.fin()
    await mira(p, "tecnica"); console.log(await botones(p))
    await tocar(p, "Volver al entrenamiento"); await espera(1200)
    t = await toma(p, "c-serie")
    await t.corre(100); t.marca("peso"); await t.pulsa("Subir peso"); await t.corre(500)
    t.marca("reps"); await t.pulsa("Subir repeticiones"); await t.corre(500)
    t.marca("registra"); await t.pulsa("Registrar serie 1"); await t.corre(3200, 20); await t.caja("descanso", "DESCANSO").catch(() => 0); await t.fin()
    await espera(500); await mira(p, "serie")
    // El resto de la sesión, fuera de cámara y con minutos de verdad entre series.
    for (let i = 0; i < 60; i++) {
      const b = await botones(p)
      const s = b.find((x) => /^Registrar serie/.test(x)) ?? b.find((x) => /^Siguiente/.test(x))
      if (!s) break
      if (/^Siguiente/.test(s) && b.some((x) => x.startsWith("RIR 2,"))) { await tocar(p, "RIR 2,"); await espera(300) }
      await tocar(p, s); await p.evaluate(() => window.__reloj.salta(125000)); await espera(650)
    }
    await espera(1500)
    t = await toma(p, "c-enviar")
    await t.corre(200); await t.pulsa("Terminar y enviar"); await t.corre(2200, 80); await t.fin()
    await mira(p, "enviar"); console.log(await botones(p)); console.log((await p.evaluate(() => document.body.innerText)).replace(/\n+/g, " | ").slice(0, 900))
  }
} finally { await nav.close() }
