// node audita2.mjs 0-460: contrasta el gesto medido en la animación con los verbos del texto.
import { abrir } from "./navegador.mjs"
const lista = process.argv[2].split(",").flatMap((x) => { const [p, q] = x.split("-").map(Number); return q ? Array.from({ length: q - p + 1 }, (_, i) => p + i) : [p] })
const { pag, cerrar } = await abrir()
try {
  const res = await pag.evaluate((l) => l.map((i) => {
    const e = catalogo[i], d = TABLA[i](), s = (e.nombre + ". " + e.pasos.join(" ")).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(), av = []
    rep.cargar(d, 0, false)
    const M = { arr: -9, hy: [9, -9], mi: [], md: [], pi: [], pd: [], tw: [9, -9], tr: [9, -9], vuelo: 9, tal: 0, codo: [9, -9], rod: [9, -9], hin: 0 }
    const N = 48, rg = (a, v) => { a[0] = Math.min(a[0], v); a[1] = Math.max(a[1], v) }, ang = (a, b, c) => a.clone().sub(b).angleTo(c.clone().sub(b)) * 57.3
    for (let k = 0; k < N; k++) {
      motor.aplicar(d.pose(k / N)); const P = motor.P, m = motor.manos, qi = motor.pecho.q.clone().invert(), h = P.Hips
      const up = P.Head.clone().sub(P.Neck).normalize()
      for (const x of ["i", "d"]) M.arr = Math.max(M.arr, m[x].g.clone().sub(P.Head).dot(P.Neck.clone().sub(h).normalize()))
      rg(M.hy, h.y); M.mi.push(m.i.g.clone().sub(motor.pecho.o).applyQuaternion(qi)); M.md.push(m.d.g.clone().sub(motor.pecho.o).applyQuaternion(qi))
      M.pi.push(P.LeftFoot.clone().sub(h)); M.pd.push(P.RightFoot.clone().sub(h))
      const f = new THREE.Vector3(1, 0, 0).applyQuaternion(motor.pecho.q), ch = P.LeftUpLeg.clone().sub(P.RightUpLeg).normalize(), ax = P.Neck.clone().sub(h).normalize()
      const a = f.clone().addScaledVector(ax, -f.dot(ax)), b = ch.clone().addScaledVector(ax, -ch.dot(ax)); rg(M.tw, Math.sign(a.clone().cross(b).dot(ax)) * a.angleTo(b) * 57.3)
      rg(M.tr, Math.acos(Math.max(-1, Math.min(1, ax.y))) * 57.3)
      M.vuelo = Math.min(M.vuelo, 9); M.maxPie = Math.max(M.maxPie ?? -9, Math.min(P.LeftToeBase.y, P.RightToeBase.y))
      M.minPie = Math.min(M.minPie ?? 9, Math.min(P.LeftToeBase.y, P.RightToeBase.y))
      M.tal = Math.max(M.tal, P.LeftFoot.y - P.LeftToeBase.y); M.tal0 = Math.min(M.tal0 ?? 9, P.LeftFoot.y - P.LeftToeBase.y)
      rg(M.codo, ang(P.LeftArm, P.LeftForeArm, P.LeftHand)); rg(M.rod, ang(P.LeftUpLeg, P.LeftLeg, P.LeftFoot)); rg(M.rod2 ??= [9, -9], ang(P.RightUpLeg, P.RightLeg, P.RightFoot))
    }
    const via = (a) => Math.max(...a.map((p) => p.distanceTo(a[0]))), mi = via(M.mi), md = via(M.md), pi = via(M.pi), pd = via(M.pd), hy = M.hy[1] - M.hy[0], cod = M.codo[1] - M.codo[0], rod = Math.max(M.rod[1] - M.rod[0], M.rod2[1] - M.rod2[0]), tw = M.tw[1] - M.tw[0], tr = M.tr[1] - M.tr[0]
    const si = (re, ok, que) => { if (re.test(s) && !ok) av.push(que) }
    si(/por encima de la cabeza|sobre la cabeza/, M.arr > 0.05, `manos no suben sobre la cabeza (${M.arr.toFixed(2)})`)
    si(/(muslos? (queden|quede|esten|este) paralel|sentadilla)/, hy > 0.18 || rod < 8 && M.rod[1] < 130, `cadera apenas baja (${hy.toFixed(2)})`)
    si(/(gira|rota) (el |los |lentamente |tu )*(torso|tronco|cuerpo|hombros|cintura)/, tw > 12, `sin giro de tronco (${tw.toFixed(0)}°)`)
    si(/\bsalta\b|en pleno vuelo|despega(ndo)? (los pies|del suelo)/, M.maxPie - M.minPie > 0.04, `sin salto (${(M.maxPie - M.minPie).toFixed(2)})`)
    si(/(talones|talon) (lo mas|hacia arriba|del suelo)|(levanta|eleva) (lentamente )?(los talones|el talon)/, M.tal - M.tal0 > 0.03, `talones quietos (${(M.tal - M.tal0).toFixed(2)})`)
    si(/(flexiona|dobla)(ndo)? (lentamente )?los codos|flexionando (los codos|el codo)/, cod > 18, `codos quietos (${cod.toFixed(0)}°)`)
    si(/hacia (los hombros|el hombro)/, cod > 40 || M.arr > -0.35, `codo sin flexión (${cod.toFixed(0)}°)`)
    si(/(flexiona|dobla)(ndo)? (lentamente )?las rodillas (y|para|hasta|llev|mien|hacia)/, rod > 15, `rodillas quietas (${rod.toFixed(0)}°)`)
    si(/inclina(te|ndo|ndote) (hacia|lentamente hacia) adelante/, tr > 8 || M.tr[1] > 25, `tronco no se inclina (${tr.toFixed(0)}°)`)
    si(/(levanta|eleva|sube) (lentamente )?(las piernas|la pierna|una pierna|las rodillas)/, Math.max(pi, pd) > 0.12, `piernas quietas (${Math.max(pi, pd).toFixed(2)})`)
    const uno = /(con una mano|en una mano|cambia (de|al otro|a la otra) (brazo|mano)|un brazo)/.test(s), ambos = /(en cada mano|ambas manos|las dos manos|los brazos)/.test(s)
    if (uno && !ambos && mi > 0.1 && md > 0.1 && Math.abs(mi - md) < 0.04) av.push(`un brazo en el texto, dos en la animación (${mi.toFixed(2)}/${md.toFixed(2)})`)
    if (/en cada mano/.test(s) && !uno && Math.min(mi, md) < 0.04 && Math.max(mi, md) > 0.15) av.push(`dos brazos en el texto, uno en la animación (${mi.toFixed(2)}/${md.toFixed(2)})`)
    if (/en cada mano/.test(s) && d.material.some((m) => m.mano)) av.push("carga en una sola mano")
    return av.length ? `${i} ${e.en ?? ""} · ${e.nombre} | ${av.join("; ")}` : null
  }).filter(Boolean), lista)
  console.log(res.join("\n"))
} finally { await cerrar() }
