// Tomas del entrenador (BASE=alpha_omega_video_base2). Uso: node captura/entrenador.mjs [panel|plan|revisa|biblioteca]
import { navegador, abrir, toma, espera, mira, botones, tocar, ir, busca } from "./motor.mjs"
const nav = await navegador()
const q = process.argv[2] ?? "todo", si = (x) => q === "todo" || q === x
const txt = async (p) => (await p.evaluate(() => document.body.innerText)).replace(/\n+/g, " | ").slice(0, 900)
try {
  const p = await abrir(nav, { email: process.env.SEED_ENTRENADOR_EMAIL })
  await espera(2500)
  let t
  if (si("panel")) {
    t = await toma(p, "e-panel")
    await t.corre(200); await t.caja("sesiones", "Sesiones", { exacto: true }); await t.caja("atencion", "Atención", { exacto: true })
    await t.baja(330, 1100); await t.corre(100); t.marca("lista")
    for (const n of ["Marcos Gil", "Marta Lozano", "Nerea Campos"]) await t.caja(n.split(" ")[0], n, { exacto: true })
    await t.fin()
    await ir(p, "/"); const e = await busca(p, "Lucía Martín"); await e.evaluate((n) => n.scrollIntoView({ block: "center" })); await espera(400)
    t = await toma(p, "e-ficha")
    await t.corre(100); await t.pulsa("Lucía Martín"); await t.corre(1300, 60); t.marca("semana"); await t.baja(230, 900); await t.corre(500); t.marca("series"); await t.fin()
  }
  if (si("revisa")) {
    await ir(p, "/")
    t = await toma(p, "e-avisos")
    await t.corre(100); await t.pulsa("Notificaciones"); await t.corre(900, 40); t.marca("lista"); await t.fin()
    await mira(p, "rev0"); console.log(await botones(p))
    t = await toma(p, "e-abre")
    await t.corre(100); await t.pulsa("Lucía Martín"); await t.corre(1200, 60); await t.caja("hip", "Hip thrust con barra"); await t.fin()
    t = await toma(p, "e-comenta")
    await t.corre(100); await t.pulsa("Comentar Hip thrust con barra"); await t.corre(700, 40); await mira(p, "rev1"); console.log(await botones(p))
    await t.escribe("¡85 kg! Muy buena. El jueves repetimos.", 1); await t.corre(400); t.marca("escrito"); await t.pulsa("Enviar comentario"); await t.corre(1300, 60); await mira(p, "rev2"); await t.fin(); console.log(await botones(p))
  }
  if (si("biblioteca")) {
    await ir(p, "/catalogo"); await espera(1500)
    t = await toma(p, "e-busca")
    await t.corre(200); await t.pulsa("Buscar por nombre"); await t.corre(200); await t.escribe("peso muerto rumano", 2); await t.corre(700, 60); await t.fin()
    t = await toma(p, "e-tecnica")
    await t.corre(100); await t.pulsa("Técnica"); await t.corre(700, 100); await t.baja(190, 700); await t.corre(3500); await t.fin()
    await mira(p, "bib"); console.log(await txt(p))
  }
  if (si("plan")) {
    await ir(p, "/"); const e = await busca(p, "Crear plan"); await e.evaluate((n) => n.scrollIntoView({ block: "center" })); await espera(400)
    t = await toma(p, "e-crear")
    await t.corre(100); await t.pulsa("Crear plan"); await t.corre(1000, 60); await t.pulsa("Usar plantilla"); await t.corre(1000, 40); await t.fin()
    t = await toma(p, "e-elige", { omite: "Cargando" })
    await t.corre(100); await t.pulsa("Iniciación"); await t.corre(1500, 60); await t.baja(260, 900); await t.corre(200); await t.fin()
    t = await toma(p, "e-ajusta")
    await t.corre(100); await t.pulsa("Carga inicial de Sentadilla goblet"); await t.corre(350, 20)
    for (let i = 0; i < 3; i++) { await t.pulsa("Aumentar"); await t.corre(120) }
    await t.corre(300); await t.pulsa("Listo", { exacto: true }); await t.corre(500); await t.fin()
    await mira(p, "plan2")
    t = await toma(p, "e-publica")
    await t.corre(100); await t.pulsa("Publicar", { exacto: true }); await t.corre(1200, 60); await t.fin()
    t = await toma(p, "e-publicado", { omite: "pendiente de confirmar" })
    await t.corre(100); await t.pulsa("Publicar plan"); await t.corre(1600, 80); await t.fin()
    await mira(p, "plan3"); console.log(await txt(p)); console.log((await botones(p)).slice(-10))
  }
} finally { await nav.close() }
