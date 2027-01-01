// node lados.mjs: comprueba que la derecha y la izquierda del texto son las del muñeco en cada ejercicio.
import { abrir } from "./navegador.mjs"
const { pag, cerrar } = await abrir()
const r = await pag.evaluate(() => {
  const o = [], ll = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
  const L = { izq: "Left", der: "Right" }, lado = (x) => (x[0] === "d" ? "der" : "izq"), otro = (x) => (x === "der" ? "izq" : "der")
  let vistos = 0, medidos = 0
  for (let i = 0; i < 1383; i++) {
    const d = TABLA[i](), ref = reflejar(i, d), R = reparto(i), pasos = ficha(i).pasos
    if (!/derech|izquierd/i.test(pasos.join(" "))) continue
    vistos++
    const en = (t) => { motor.aplicar(d.pose(t)); const P = Object.fromEntries(Object.entries(motor.P).map(([k, v]) => [k, v.clone()])); P.LeftG = motor.manos.i.g.clone(); P.RightG = motor.manos.d.g.clone(); return P }
    const A = en(0), pone = (x, h) => L[ref ? otro(x) : x] + h, v = []
    pasos.forEach((p, k) => {
      if (R.clases[k] === "repite" || /\b(repite|cambia|luego gira|otro lado|vuelve|regresa|de nuevo)\b/.test(ll(p))) return
      const s = ll(p), B = en(R.fases[k].a ?? d.fin), prueba = (que, ok, x) => { medidos++; if (!ok) v.push(`${k} ${que} (${x.toFixed(2)})`) }
      let m
      const dif = (X, h, e) => B[pone(X, h)][e] - B[pone(otro(X), h)][e]
      if ((m = s.match(/paso [^.,]*(adelante|delante|frente)[^.,]*(pie|pierna) (derech|izquierd)/))) { const X = lado(m[3]), q = dif(X, "Foot", "z"); prueba("paso adelante " + X, q > 0.05, q) }
      if ((m = s.match(/paso [^.,]*atras[^.,]*(pie|pierna) (derech|izquierd)/))) { const X = lado(m[2]), q = dif(X, "Foot", "z"); prueba("paso atrás " + X, q < -0.05, q) }
      if ((m = s.match(/\b(levanta|eleva|sube|alza)[^.,]{0,25}\b(el|la|tu) (pie|pierna|talon) (derech|izquierd)/))) { const X = lado(m[4]), q = Math.max(dif(X, "Foot", "y"), dif(X, "ToeBase", "y")), n = B[pone(X, "Foot")].distanceTo(A[pone(X, "Foot")]) - B[pone(otro(X), "Foot")].distanceTo(A[pone(otro(X), "Foot")]); prueba("levanta pie " + X, q > 0.02 || n > 0.03, q) }
      if ((m = s.match(/\b(lleva|levanta|eleva|sube|acerca)[^.,]{0,12}\b(la|tu) rodilla (derech|izquierd)[^.,]*(pecho|arriba|codo|altura|cuerpo)/))) { const X = lado(m[3]), a = B[pone(X, "Leg")].distanceTo(B.Spine2) - B[pone(otro(X), "Leg")].distanceTo(B.Spine2); prueba("rodilla al pecho " + X, a < -0.02, a) }
      if ((m = s.match(/codo (derech|izquierd)[oa] (hacia|a|al|con|toque|hasta) (la |tocar la |)?rodilla (derech|izquierd)/))) { const X = lado(m[1]), Y = lado(m[4]), a = B[pone(X, "ForeArm")].distanceTo(B[pone(Y, "Leg")]), b = B[pone(otro(X), "ForeArm")].distanceTo(B[pone(otro(Y), "Leg")]); prueba("codo " + X + " a rodilla " + Y, a < b - 0.02, a - b) }
      if ((m = s.match(/(flexiona|dobla|doblando|flexionando) (ligeramente )?(la|tu) rodilla (derech|izquierd)[oa][^.,]*(zancada|baja|bajando)/)) || (m = s.match(/muslo( ?) ?()?()(derech|izquierd)[oa] (quede|este) paralelo/))) { const X = lado(m[4]), q = dif(X, "Foot", "z"), h = dif(X, "Foot", "y"); prueba("rodilla de apoyo " + X, h < -0.15 || q > 0.05 || (Math.abs(q) < 0.05 && h < 0.02), q) }
      if ((m = s.match(/(lleva|llevando|extiende|estira|levanta|eleva|empuja|flexiona|tira|sube|alcanza)[^.,]{0,30}\b(la|el|tu|con la|con el|de la) (mano|brazo|codo) (derech|izquierd)/)) && !/rodilla/.test(s) && !/sujet|agarr|coloca|manten/.test(s.slice(m.index))) { const X = lado(m[4]), n = (Y) => B[pone(Y, "G")].distanceTo(A[pone(Y, "G")]), q = n(X) - n(otro(X)); if (Math.abs(q) > 0.05) prueba(m[1] + " " + m[3] + " " + X, q > 0, q) }
      if ((m = s.match(/(gira|girando|rota|rotando|inclina|inclinate|dobla)[^.,]*(torso|tronco|cuerpo|cintura|lado)[^.,]*hacia (la|el|tu)( lado| pie| costado)? ?(derech|izquierd)/))) {
        const X = lado(m[5]), c = B.LeftArm.clone().sub(B.RightArm), ad = B.Neck.clone().sub(B.Hips), base = B.LeftUpLeg.clone().sub(B.RightUpLeg)
        // Giro: hombros respecto a caderas alrededor del eje del tronco. Inclinación: cuello respecto a la cadera hacia un lado.
        const e = ad.clone().normalize(), g = base.clone().cross(c).dot(e) / (base.length() * c.length()), lat = ad.clone().normalize().dot(base.clone().normalize()), q = /gira|rota/.test(m[1]) ? g : lat
        const izq = q > 0 !== !!ref; if (Math.abs(q) > 0.08) prueba(m[1] + " a " + X, izq === (X === "izq"), q)
      }
    })
    if (v.length) o.push(`${i} | ref${ref ? 1 : 0}${d.lado ?? ""} | ${catalogo[i].nombre.slice(0, 40)} | ${v.join("; ")} || ${pasos.filter((p) => /derech|izquierd/i.test(p)).map((p) => p.slice(0, 120)).join(" / ").slice(0, 330)}`)
  }
  return `${vistos} con lado en el texto, ${medidos} frases medidas, ${o.length} dudosos\n` + o.join("\n")
})
console.log(r)
await cerrar()
