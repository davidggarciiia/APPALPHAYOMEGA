// node hoja.mjs salida.jpg 'JSON de {nombre: "código JS de la definición"}' | node hoja.mjs salida.jpg --cat 0-40,57
import { readFileSync, writeFileSync } from "node:fs"
import { abrir } from "./navegador.mjs"
const [salida, arg, ...r] = process.argv.slice(2)
const { pag, cerrar } = await abrir()
try {
  const res = arg === "--cat"
    ? await pag.evaluate((l, o) => hojaCatalogo(l, o), r[0].split(",").flatMap((x) => { const [p, q] = x.split("-").map(Number); return q ? Array.from({ length: q - p + 1 }, (_, i) => p + i) : [p] }), r[1] ? JSON.parse(r[1]) : {})
    : await pag.evaluate((codigo, o) => { const F = familias; const lista = new Function(...Object.keys(F), "return " + codigo)(...Object.values(F)); return hoja(Object.entries(lista), o) }, arg.startsWith("@") ? readFileSync(arg.slice(1), "utf8") : arg, r[0] ? JSON.parse(r[0]) : {})
  writeFileSync(salida, Buffer.from(res.url.split(",")[1], "base64"))
  console.log(res.avisos.join("\n") || "sin avisos")
} finally { await cerrar() }
