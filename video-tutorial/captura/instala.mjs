import { navegador, abrir, toma, espera, mira } from "./motor.mjs"
const nav = await navegador()
const UA = { android: "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36", iphone: "Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1" }
try {
  for (const k of ["android", "iphone"]) {
    const p = await abrir(nav, { ruta: "/descargar", ua: UA[k], alto: 788 })
    await espera(1500); await mira(p, "inst-" + k); console.log(k, (await p.evaluate(() => document.body.innerText)).replace(/\n+/g, " | ").slice(0, 700))
    const t = await toma(p, "i-" + k); await t.corre(500); await t.baja(420, 1200); await t.corre(200); t.marca("pasos")
    for (const x of k === "android" ? ["Descarga el archivo", "Ábrelo y da permiso", "Toca «Instalar»"] : ["Toca «Compartir»", "Elige «Añadir a pantalla de inicio»", "Toca «Añadir»"]) await t.caja(x, x).catch((e) => console.log(e.message))
    await t.fin()
  }
  const p = await abrir(nav, { ruta: "/descargar", ancho: 1280, alto: 800, escala: 2 }); await espera(1500); await mira(p, "inst-escritorio")
  const q = await p.$('svg[aria-label="Código QR de esta página"]'); if (q) await q.screenshot({ path: "public/capturas/qr.png" })
  console.log((await p.evaluate(() => document.body.innerText)).replace(/\n+/g, " | ").slice(0, 300))
} finally { await nav.close() }
