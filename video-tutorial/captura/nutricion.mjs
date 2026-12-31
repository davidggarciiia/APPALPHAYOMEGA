// Tomas de la nutricionista y del cliente que recibe su dieta.
import { navegador, abrir, toma, espera, mira, botones, tocar, ir, busca } from "./motor.mjs"
const nav = await navegador()
const txt = async (p) => (await p.evaluate(() => document.body.innerText)).replace(/\n+/g, " | ").slice(0, 700)
try {
  const p = await abrir(nav, { email: "nutricionista@demo.alphaomega.test" })
  await espera(2000)
  let t = await toma(p, "n-lista")
  await t.corre(200); await t.pulsa("Ver lista"); await t.corre(1100, 50); t.marca("lista"); await t.pulsa("Sin dieta 2"); await t.corre(1100, 30); await t.fin()
  await ir(p, "/"); await tocar(p, "Lucía Martín"); await espera(2500)
  t = await toma(p, "n-editar")
  await t.corre(200); await t.pulsa("Editar comidas y días"); await t.corre(1200, 60); t.marca("arriba"); await t.baja(150, 600); t.marca("semana"); await t.corre(200)
  await t.baja(640, 1300); await t.corre(300); t.marca("comidas"); await t.fin()
  await mira(p, "nut1"); console.log(await botones(p))
  await tocar(p, "Desayuno"); await espera(900); await mira(p, "nut1b"); console.log(await botones(p))
  await tocar(p, "Guardar borrador").catch((x) => console.log(x.message)); await espera(2500); await mira(p, "nut2"); console.log(p.url(), await txt(p)); console.log(await botones(p))
  await ir(p, "/"); await tocar(p, "Lucía Martín"); await espera(2500); await mira(p, "nut3"); console.log(await botones(p))
  await tocar(p, "Revisar y publicar dieta").catch((x) => console.log(x.message)); await espera(2000)
  t = await toma(p, "n-publica")
  await t.corre(200); await t.pulsa("Publicar", { exacto: true }); await t.corre(900, 60); await t.pulsa("Confirmar y publicar"); await t.corre(1200, 80); await t.fin()
  await mira(p, "nut4"); console.log(await txt(p)); console.log((await botones(p)).slice(-6))
} finally { await nav.close() }
