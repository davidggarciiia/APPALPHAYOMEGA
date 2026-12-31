/**
 * Genera la narración y sus tiempos.   node voz.mjs [--local] [--voz=Nombre] [--rehacer=id,id]
 *  - Con ELEVENLABS_API_KEY en ../.env.produccion: ElevenLabs (eleven_multilingual_v2).
 *  - Sin clave: voz local Supertonic 3, sin cuenta ni internet tras la primera descarga.
 * Cada línea se guarda por contenido en .cache/voz: repetir no gasta créditos ni tiempo.
 * El vídeo se ajusta solo a public/voz/voz.json; después basta con «node render.mjs».
 */
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { GUION, trocea } from "./guion.mjs"

const aqui = (p) => fileURLToPath(new URL(p, import.meta.url))
const arg = (n) => process.argv.find((a) => a.startsWith(`--${n}=`))?.split("=")[1]
const CACHE = aqui(".cache/voz/"), SALIDA = aqui("public/voz/")
mkdirSync(CACHE, { recursive: true }); mkdirSync(SALIDA, { recursive: true })

const entorno = (n) => {
  const f = aqui("../.env.produccion")
  const l = existsSync(f) ? readFileSync(f, "utf8").match(new RegExp(`^${n}=(.*)$`, "m"))?.[1].trim().replace(/^["']|["']$/g, "") : ""
  return process.env[n] || l || ""
}
const clave = process.argv.includes("--local") ? "" : entorno("ELEVENLABS_API_KEY")
const lineas = GUION.map((g) => ({ id: g.id, palabras: trocea(g.texto).palabras.map((p) => p.d) }))
const motor = clave ? await elevenlabs() : local()
for (const l of lineas) {
  const h = createHash("sha1").update(JSON.stringify([motor.firma, l.palabras])).digest("hex").slice(0, 16)
  l.wav = `${CACHE}${h}.wav`; l.json = `${CACHE}${h}.json`
  if (arg("rehacer")?.split(",").includes(l.id)) for (const f of [l.wav, l.json]) rmSync(f, { force: true })
}
const faltan = lineas.filter((l) => !existsSync(l.wav) || !existsSync(l.json))
console.log(`${motor.nombre}: ${faltan.length} de ${lineas.length} líneas por generar`)
if (faltan.length) await motor.genera(faltan)

const salida = { motor: motor.nombre, credito: motor.credito, lineas: {} }
for (const l of lineas) {
  copyFileSync(l.wav, `${SALIDA}${l.id}.wav`)
  const j = JSON.parse(readFileSync(l.json, "utf8"))
  salida.lineas[l.id] = { dur: j.dur, palabras: j.palabras, cortes: cortes(`${SALIDA}${l.id}.wav`, j.palabras) }
}
writeFileSync(`${SALIDA}voz.json`, JSON.stringify(salida))
const total = Object.values(salida.lineas).reduce((a, l) => a + l.dur, 0)
console.log(`Listo: ${total.toFixed(1)} s de voz. Ahora: node render.mjs`)

function local() {
  const voz = arg("voz") ?? "F1", velocidad = 1.12
  return {
    nombre: `Supertonic 3 · ${voz}`, credito: "Narración con voz generada por IA · Supertonic 3", firma: ["supertonic-3", voz, velocidad, 16],
    genera(faltan) {
      const r = spawnSync("uv", ["run", "--no-project", "--python", "3.12", "--with-requirements", aqui("voz/requisitos.txt"), aqui("voz/local.py")], {
        input: JSON.stringify({ voz, velocidad, tomas: Number(arg("tomas") ?? 3), lineas: faltan }), stdio: ["pipe", "inherit", "pipe"], encoding: "utf8", env: { ...process.env, PYTHONIOENCODING: "utf8", PYTHONUTF8: "1" }, maxBuffer: 1e8,
      })
      if (r.status !== 0) throw Error("La voz local ha fallado:\n" + String(r.stderr).slice(-1500))
    },
  }
}

async function elevenlabs() {
  const base = "https://api.elevenlabs.io", modelo = "eleven_multilingual_v2"
  const pide = async (ruta, cuerpo) => {
    const r = await fetch(base + ruta, { method: cuerpo ? "POST" : "GET", headers: { "xi-api-key": clave, "content-type": "application/json" }, body: cuerpo && JSON.stringify(cuerpo) })
    if (!r.ok) throw Error(`ElevenLabs respondió ${r.status} en ${ruta.split("?")[0]}: ${(await r.text()).slice(0, 300)}`)
    return r.json()
  }
  // Las voces de la biblioteca no se pueden usar por API en el plan gratuito; las de serie, sí.
  const { voices } = await pide("/v2/voices?voice_type=default&page_size=100")
  const quiere = arg("voz") ?? entorno("ELEVENLABS_VOZ")
  const deEspana = (v) => v.verified_languages?.some((l) => l.locale === "es-ES" || (l.language === "es" && /peninsular|castil|spain/i.test(l.accent ?? "")))
  const enEspanol = (v) => v.verified_languages?.some((l) => l.language === "es")
  const v = (quiere && voices.find((x) => x.voice_id === quiere || x.name.toLowerCase().startsWith(quiere.toLowerCase()))) || voices.find(deEspana) || voices.find((x) => /^sarah/i.test(x.name)) || voices.find(enEspanol) || voices[0]
  if (!v) throw Error("La cuenta no devuelve ninguna voz de serie.")
  const ajustes = { stability: 0.45, similarity_boost: 0.8, style: 0.15, use_speaker_boost: true, speed: 1.02 }
  return {
    nombre: `ElevenLabs · ${v.name}`, credito: "Narración con voz generada por IA · elevenlabs.io", firma: ["elevenlabs", v.voice_id, modelo, ajustes],
    async genera(faltan) {
      const gasto = faltan.reduce((a, l) => a + l.palabras.join(" ").length, 0)
      const s = await pide("/v1/user/subscription").catch(() => null)
      if (s && s.character_limit - s.character_count < gasto) throw Error(`Hacen falta ${gasto} caracteres y quedan ${s.character_limit - s.character_count}. No se ha gastado nada.`)
      for (const l of faltan) {
        const texto = l.palabras.join(" "), i = lineas.indexOf(l)
        const r = await pide(`/v1/text-to-speech/${v.voice_id}/with-timestamps?output_format=mp3_44100_128`, { text: texto, model_id: modelo, voice_settings: ajustes, seed: 7, previous_text: lineas[i - 1]?.palabras.join(" "), next_text: lineas[i + 1]?.palabras.join(" ") })
        const ini = r.alignment.character_start_times_seconds, fin = r.alignment.character_end_times_seconds
        const desde = Math.max(0, ini[0] - 0.04), hasta = fin.at(-1) + 0.16
        const mp3 = l.wav.replace(".wav", ".mp3"); writeFileSync(mp3, Buffer.from(r.audio_base64, "base64"))
        // Todas las voces al mismo volumen (-25 LUFS), para que la música guarde siempre la misma distancia.
        const mide = spawnSync("ffmpeg", ["-hide_banner", "-i", mp3, "-af", "ebur128", "-f", "null", "-"], { encoding: "utf8" }).stderr
        const sube = -25 - Number(/I:\s+(-?[\d.]+) LUFS\s+Threshold/.exec(mide)?.[1] ?? -25)
        const f = spawnSync("ffmpeg", ["-v", "error", "-y", "-i", mp3, "-af", `atrim=${desde}:${hasta},asetpts=N/SR/TB,volume=${sube.toFixed(2)}dB`, "-ac", "1", "-ar", "44100", l.wav], { encoding: "utf8" })
        if (f.status !== 0) throw Error("ffmpeg: " + f.stderr)
        let k = 0
        const palabras = l.palabras.map((p) => { const a = k, b = k + p.length - 1; k += p.length + 1; return [ini[a] - desde, fin[b] - desde].map((x) => Math.round(x * 1000) / 1000) })
        const dur = Number(spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", l.wav], { encoding: "utf8" }).stdout)
        writeFileSync(l.json, JSON.stringify({ dur, palabras })); console.log(`${l.id}: ${dur.toFixed(1)} s`)
      }
    },
  }
}

/** Instante más callado entre cada palabra y la anterior: ahí es donde el vídeo puede meter una pausa. */
function cortes(archivo, palabras) {
  const b = readFileSync(archivo)
  let p = 12
  while (b.toString("latin1", p, p + 4) !== "data") p += 8 + b.readUInt32LE(p + 4)
  const sr = b.readUInt32LE(24), n = Math.floor(b.readUInt32LE(p + 4) / 2), ventana = Math.round(sr * 0.04)
  const energia = (s) => { let e = 0; for (let k = 0; k < ventana; k += 4) { const i = Math.round(s) + k; e += i >= 0 && i < n ? b.readInt16LE(p + 8 + i * 2) ** 2 : 0 } return e }
  return palabras.map(([ini], i) => {
    if (i === 0) return 0
    const a = Math.min(palabras[i - 1][1], ini) - 0.16, z = Math.max(palabras[i - 1][1], ini) + 0.16
    let mejor = 0, menos = Infinity
    // El vídeo corta en cuadros enteros: solo valen instantes que caen justo en uno.
    for (let f = Math.ceil(a * 30); f <= z * 30; f++) { const e = energia((f / 30) * sr - ventana / 2); if (e < menos) { menos = e; mejor = f / 30 } }
    // Si ni ahí calla la voz, no hay corte: una pausa se oiría como un tajo.
    return Math.sqrt(menos / (ventana / 4)) / 32768 < 0.01 ? Math.round(mejor * 1000) / 1000 : null
  })
}
