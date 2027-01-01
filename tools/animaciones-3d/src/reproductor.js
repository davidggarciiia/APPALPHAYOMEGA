// Monta un ejercicio en el estudio, encuadra el ciclo completo y dibuja cualquier fase.
import * as THREE from "three"
import { crearMaterial } from "/src/material.js"
import { V, rad } from "/src/motor.js"
import { espejo, dos } from "/src/posturas.js"

const PUNTOS = ["Hips", "Head", "Neck", "LeftArm", "RightArm", "LeftForeArm", "RightForeArm", "LeftHandMiddle2", "RightHandMiddle2", "LeftLeg", "RightLeg", "LeftFoot", "RightFoot", "LeftToeBase", "RightToeBase"]
const HOLGURA = { Head: 0.24, LeftToeBase: 0.12, RightToeBase: 0.12, LeftFoot: 0.1, RightFoot: 0.1, Hips: 0.17, LeftHandMiddle2: 0.09, RightHandMiddle2: 0.09 }

export class Reproductor {
  constructor(est, motor) {
    this.est = est
    this.motor = motor
    this.region = { x0: 0.05, x1: 0.95, y0: 0.04, y1: 0.96 }
  }

  /** `refleja` intercambia izquierda y derecha para que el lado activo sea el que dice el texto. */
  cargar(def, vista = 0, refleja = false) {
    if (this.grupo) {
      this.est.escena.remove(this.grupo)
      this.grupo.traverse((o) => o.geometry?.dispose())
    }
    this.def = def
    this.refleja = false
    const m = crearMaterial(def.material)
    this.grupo = m.grupo
    this.mover = m.mover
    this.est.escena.add(m.grupo)
    this.avisos = new Set()
    // Nube de puntos del ciclo: articulaciones con su grosor y material que cuelga del cuerpo.
    const nube = []
    let suelo = 9
    const n = 16
    for (let k = 0; k < n; k++) {
      this.fase(k / n)
      for (const a of this.motor.avisos) this.avisos.add(a)
      for (const p of PUNTOS) {
        const q = this.motor.P[p]
        nube.push([q.clone(), HOLGURA[p] ?? 0.08])
        suelo = Math.min(suelo, q.y)
      }
      for (const o of def.material) if ((o.tipo === "barra" || o.tipo === "smith") && !o.en) {
        const { i, d } = this.motor.manos
        const c = i.g.clone().add(d.g).multiplyScalar(0.5), e = o.mano ? this.motor.manos[o.mano].eje : i.g.clone().sub(d.g).normalize()
        if (o.mano) c.copy(this.motor.manos[o.mano].g)
        const l = o.ez || o.corta ? 0.5 : 0.7
        nube.push([c.clone().addScaledVector(e, l), 0.12], [c.clone().addScaledVector(e, -l), 0.12])
      }
      for (const p of def.encuadre ? def.encuadre(this.motor) : []) nube.push([Array.isArray(p) ? V(...p) : p, 0.05])
    }
    this.suelo = suelo
    this.refleja = refleja
    if (refleja) for (const [p] of nube) p.x = -p.x
    this.nube = nube
    this.encuadrar(vista)
    return [...this.avisos]
  }

  encuadrar(vista = 0) {
    const [az, el] = Array.isArray(this.def.cam[0]) ? this.def.cam[vista % this.def.cam.length] : vista ? [this.def.cam[0] > 60 || this.def.cam[0] < -60 ? this.def.cam[0] - 55 * Math.sign(this.def.cam[0]) : this.def.cam[0] + 52, this.def.cam[1] + 3] : this.def.cam
    const lado = this.refleja && Math.abs(az) > 20 ? -az : az
    return this.colocar(lado, el)
  }

  /** `azLuz` fija las luces del plano aunque la cámara gire; `k` acerca o aleja sobre el encuadre justo. */
  colocar(az, el, signo = az < 0 ? -1 : 1, azLuz = az, k = 1) {
    const { camara } = this.est
    const dir = V(Math.sin(rad(az)) * Math.cos(rad(el)), Math.sin(rad(el)), Math.cos(rad(az)) * Math.cos(rad(el)))
    const lat = V(0, 1, 0).cross(dir).normalize(), arr = dir.clone().cross(lat)
    const t = Math.tan(rad(camara.fov / 2)), asp = camara.aspect
    const { x0, x1, y0, y1 } = this.region
    const c = V()
    for (const [p] of this.nube) c.add(p)
    c.multiplyScalar(1 / this.nube.length)
    let dist = 5, cx = 0, cy = 0
    for (let it = 0; it < 14; it++) {
      // Extremos en unidades de media pantalla para la distancia actual.
      let a = 9, b = -9, d = 9, e = -9
      for (const [p, r] of this.nube) {
        const q = p.clone().sub(c)
        const z = dist - q.dot(dir)
        const h = (q.dot(lat) - cx) / (z * t * asp), v = (q.dot(arr) - cy) / (z * t)
        const rh = r / (z * t * asp), rv = r / (z * t)
        a = Math.min(a, h - rh); b = Math.max(b, h + rh); d = Math.min(d, v - rv); e = Math.max(e, v + rv)
      }
      const kx = (b - a) / 2 / (x1 - x0), ky = (e - d) / 2 / (y1 - y0)
      dist = Math.max(this.minimo ?? 3.3, dist * Math.max(kx, ky))
      cx += ((a + b) / 2 - (x0 + x1 - 1)) * dist * t * asp * 0.9
      cy += ((d + e) / 2 - (y0 + y1 - 1)) * dist * t * 0.9
    }
    c.addScaledVector(lat, cx).addScaledVector(arr, cy)
    camara.position.copy(c).addScaledVector(dir, dist * k)
    camara.position.y = Math.max(0.1, camara.position.y)
    camara.lookAt(c)
    camara.updateMatrixWorld()
    this.vista = { az, el, dist, c }
    this.est.iluminar(azLuz, signo, this.motor.P.Hips)
  }

  fase(t) {
    const pose = this.def.pose(t)
    this.motor.aplicar(pose)
    this.grupo.updateMatrixWorld()
    this.mover(this.motor, pose.u ?? 0, (t + (this.def.desfase ?? 0)) % 1)
    this.grupo.scale.x = this.refleja ? -1 : 1
    if (this.refleja) this.motor.aplicar(espejo({ ...pose, br: dos(pose.br ?? {}), pi: dos(pose.pi ?? {}) }))
  }

  dibujar(t, o) {
    this.fase(t)
    this.est.pintar(o)
  }
}
