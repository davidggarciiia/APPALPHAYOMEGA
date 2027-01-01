import { writeFileSync } from "node:fs"
import { abrir } from "./navegador.mjs"
const { pag, cerrar } = await abrir()
console.log(await pag.evaluate(() => { const g = est.renderer.getContext(); const x = g.getExtension("WEBGL_debug_renderer_info"); return [g.getParameter(x.UNMASKED_RENDERER_WEBGL), est.renderer.info.render, Object.keys(ent.huesos).length] }))
console.log("ms/fotograma", await pag.evaluate(() => [medir(10), medir(40)]))
console.log("h264", await pag.evaluate(async () => { const r = {}; for (const a of ["prefer-hardware", "prefer-software"]) r[a] = (await VideoEncoder.isConfigSupported({ codec: "avc1.640028", width: 720, height: 960, bitrate: 1.5e6, framerate: 24, hardwareAcceleration: a })).supported; return r }))
writeFileSync(process.argv[2], Buffer.from((await pag.evaluate(() => { est.renderer.render(est.escena, est.camara); return est.renderer.domElement.toDataURL("image/png") })).split(",")[1], "base64"))
await cerrar()
