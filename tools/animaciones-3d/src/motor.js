// Cinemática del entrenador. Metros y grados. +x es su izquierda, +y arriba, +z el frente.
import * as THREE from "three"

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
export const rad = THREE.MathUtils.degToRad
export const v3 = (a) => (a.isVector3 ? a.clone() : new THREE.Vector3(...a))
const Q = () => new THREE.Quaternion()
const X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1)
export const giroEje = (eje, g) => Q().setFromAxisAngle(eje, rad(g))
/** Inclinación al frente (f), giro a la izquierda (r) y caída lateral a la izquierda (l). */
export const giro = ({ f = 0, r = 0, l = 0 } = {}) => giroEje(Y, r).multiply(giroEje(Z, -l)).multiply(giroEje(X, f))
export const lerp = (a, b, t) => (Array.isArray(a) ? a.map((x, i) => lerp(x, b[i], t)) : a + (b - a) * t)

const DIRECCIONES = new Set(["a", "f", "m", "s", "h", "eje"])
/** Las direcciones giran por el arco más corto a velocidad angular constante. */
export function arco(a, b, t) {
  const p = v3(a).normalize(), q = v3(b).normalize()
  const w = Math.acos(THREE.MathUtils.clamp(p.dot(q), -1, 1))
  if (w < 1e-3 || w > 3.1) return p.lerp(q, t).toArray()
  return p.multiplyScalar(Math.sin((1 - t) * w)).addScaledVector(q, Math.sin(t * w)).multiplyScalar(1 / Math.sin(w)).toArray()
}

/** Mezcla dos posturas con la misma forma. Los textos y funciones pasan sin cambios. */
export function mezclar(a, b, t) {
  if (typeof a === "number" && typeof b === "number") return a + (b - a) * t
  if (b === undefined) return a
  if (a === undefined) return b
  if (Array.isArray(a)) return a.map((x, i) => mezclar(x, b[i], t))
  if (a && typeof a === "object" && !a.isVector3) {
    const o = {}
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)]))
      o[k] = DIRECCIONES.has(k) && Array.isArray(a[k]) && Array.isArray(b[k]) ? arco(a[k], b[k], t) : mezclar(a[k], b[k], t)
    return o
  }
  return t < 0.5 ? a : b
}

/** Base ortonormal con el primer eje exacto y el segundo lo más cerca posible de su referencia. */
function base(a, b) {
  const x = a.clone().normalize()
  const y = b.clone().addScaledVector(x, -b.dot(x)).normalize()
  return Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y)))
}
const delta = (a, b, a0, b0) => base(a, b).multiply(base(a0, b0).invert())
function perp(v, eje, reserva = X) {
  const r = v.clone().addScaledVector(eje, -v.dot(eje))
  if (r.lengthSq() < 1e-6) return perp(reserva, eje, Z)
  return r.normalize()
}
const espejo = (v) => V(-v.x, v.y, v.z)

const DEDOS = ["Index", "Middle", "Ring", "Pinky"]
export const L_BRAZO = 0.2573, L_ANTE = 0.2669, L_MUSLO = 0.4356, L_PIERNA = 0.4434
export const TOBILLO = 0.097, PUNTA = 0.148
const PALMA_H = 0.088, PALMA_P = 0.034

export class Motor {
  constructor({ raiz, huesos }) {
    this.h = huesos
    this.raiz = raiz
    raiz.updateMatrixWorld(true)
    this.p0 = {}
    this.q0 = {}
    for (const [n, b] of Object.entries(huesos)) {
      this.p0[n] = b.getWorldPosition(V())
      this.q0[n] = b.getWorldQuaternion(Q())
    }
    this.padreQ = huesos.Hips.parent.getWorldQuaternion(Q()).invert()
    this.padreM = huesos.Hips.parent.matrixWorld.clone().invert()
    const p = this.p0
    this.ref = {}
    for (const [L, s] of [["Left", 1], ["Right", -1]]) {
      const a = p[L + "ForeArm"].clone().sub(p[L + "Arm"]).normalize()
      const f = p[L + "Hand"].clone().sub(p[L + "ForeArm"]).normalize()
      const h = p[L + "HandMiddle1"].clone().sub(p[L + "Hand"]).normalize()
      const t = perp(p[L + "HandIndex1"].clone().sub(p[L + "HandPinky1"]), h)
      const m = p[L + "Leg"].clone().sub(p[L + "UpLeg"]).normalize()
      const c = p[L + "Foot"].clone().sub(p[L + "Leg"]).normalize()
      this.ref[L] = { s, a, f, h, t, m, c, nb: a.clone().cross(f).normalize(), nm: perp(X, m), nc: perp(X, c) }
    }
    this.centroCadera = p.LeftUpLeg.clone().add(p.RightUpLeg).multiplyScalar(0.5)
    this.centroHombros = p.LeftArm.clone().add(p.RightArm).multiplyScalar(0.5)
    this.D = {}
    this.P = {}
  }

  poner(nombre, D, pos) {
    this.D[nombre] = D
    const b = this.h[nombre]
    const padre = b.parent.isBone ? b.parent.name.replace(/^mixamorig:?/, "") : null
    const mundo = D.clone().multiply(this.q0[nombre])
    const qp = padre ? this.D[padre].clone().multiply(this.q0[padre]).invert() : this.padreQ.clone()
    b.quaternion.copy(qp.multiply(mundo))
    if (pos) {
      this.P[nombre] = pos.clone()
      b.position.copy(pos.clone().applyMatrix4(this.padreM))
    } else this.P[nombre] = this.P[padre].clone().add(this.p0[nombre].clone().sub(this.p0[padre]).applyQuaternion(this.D[padre]))
    return this.P[nombre]
  }

  /** Aplica una postura y devuelve las posiciones de agarre para colocar el material. */
  aplicar(pose) {
    this.avisos = []
    const pel = giro(pose.giro)
    const cad = v3(pose.pel ?? [0, 0.97, 0])
    if (pose.hombros) cad.copy(v3(pose.hombros)).sub(this.hastaHombros(pel, { f: 0, l: 0, r: 0, ...pose.esp }))
    this.poner("Hips", pel, cad.clone().add(this.p0.Hips.clone().sub(this.centroCadera).applyQuaternion(pel)))
    const e = { f: 0, l: 0, r: 0, ...pose.esp }
    let D = pel
    for (const [n, k] of [["Spine", 0.3], ["Spine1", 0.38], ["Spine2", 0.32]]) {
      D = D.clone().multiply(giro({ f: e.f * k, l: e.l * k, r: e.r * k }))
      this.poner(n, D)
    }
    const pecho = D
    this.pecho = {
      q: pecho,
      o: this.P.Spine2.clone().add(this.centroHombros.clone().sub(this.p0.Spine2).applyQuaternion(pecho)),
    }
    const c = { f: 0, l: 0, r: 0, ...pose.cab }
    const cuello = pecho.clone().multiply(giro({ f: c.f * 0.45, l: c.l * 0.45, r: c.r * 0.45 }))
    this.poner("Neck", cuello)
    this.poner("Head", cuello.clone().multiply(giro({ f: c.f * 0.55, l: c.l * 0.55, r: c.r * 0.55 })))
    this.manos = {}
    this.pies = {}
    const lado = (o, k) => (o?.i || o?.d ? o[k] : o) ?? {}
    this.pierna("Left", lado(pose.pi, "i"), pel, false)
    this.pierna("Right", lado(pose.pi, "d"), pel, !(pose.pi?.i || pose.pi?.d))
    this.brazo("Left", lado(pose.br, "i"), pecho, false)
    this.brazo("Right", lado(pose.br, "d"), pecho, !(pose.br?.i || pose.br?.d))
    this.raiz.updateMatrixWorld(true)
    return this
  }

  /** Vector de la cadera al punto medio de los hombros para una columna dada. */
  hastaHombros(pel, e) {
    const p = this.p0, o = p.Hips.clone().sub(this.centroCadera).applyQuaternion(pel)
    let D = pel, ant = "Hips"
    for (const [n, k] of [["Spine", 0.3], ["Spine1", 0.38], ["Spine2", 0.32]]) {
      o.add(p[n].clone().sub(p[ant]).applyQuaternion(D))
      D = D.clone().multiply(giro({ f: e.f * k, l: e.l * k, r: e.r * k }))
      ant = n
    }
    return o.add(this.centroHombros.clone().sub(p.Spine2).applyQuaternion(D))
  }

  /** Vector o punto en el sistema pedido. `esp` refleja la definición del lado izquierdo. */
  vec(a, marco, esp) {
    const v = v3(a)
    if (esp) v.x = -v.x
    if (marco === "pecho") v.applyQuaternion(this.pecho.q)
    else if (marco === "pelvis") v.applyQuaternion(this.D.Hips)
    else if (marco === "cabeza") v.applyQuaternion(this.D.Head)
    return v
  }
  punto(a, marco, esp) {
    const v = this.vec(a, marco, esp)
    if (marco === "pecho") v.add(this.pecho.o)
    else if (marco === "pelvis") v.add(this.P.LeftUpLeg.clone().add(this.P.RightUpLeg).multiplyScalar(0.5))
    else if (marco === "cabeza") v.add(this.P.Head)
    return v
  }

  dosHuesos(S, W, l1, l2, polo, quien) {
    const u = W.clone().sub(S)
    let d = u.length()
    const max = (l1 + l2) * 0.9995
    if (d > max) {
      if (d - max > 0.012) this.avisos.push(`${quien} no llega por ${((d - max) * 100).toFixed(1)} cm`)
      d = max
    }
    d = Math.max(d, Math.abs(l1 - l2) + 0.03, 0.13)
    u.normalize()
    const k = perp(polo, u, Z)
    const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d)
    const y = Math.sqrt(Math.max(0, l1 * l1 - x * x))
    const codo = S.clone().addScaledVector(u, x).addScaledVector(k, y)
    const fin = S.clone().addScaledVector(u, d)
    return { a: codo.clone().sub(S).normalize(), b: fin.clone().sub(codo).normalize(), codo, fin, k, u }
  }

  brazo(L, b, pecho, reflejado) {
    const r = this.ref[L], s = r.s
    const esp = reflejado && s < 0
    const marco = b.en
    b = b.a || b.g || b.w ? b : { a: [0.2, -1, 0.02], f: [0.12, -1, 0.22], eje: [-0.35, 0, 1], dedos: 0.35, ...b }
    const hombroRest = this.p0[L + "Shoulder"], brazoRest = this.p0[L + "Arm"].clone().sub(hombroRest)
    const baseClav = this.P.Spine2.clone().add(hombroRest.clone().sub(this.p0.Spine2).applyQuaternion(pecho))
    let elev = b.elev ?? 0, prot = b.prot ?? 0, sol, S, H, T, W
    for (let it = 0; it < 5; it++) {
      const Dc = pecho.clone().multiply(giroEje(Z, s * elev)).multiply(giroEje(Y, -s * prot))
      S = baseClav.clone().add(brazoRest.clone().applyQuaternion(Dc))
      this.DC = Dc
      if (b.a) {
        const a = this.vec(b.a, marco, esp).normalize()
        const f = b.f ? this.vec(b.f, marco, esp).normalize() : a.clone()
        const polo = b.polo ? this.vec(b.polo, marco, esp) : null
        let n = a.clone().cross(f)
        if (n.length() < 0.05) n = (polo ?? V(0, 0, -1).applyQuaternion(pecho)).clone().cross(a)
        if (polo && a.dot(f) > 0.9986) n = polo.clone().cross(a)
        sol = { a, b: f, n: n.normalize() }
        W = S.clone().addScaledVector(a, L_BRAZO).addScaledVector(f, L_ANTE)
        T = perp(b.eje ? this.vec(b.eje, b.ejeEn ?? marco, esp) : V(0, 0, 1), f)
        H = this.muneca(f, T, b, s)
      } else {
        const polo = this.vec(b.polo ?? [0.5, -1, -0.35], b.poloEn ?? marco ?? "pecho", esp)
        if (b.g) {
          const G = this.punto(b.g, marco, esp)
          T = this.vec(b.eje ?? [-1, 0, 0], b.ejeEn ?? marco, esp).normalize()
          if (!H) H = perp(G.clone().sub(S), T)
          else H = this.muneca(sol.b, T, b, s)
          if (b.h) H = perp(this.vec(b.h, marco, esp), T)
          const Pm = H.clone().cross(T).multiplyScalar(s)
          W = G.clone().addScaledVector(H, -(b.palma ?? PALMA_H)).addScaledVector(Pm, -PALMA_P)
        } else {
          W = this.punto(b.w, marco, esp)
          H = b.h ? this.vec(b.h, b.hEn ?? marco, esp).normalize() : (sol?.b.clone() ?? V(0, -1, 0))
          // Palma indicada por su normal: el pulgar sale del producto con los dedos.
          if (b.p) T = perp(this.vec(b.p, b.hEn ?? marco, esp).cross(H).multiplyScalar(s), H)
          else T = perp(this.vec(b.eje ?? [0, 0, 1], marco, esp), H)
        }
        const q = this.dosHuesos(S, W, L_BRAZO, L_ANTE, polo, "mano " + (s > 0 ? "izq" : "der"))
        sol = { a: q.a, b: q.b, n: q.k.clone().cross(q.u).normalize() }
      }
      // La clavícula acompaña al brazo al subir y al cruzar por delante.
      const local = sol.a.clone().applyQuaternion(pecho.clone().invert())
      const altura = 90 + THREE.MathUtils.radToDeg(Math.asin(THREE.MathUtils.clamp(local.y, -1, 1)))
      elev = (b.elev ?? 0) + Math.max(0, altura - 55) * 0.24
      prot = (b.prot ?? 0) + THREE.MathUtils.clamp(local.z * 12 - Math.max(0, local.x * s) * 4, -10, 14)
    }
    this.poner(L + "Shoulder", this.DC)
    const nB = perp(sol.n, sol.a), nF = perp(sol.n, sol.b)
    this.poner(L + "Arm", delta(sol.a, nB, r.a, r.nb))
    const Df = delta(sol.b, nF, r.f, perp(r.nb, r.f))
    const Dh = delta(H, T, r.h, r.t)
    // La pronación se reparte entre antebrazo y muñeca para no estrangular la malla.
    const rel = Df.clone().invert().multiply(Dh)
    const proy = V(rel.x, rel.y, rel.z).dot(r.f)
    const ang = 2 * Math.atan2(proy, rel.w)
    const tor = Math.atan2(Math.sin(ang), Math.cos(ang))
    this.poner(L + "ForeArm", Df.multiply(Q().setFromAxisAngle(r.f, tor * 0.62)))
    const w = this.poner(L + "Hand", Dh)
    this.dedos(L, b.dedos ?? (b.g ? 1 : 0.25), b.pulgar)
    const Pm = H.clone().cross(T).multiplyScalar(s)
    this.manos[s > 0 ? "i" : "d"] = {
      g: w.clone().addScaledVector(H, b.palma ?? PALMA_H).addScaledVector(Pm, PALMA_P),
      eje: T.clone(), h: H.clone(), palma: Pm, w: w.clone(), codo: this.P[L + "ForeArm"].clone(), hombro: this.P[L + "Arm"].clone(), ante: sol.b.clone(),
    }
  }

  /** Mano en prolongación del antebrazo, girada `mun` grados hacia el dorso. */
  muneca(f, T, b, s) {
    const h = perp(f, T)
    if (b.mun) h.applyAxisAngle(T, rad(b.mun) * s)
    return h
  }

  dedos(L, cierre, pulgar) {
    const r = this.ref[L], s = r.s
    const eje = r.t.clone().multiplyScalar(-s)
    const abierto = 1 - Math.min(1, cierre * 4)
    DEDOS.forEach((d, i) => {
      let D = this.D[L + "Hand"]
      const g = [lerp(-14 * abierto, 62 + i * 3, cierre), lerp(-12 * abierto, 72, cierre), lerp(-8 * abierto, 42, cierre)]
      for (let k = 0; k < 3; k++) {
        D = D.clone().multiply(giroEje(eje, g[k]))
        this.poner(L + "Hand" + d + (k + 1), D)
      }
    })
    const c = pulgar ?? cierre
    let D = this.D[L + "Hand"].clone().multiply(giroEje(r.h, s * 38 * c)).multiply(giroEje(eje, 22 * c))
    this.poner(L + "HandThumb1", D)
    D = D.clone().multiply(giroEje(r.h, s * 18 * c)).multiply(giroEje(eje, 20 * c))
    this.poner(L + "HandThumb2", D)
    this.poner(L + "HandThumb3", D.clone().multiply(giroEje(r.h, s * 34 * c)))
  }

  pierna(L, p, pel, reflejado) {
    const r = this.ref[L], s = r.s
    const esp = reflejado && s < 0
    const marco = p.en
    const S = this.P.Hips.clone().add(this.p0[L + "UpLeg"].clone().sub(this.p0.Hips).applyQuaternion(pel))
    let a, b, n, Dp, Dt
    if (p.m) {
      a = this.vec(p.m, marco, esp).normalize()
      b = p.s ? this.vec(p.s, marco, esp).normalize() : a.clone()
      n = a.clone().cross(b)
      const k = this.vec(p.polo ?? [0, 0, 1], p.polo ? marco : "pelvis", esp)
      if (n.length() < 0.07) n = k.cross(a)
      n.normalize()
    } else {
      const yaw = p.yaw ?? 8
      const Ry = giroEje(Y, s < 0 && (esp || !reflejado) ? -yaw : yaw)
      let A
      if (p.t) {
        // Pie libre o sobre plataforma: tobillo exacto e inclinación propia.
        A = this.punto(p.t, marco, esp)
        Dp = Ry.clone().multiply(giroEje(X, p.pie ?? 0))
        Dt = Dp.clone().multiply(giroEje(X, -(p.punta ?? 0)))
      } else {
        const [x, z] = p.planta ?? [0.16, 0]
        const plano = V(esp ? -x : x, (p.y ?? 0) + TOBILLO, z)
        const des = this.p0[L + "ToeBase"].clone().sub(this.p0[L + "Foot"])
        const t = p.talon ?? 0
        const bola = plano.clone().add(des.clone().applyQuaternion(Ry))
        Dp = Ry.clone().multiply(giroEje(X, t))
        const pivota = t >= 0 || p.borde
        A = pivota ? bola.sub(des.clone().applyQuaternion(Dp)) : plano.clone().add(V(0, 0.03 * Math.sin(rad(-t)), 0))
        Dt = pivota ? Ry : Dp
      }
      const frente = V(0, 0, 1).applyQuaternion(Ry)
      const polo = p.polo ? this.vec(p.polo, marco, esp) : frente.add(V(0, 0, 0.6).applyQuaternion(pel)).add(V(0, 0.15, 0))
      const q = this.dosHuesos(S, A, L_MUSLO, L_PIERNA, polo, "pie " + (s > 0 ? "izq" : "der"))
      a = q.a
      b = q.b
      n = q.k.clone().cross(q.u).normalize()
    }
    this.poner(L + "UpLeg", delta(a, perp(n, a), r.m, r.nm))
    const Dc = delta(b, perp(n, b), r.c, r.nc)
    this.poner(L + "Leg", Dc)
    if (!Dp) {
      Dp = Dc.clone().multiply(giroEje(X, p.pie ?? 12))
      Dt = Dp.clone().multiply(giroEje(X, -(p.punta ?? 0)))
    }
    const A = this.poner(L + "Foot", Dp)
    this.poner(L + "ToeBase", Dt)
    this.pies[s > 0 ? "i" : "d"] = { t: A.clone(), rodilla: this.P[L + "Leg"].clone(), q: Dp.clone(), cadera: S.clone(), pierna: b.clone() }
  }
}
