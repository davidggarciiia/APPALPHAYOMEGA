// node audita.mjs 0-460: contrasta postura y material de cada animación con lo que dice el texto.
import { abrir } from "./navegador.mjs"
const lista = process.argv[2].split(",").flatMap((x) => { const [p, q] = x.split("-").map(Number); return q ? Array.from({ length: q - p + 1 }, (_, i) => p + i) : [p] })
const { pag, cerrar } = await abrir()
try {
  const res = await pag.evaluate((l) => l.map((i) => {
    const e = catalogo[i], d = TABLA[i](), s = (e.nombre + ". " + e.pasos.join(" ")).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(), en = (e.en ?? "").toLowerCase()
    rep.cargar(d, 0, false)
    const est = (t) => { motor.aplicar(d.pose(t)); const P = motor.P, h = P.Hips, n = P.Neck, dy = (n.y - h.y) / n.distanceTo(h); const fr = new THREE.Vector3(0, 0, 1).applyQuaternion(motor.pecho.q); const rod = Math.min(P.LeftLeg.y, P.RightLeg.y), pie = Math.min(P.LeftFoot.y, P.RightFoot.y), man = Math.max(motor.manos.i.g.y, motor.manos.d.g.y); return { dy, fr: fr.y, h: h.y, rod, pie, man, cab: P.Head.y } }
    const a = est(0), b = est(d.fin)
    const tip = d.material.map((m) => m.tipo), txt = JSON.stringify(d.material.map((m) => [m.tipo, m.m, m.p, m.y])), av = []
    const pos = (q) => (q.dy > 0.55 ? (q.rod < 0.2 && q.h < 0.62 ? (q.h < 0.25 ? "suelo-sentado" : "rodillas") : q.h > 0.78 ? "pie" : "sentado") : q.dy < -0.5 ? "invertido" : q.fr > 0.45 ? "supino" : q.fr < -0.45 ? "prono" : "lado")
    const p0 = pos(a), p1 = pos(b)
    const pri = e.pasos.slice(0, 2).join(" ").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    const cu = /(boca arriba|acuestate de espaldas|tumbate de espaldas)/.test(pri) ? "supino" : /boca abajo|posicion de plancha|posicion de flexion/.test(pri) ? "prono" : /(tumbate|acuestate) de (lado|costado)/.test(pri) ? "lado" : /cuelgate/.test(pri) ? "colgado" : /arrodillate|de rodillas|ponte de rodillas/.test(pri) ? "rodillas" : /sientate|sentado/.test(pri) ? "sentado" : /de pie|parate/.test(pri) ? "pie" : ""
    const colg = a.pie > 0.2 && a.man > 1.9
    const ok = !cu || cu === p0 || cu === p1 || (cu === "colgado" && colg) || (cu === "sentado" && (p0.includes("sentado") || p1.includes("sentado") || /respaldo|inclinad/.test(s) && a.dy > 0.25)) || (cu === "supino" && a.fr > 0.2) || (cu === "prono" && a.fr < -0.2) || (cu === "pie" && a.h > 0.6 && !colg) || (cu === "rodillas" && (a.rod < 0.25))
    if (!ok) av.push(`postura: texto ${cu}, animación ${p0}/${p1}`)
    if (cu !== "colgado" && colg && !/(barra de dominadas|cuelg|colg|anilla|dominada|muscle)/.test(s)) av.push("animación colgada")
    const ex = (re, tipos, que) => { const dice = re.test(s) || re.test(en), hay = tip.some((t) => tipos.includes(t)); if (dice && !hay) av.push("falta " + que); }
    ex(/mancuerna|dumbbell/, ["mancuernas", "libre"], "mancuerna")
    ex(/barra (olimpica|con|ez)|con barra|barbell/, ["barra", "libre", "smith"], "barra")
    ex(/kettlebell|pesa rusa/, ["pesa", "libre"], "pesa")
    ex(/polea|cable/, ["polea", "enlace"], "polea")
    ex(/banda (elastica|de)|con (goma|banda)|resistance band/, ["banda"], "banda")
    ex(/smith|multipower/, ["smith"], "smith")
    ex(/balon de estabilidad|pelota de ejercicio|fitball|stability ball|exercise ball/, ["balon", "libre"], "balón")
    ex(/bosu/, ["bosu"], "bosu")
    ex(/rodillo de espuma|foam roller|^roller/, ["foam", "rodillo"], "foam")
    ex(/anillas|\bring/, ["anillas"], "anillas")
    ex(/balon medicinal|medicine ball/, ["balon", "libre"], "medicinal")
    const no = (tipo, re) => { if (tip.includes(tipo) && !re.test(s + " " + en)) av.push("sobra " + tipo) }
    no("mancuernas", /mancuerna|dumbbell|peso|lastre|weight/); no("barra", /barra|barbell|disco/); no("pesa", /pesa|kettlebell|rusa|peso/); no("polea", /polea|cable|maquina|jalon/); no("banda", /banda|goma|cuerda|correa|toalla|band|strap|rope/); no("smith", /smith|multipower|maquina|guiad/); no("balon", /balon|pelota|ball/); no("dominadas", /barra|colg|dominad|pull|soporte|anilla|suspen/); no("anillas", /anilla|ring|suspen|trx|correa/); no("pared", /pared|wall|muro/)
    return av.length ? `${i} ${e.en ?? ""} · ${e.nombre} | ${av.join("; ")}` : null
  }).filter(Boolean), lista)
  console.log(res.join("\n"))
} finally { await cerrar() }
