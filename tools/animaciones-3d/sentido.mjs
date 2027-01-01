// node sentido.mjs [rango]: comprueba que cada paso se mueve hacia donde dice su texto (subir, bajar, doblar, extender, abrir, cerrar…).
import { abrir } from "./navegador.mjs"
const lista = (process.argv[2] ?? "0-1382").split(",").flatMap((x) => { const [p, q = p] = x.split("-").map(Number); return Array.from({ length: q - p + 1 }, (_, i) => p + i) })
const { pag, cerrar } = await abrir()
const res = await pag.evaluate((L) => {
  const ll = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
  const may = (a, b) => { const d = a.map((v, j) => b[j] - v); return Math.abs(d[0]) > Math.abs(d[1]) ? d[0] : d[1] }
  return L.map((i) => {
    const d = TABLA[i](), cl = reparto(i).clases, pasos = ficha(i).pasos
    const f = (t) => { motor.aplicar(d.pose(t)); const P = motor.P, m = motor.manos, an = (a, b, c) => P[a].clone().sub(P[b]).angleTo(P[c].clone().sub(P[b])), D = ["Left", "Right"], pe = P.Spine2
      return { mano: [m.i.g.y, m.d.g.y], codo: D.map((x) => an(x + "Arm", x + "ForeArm", x + "Hand")), rod: D.map((x) => an(x + "UpLeg", x + "Leg", x + "Foot")), cad: [P.Hips.y, P.Hips.y], cab: [P.Head.y, P.Head.y], pie: [P.LeftFoot.y, P.RightFoot.y], prod: [P.LeftLeg.y, P.RightLeg.y], sep: [m.i.g.distanceTo(m.d.g), 0], seppie: [P.LeftFoot.distanceTo(P.RightFoot), 0], seprod: [P.LeftLeg.distanceTo(P.RightLeg), 0], pecho: [m.i.g.distanceTo(pe), m.d.g.distanceTo(pe)] } }
    const out = [], F = reparto(i).fases
    let donde = 0
    pasos.forEach((p, k) => {
      if (cl[k] === "coloca") donde = 0
      if (!["ida", "vuelta", "pausaVuelta"].includes(cl[k])) return
      let s = ll(p); const { a = d.fin, b = 0 } = F[k], A = f(cl[k] === "pausaVuelta" ? a : donde), B = f(donde = cl[k] === "ida" ? a : b)
      if (cl[k] === "pausaVuelta") { const j = s.search(/\b(luego|despues|y (baja|sube|vuelve|regresa|suelta|empuja|extiende|lleva))\b/); if (j < 0) return; s = s.slice(j) }
      s = s.replace(/\b(manteniendo|mientras|sin|con|asegurandote|evitando)\b[^,.;]*/g, " ").replace(/hacia (atras|adelante) y/g, "y")
      const v = Object.fromEntries(Object.keys(A).map((q) => [q, may(A[q], B[q])])), mal = (n, x, t, u) => { if (x * u < -t) out.push(`paso ${k + 1} ${n} (${x.toFixed(2)})`) }
      const carga = "(mancuernas?|barra|pesas? rusas?|kettlebells?|disco|brazos?|manos?|balon|peso|agarraderas?|cuerda|asas?|codos?|martillo)"
      const re = (x) => new RegExp(x).test(s)
      if (re(`\\b(empuja|presiona|levantal?[oa]?s?|sube|subel[oa]s?|eleva|alza|curva|lleva)[^.,]*${carga}[^.,]*(arriba|techo|hombros?\\b|cabeza|barbilla)`) && !re("hacia abajo|detras de la cabeza|desde")) mal("dice subir", v.mano, 0.07, 1)
      else if (re(`\\b(levanta|sube|eleva) (lentamente |despacio )?(la|las|los|el|ambos|ambas|un|una) ${carga}`)) mal("dice subir", v.mano, 0.07, 1)
      if (re(`\\b(baja|bajal[oa]s?|desciende) (lentamente |despacio |con control |de nuevo )?(la|las|los|el|ambos|ambas|un|una)? ?${carga}`) || re(`${carga}[^.,]*hacia abajo`)) mal("dice bajar", v.mano, 0.07, -1)
      if (re("(extiende|estira|endereza|extendiendo|estirando)[^.,]*(brazos?|codos?)")) mal("dice extender el codo", v.codo, 0.3, 1)
      if (re("(flexiona|dobla|flexionando|doblando)[^.,]*(brazos?|codos?)")) mal("dice doblar el codo", v.codo, 0.3, -1)
      if (re("\\b(tira|jala|rema|lleva)[^.,]*(hacia|al) (el |la |tu |los )?(cuerpo|pecho|abdomen|cintura|torso|barbilla|cadera|costado|ombligo|cara)") && !re("rodilla|pierna|barbilla (al|hacia)|codo")) mal("dice acercar al cuerpo", v.pecho, 0.09, -1)
      if (re(`\\b(empuja|presiona|aleja)[^.,]*${carga}[^.,]*(hacia (adelante|delante|afuera|arriba)|alejan)`)) mal("dice alejar", v.pecho, 0.09, 1)
      if (re("(extiende|estira|endereza|extendiendo|estirando)[^.,]*(piernas?|rodillas?)")) mal("dice extender la rodilla", v.rod, 0.3, 1)
      if (re("(flexiona|dobla|flexionando|doblando)[^.,]*(rodillas?)")) mal("dice doblar la rodilla", v.rod, 0.3, -1)
      if (re("\\b(baja|desciende|bajando|hunde|sientate)[^.,]*(cuerpo|cadera|caderas|pecho|torso|gluteos|sentadilla)")) { if (Math.abs(v.cad) > 0.07) mal("dice bajar el cuerpo", v.cad, 0.07, -1); else mal("dice bajar el cuerpo", v.cab, 0.07, -1) }
      if (re("\\b(sube|levanta|eleva|empuja|impulsa|levantate|incorporate|tira)\\b[^.,]*(cuerpo|cadera|caderas|torso|tronco|gluteos|ponerte de pie|hombros del suelo)[^.,]*") && !re("caderas? hacia (atras|adelante|delante)|(hacia|al|del|contra el) (el )?(cuerpo|torso|tronco)")) { if (Math.abs(v.cad) > 0.07) mal("dice subir el cuerpo", v.cad, 0.07, 1); else mal("dice subir el cuerpo", v.cab, 0.07, 1) }
      if (re("\\b(levanta|sube|eleva)[^.,]*(piernas?|pies?|rodillas?|talon(es)?)")) mal("dice subir la pierna", Math.abs(v.pie) > Math.abs(v.prod) ? v.pie : v.prod, 0.07, 1)
      if (re("\\b(baja|bajal[oa]s?)[^.,]*(piernas?|pies?|rodillas?|talon(es)?)") && !re("cuerpo|cadera|torso")) mal("dice bajar la pierna", Math.abs(v.pie) > Math.abs(v.prod) ? v.pie : v.prod, 0.07, -1)
      if (re("\\b(junta|cierra|une)[^.,]*(brazos|manos|mancuernas|agarraderas|asas)")) mal("dice cerrar los brazos", v.sep, 0.15, -1)
      if (re("\\b(abre|separa|extiende)[^.,]*(brazos|manos|mancuernas)[^.,]*(lados|afuera|cruz|costados)")) mal("dice abrir los brazos", v.sep, 0.15, 1)
      if (re("\\b(junta|cierra|aprieta|une)[^.,]*(piernas|muslos|rodillas)")) mal("dice cerrar las piernas", Math.abs(v.seprod) > Math.abs(v.seppie) ? v.seprod : v.seppie, 0.12, -1)
      if (re("\\b(abre|separa|empuja)[^.,]*(piernas|muslos|rodillas)[^.,]*(afuera|lados|fuera|separ)")) mal("dice abrir las piernas", Math.abs(v.seprod) > Math.abs(v.seppie) ? v.seprod : v.seppie, 0.12, 1)
    })
    return out.length ? `${i} | ${catalogo[i].nombre.slice(0, 50)} | ${out.join("; ")} || ${pasos.map((p, k) => [cl[k], p]).filter(([q]) => /ida|vuelta|Vuelta/.test(q)).map(([q, p]) => `[${q}] ${p.slice(0, 105)}`).join(" ")}` : null
  }).filter(Boolean)
}, lista)
console.log(res.length + " discrepancias\n" + res.join("\n"))
await cerrar()
