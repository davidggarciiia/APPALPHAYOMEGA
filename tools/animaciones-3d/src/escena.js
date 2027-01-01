// Estudio y personaje. Piel con luz difundida, pelo iluminado como volumen, suelo con reflejo y acabado de cámara.
import * as THREE from "three"
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js"
import { crearMusculos } from "/src/musculos.js"

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const lin = (r, g, b) => new THREE.Color().setRGB(r, g, b, THREE.LinearSRGBColorSpace)

function ruido(tam, escala, semilla = 1, trama = 0) {
  // Relieve fino: poro de la piel o, con `trama`, punto del tejido técnico.
  const datos = new Uint8Array(tam * tam * 4)
  let s = semilla * 9301
  const azar = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  const base = Array.from({ length: tam * tam }, azar)
  for (let y = 0; y < tam; y++)
    for (let x = 0; x < tam; x++) {
      let v = 0
      for (const [dx, dy, p] of [[0, 0, 0.4], [1, 0, 0.15], [0, 1, 0.15], [-1, 0, 0.15], [0, -1, 0.15]])
        v += p * base[((y + dy + tam) % tam) * tam + ((x + dx + tam) % tam)]
      if (trama) v = v * (1 - trama) + trama * (0.5 + 0.25 * Math.sin((x / tam) * Math.PI * 64) + 0.25 * Math.sin((y / tam) * Math.PI * 64 + (Math.floor((x / tam) * 32) % 2) * Math.PI))
      const i = (y * tam + x) * 4
      datos[i] = datos[i + 1] = datos[i + 2] = v * 255
      datos[i + 3] = 255
    }
  const t = new THREE.DataTexture(datos, tam, tam)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(escala, escala)
  t.generateMipmaps = true
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.magFilter = THREE.LinearFilter
  t.anisotropy = 4
  t.needsUpdate = true
  return t
}

/** Retoques de sombreado comunes: difusión de la piel, normal del pelo y músculo encendido. */
function retocar(m, { piel, pelo, musculo } = {}) {
  m.onBeforeCompile = (s) => {
    if (musculo) {
      Object.assign(s.uniforms, musculo)
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 aMus;\nattribute float aFib;\nvarying vec4 vMus;\nvarying float vFib;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvMus = aMus; vFib = aFib;")
      s.fragmentShader = s.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform vec4 uMus;\nuniform float uPulso;\nvarying vec4 vMus;\nvarying float vFib;")
        .replace("#include <opaque_fragment>", `
          float mp = dot(vMus.xy, uMus.xy), ms = dot(vMus.zw, uMus.zw);
          float canto = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 2.0);
          float fibra = 0.86 + 0.14 * sin(vFib * 760.0);
          float borde = smoothstep(0.02, 0.3, mp) * (1.0 - smoothstep(0.3, 0.75, mp));
          vec3 brasa = mix(vec3(1.0, 0.025, 0.004), vec3(1.0, 0.17, 0.012), saturate(mp * 0.8 + canto * 0.5));
          outgoingLight = mix(outgoingLight, outgoingLight * vec3(1.0, 0.42, 0.32), saturate(mp));
          outgoingLight += brasa * (mp * (0.3 + 0.7 * canto) * fibra + borde * 0.16) * (0.55 + uPulso) + vec3(1.0, 0.13, 0.02) * ms * (0.07 + 0.22 * canto) * fibra * (0.5 + uPulso);
          #include <opaque_fragment>`)
    }
    if (piel) {
      // Tono algo más neutro que la textura, sobre todo en las piernas.
      s.fragmentShader = s.fragmentShader.replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))), diffuseColor.rgb, 0.8) * vec3(1.04, 1.02, 0.98);")
      // La luz entra y sale teñida: el paso a la sombra es cálido y gradual en lugar de un corte duro.
      const luz = THREE.ShaderChunk.lights_physical_pars_fragment.replace(
        "vec3 irradiance = dotNL * directLight.color;",
        "vec3 irradiance = dotNL * directLight.color;\n\tvec3 abre = vec3(0.2, 0.1, 0.075);\n\tvec3 difunde = saturate((vec3(dot(geometryNormal, directLight.direction)) + abre) / (1.0 + abre));\n\tvec3 irradianciaPiel = difunde * difunde * (3.0 - 2.0 * difunde) * directLight.color;",
      ).replace("reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );", "reflectedLight.directDiffuse += mix(irradiance, irradianciaPiel, 0.75) * BRDF_Lambert( material.diffuseColor );")
      if (!luz.includes("mix(irradiance, irradianciaPiel")) console.warn("difusión de piel sin aplicar")
      s.fragmentShader = s.fragmentShader.replace("#include <lights_physical_pars_fragment>", luz)
    }
    if (pelo) s.fragmentShader = s.fragmentShader.replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\nnormal = normalize(vNormal); nonPerturbedNormal = normal;")
  }
  m.customProgramCacheKey = () => [piel, pelo, !!musculo].join()
  return m
}

function materiales(musculo) {
  const tela = ruido(256, 22, 3, 0.55)
  const poro = ruido(256, 34, 5)
  const std = (o) => new THREE.MeshPhysicalMaterial(o)
  const textil = (r, g, b, ru = 0.74) =>
    retocar(std({ color: lin(r, g, b), roughness: ru, bumpMap: tela, bumpScale: 0.35, sheen: 0.12, sheenRoughness: 0.42, sheenColor: lin(0.2, 0.22, 0.28), envMapIntensity: 0.5, side: THREE.DoubleSide }), { musculo })
  const pelo = (k = 1) => retocar(new THREE.MeshPhysicalMaterial({ color: lin(0.041 * k, 0.0205 * k, 0.0112 * k), vertexColors: true, roughness: 0.46, specularIntensity: 0.8, specularColor: lin(1, 0.78, 0.56), envMapIntensity: 0.5, side: THREE.DoubleSide }), { pelo: true })
  return {
    poro,
    tabla: {
      "Dry · Negro": textil(0.0095, 0.0105, 0.0145),
      "Dry · Carbón": textil(0.0155, 0.017, 0.024),
      "Ribete · Negro": textil(0.006, 0.0066, 0.009, 0.66),
      "Costuras · Grafito": textil(0.03, 0.035, 0.048),
      "Gorra   /   Grafito": textil(0.054, 0.061, 0.08),
      "Latón satinado": std({ color: lin(0.9, 0.52, 0.13), metalness: 0.75, roughness: 0.32 }),
      Marfil: std({ color: lin(0.87, 0.86, 0.82), roughness: 0.52 }),
      "Calzado · Blanco": std({ color: lin(0.78, 0.77, 0.73), roughness: 0.5 }),
      "Calzado · Niebla": std({ color: lin(0.42, 0.42, 0.41), roughness: 0.55 }),
      // Base del peinado: oscura y mate, solo rellena los huecos entre mechones.
      "Castaño tostado": new THREE.MeshStandardMaterial({ color: lin(0.0125, 0.006, 0.0036), roughness: 1, envMapIntensity: 0.12, side: THREE.DoubleSide }),
      "Cejas   /   Castaño oscuro": pelo(0.62),
      "Pelo   /   Castaño cálido": pelo(1),
      "Vello   /   Castaño": pelo(0.85),
      "Reflejo de ventana": std({ color: lin(1, 0.85, 0.62), emissive: lin(1, 0.88, 0.71), emissiveIntensity: 0.7, roughness: 0.12 }),
    },
  }
}

/* ---------- decorado: nave oscura con luces de marca ---------- */
const PARED_V = "varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }"
const PARED_F = `
  uniform sampler2D uEmblema; uniform float uGiro, uFuerza; varying vec3 vP;
  float barra(float a, float c, float w){ float d = abs(a - c); return exp(-d * d / (w * w)); }
  void main(){
    float an = atan(vP.x, vP.z) - uGiro; an = mod(an + 3.14159265, 6.2831853) - 3.14159265;
    float y = vP.y;
    // Paneles acanalados que captan la luz de los tubos.
    float lama = 0.72 + 0.28 * smoothstep(-0.2, 0.8, sin(an * 150.0));
    vec3 c = mix(vec3(0.0105, 0.0115, 0.0145), vec3(0.0045, 0.005, 0.0068), smoothstep(0.0, 4.2, y)) * lama;
    float alto = smoothstep(0.12, 0.3, y) * (1.0 - smoothstep(3.5, 3.75, y));
    for (int k = 0; k < 10; k++) {
      float a0 = -3.14159265 + 0.31415927 + float(k) * 0.62831853;
      bool oro = mod(float(k), 2.0) < 0.5;
      vec3 t = oro ? vec3(1.0, 0.56, 0.17) : vec3(0.5, 0.68, 1.0);
      float d = a0; float f = oro ? 1.0 : 0.6;
      c += t * f * (barra(an, d, 0.0042) * 1.5 * alto + barra(an, d, 0.075) * 0.036 * lama * smoothstep(-0.3, 1.0, y) * (1.0 - smoothstep(2.6, 5.2, y)) + barra(an, d, 0.2) * 0.016 * (1.0 - smoothstep(1.5, 5.0, y)));
    }
    // Emblema grande retroiluminado frente a la cámara principal.
    vec2 uv = vec2(-an * 7.0 / 1.75 + 0.5, (y - 1.05) / 2.7);
    if (uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0) { vec4 e = texture2D(uEmblema, uv); c += vec3(1.0, 0.55, 0.16) * (e.r * 0.2 + e.g * 0.055) * lama * uFuerza; }
    // Neblina a ras de suelo.
    c += vec3(0.011, 0.0115, 0.0135) * exp(-y * 1.5);
    gl_FragColor = vec4(c, 1.0);
  }`


async function texturaEmblema() {
  const im = new Image()
  im.src = "/assets/emblema.png"
  await im.decode()
  const c = document.createElement("canvas"); c.width = 332; c.height = 512
  const g = c.getContext("2d", { willReadFrequently: true })
  const capa = (px) => { g.globalCompositeOperation = "source-over"; g.filter = `blur(${px}px)`; g.clearRect(0, 0, 332, 512); g.drawImage(im, 46, 70, 240, 372); g.filter = "none"; return g.getImageData(0, 0, 332, 512).data }
  const a = capa(2.2), b = capa(24), o = g.createImageData(332, 512)
  for (let k = 0; k < a.length; k += 4) { o.data[k] = a[k + 3]; o.data[k + 1] = b[k + 3]; o.data[k + 3] = 255 }
  g.putImageData(o, 0, 0)
  const t = new THREE.CanvasTexture(c)
  t.generateMipmaps = true
  t.minFilter = THREE.LinearMipmapLinearFilter
  return t
}

export function crearEstudio(canvas, ancho, alto) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true, powerPreference: "high-performance" })
  renderer.setPixelRatio(1)
  renderer.setSize(ancho, alto, false)
  renderer.toneMapping = THREE.AgXToneMapping
  renderer.toneMappingExposure = 1.32
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  renderer.info.autoReset = false
  const escena = new THREE.Scene()
  escena.background = lin(0.005, 0.0055, 0.007)

  // Reflejos: cajas de luz del estudio original, con contraluces marcados.
  const caja = new THREE.Scene()
  caja.background = lin(0.03, 0.033, 0.042)
  const panel = (x, y, z, w, h, color, i) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: color.clone().multiplyScalar(i), side: THREE.DoubleSide }))
    m.position.set(x, y - 1, z)
    m.lookAt(0, 0, 0)
    caja.add(m)
  }
  panel(-2.6, 3.6, 3.2, 2.4, 2.4, lin(1, 0.9, 0.8), 8)
  panel(2.6, 1.6, 3.6, 2.6, 3, lin(0.72, 0.82, 1), 2)
  panel(3, 2.6, -1.8, 0.7, 3.6, lin(1, 0.7, 0.38), 22)
  panel(-3.2, 2.6, -2, 0.8, 3.6, lin(0.55, 0.73, 1), 18)
  panel(0, 4.6, -0.6, 2.4, 1.6, lin(1, 0.92, 0.82), 6)
  const pm = new THREE.PMREMGenerator(renderer)
  const entorno = [pm.fromScene(caja, 0.03).texture]
  caja.children.forEach((m) => { m.position.x *= -1; m.lookAt(0, 0, 0) })
  entorno.push(pm.fromScene(caja, 0.03).texture)
  escena.environment = entorno[0]
  escena.environmentIntensity = 0.62

  const clave = new THREE.DirectionalLight(lin(1, 0.91, 0.81), 3.1)
  clave.position.set(-2.3, 4.6, 3.1)
  clave.castShadow = true
  clave.shadow.mapSize.set(2048, 2048)
  Object.assign(clave.shadow.camera, { left: -2.1, right: 2.1, top: 2.3, bottom: -1.7, near: 0.5, far: 11 })
  clave.shadow.radius = 4
  clave.shadow.bias = -0.0004
  clave.shadow.normalBias = 0.012
  // Luz cenital amplia: apoya los pies y marca los volúmenes por debajo.
  const cenital = new THREE.DirectionalLight(lin(0.9, 0.95, 1), 0.85)
  cenital.castShadow = true
  cenital.shadow.mapSize.set(768, 768)
  Object.assign(cenital.shadow.camera, { left: -1.9, right: 1.9, top: 1.9, bottom: -1.9, near: 0.5, far: 6 })
  cenital.shadow.radius = 9
  cenital.shadow.bias = -0.001
  cenital.shadow.normalBias = 0.02
  const recorte = new THREE.DirectionalLight(lin(1, 0.68, 0.36), 3.4)
  const hielo = new THREE.DirectionalLight(lin(0.5, 0.7, 1), 2.6)
  escena.add(clave, clave.target, cenital, cenital.target, recorte, recorte.target, hielo, hielo.target)

  const uPared = { uEmblema: { value: null }, uGiro: { value: 0 }, uFuerza: { value: 1 } }
  const pared = new THREE.Mesh(new THREE.CylinderGeometry(7, 7, 7, 96, 1, true), new THREE.ShaderMaterial({ uniforms: uPared, vertexShader: PARED_V, fragmentShader: PARED_F, side: THREE.BackSide, depthWrite: false }))
  pared.geometry.translate(0, 3.5, 0)
  pared.renderOrder = -2
  escena.add(pared)

  // Suelo de caucho pulido con el reflejo del entrenador y de los tubos.
  const reflejo = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter })
  const uSuelo = { uReflejo: { value: reflejo.texture }, uProy: { value: new THREE.Matrix4() }, uFoco: { value: new THREE.Vector2() } }
  const grano = ruido(256, 1, 11)
  const suelo = new THREE.Mesh(new THREE.CircleGeometry(7, 96), new THREE.MeshStandardMaterial({ color: lin(0.0135, 0.014, 0.0165), roughness: 0.9, metalness: 0, envMapIntensity: 0.12 }))
  suelo.material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uSuelo, { uGrano: { value: grano } })
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vPiso; varying vec4 vRef; uniform mat4 uProy;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvPiso = vec2(position.x, -position.y); vRef = uProy * modelMatrix * vec4(position, 1.0);")
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec2 vPiso; varying vec4 vRef; uniform sampler2D uReflejo, uGrano; uniform vec2 uFoco;")
      .replace("#include <color_fragment>", `#include <color_fragment>
        float gr = texture2D(uGrano, vPiso * 2.6).r, gg = texture2D(uGrano, vPiso * 0.37).r;
        vec2 loseta = abs(fract(vPiso + 0.5) - 0.5);
        float junta = 1.0 - smoothstep(0.004, 0.012, min(loseta.x, loseta.y));
        diffuseColor.rgb *= (0.7 + 0.6 * gr) * (0.8 + 0.4 * gg) * (1.0 - 0.55 * junta);`)
      .replace("#include <opaque_fragment>", `
        vec2 p = vPiso - uFoco; float foco = exp(-dot(p, p) / 3.6);
        vec2 ru = vRef.xy / vRef.w + (gr - 0.5) * 0.006;
        vec3 rf = textureLod(uReflejo, ru, 1.4).rgb * 0.5 + textureLod(uReflejo, ru, 3.0).rgb * 0.5;
        float rasante = pow(1.0 - saturate(normalize(vViewPosition).y * 0.0 + dot(normal, normalize(vViewPosition))), 3.0);
        outgoingLight = outgoingLight * (0.1 + 0.9 * foco) + rf * (0.34 + 0.6 * rasante) * (1.0 - 0.5 * junta);
        outgoingLight = mix(outgoingLight, vec3(0.0105, 0.0112, 0.0135), smoothstep(3.6, 7.0, length(vPiso)) * 0.85);
        #include <opaque_fragment>`)
  }
  suelo.rotation.x = -Math.PI / 2
  suelo.receiveShadow = true
  escena.add(suelo)

  // Motas en el aire: dan profundidad cuando la cámara se mueve.
  const N = 130, pm0 = new Float32Array(N * 3), az = new Float32Array(N)
  let q = 77
  const azar = () => ((q = (q * 48271) % 2147483647) / 2147483647)
  for (let k = 0; k < N; k++) { const a = azar() * 6.283, r = 0.7 + azar() * 2.6; pm0.set([Math.sin(a) * r, azar() * 2.7, Math.cos(a) * r], k * 3); az[k] = azar() }
  const gm = new THREE.BufferGeometry()
  gm.setAttribute("position", new THREE.BufferAttribute(pm0, 3)); gm.setAttribute("aAzar", new THREE.BufferAttribute(az, 1))
  const uMota = { uT: { value: 0 }, uH: { value: alto } }
  const motas = new THREE.Points(gm, new THREE.ShaderMaterial({ uniforms: uMota, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: "attribute float aAzar; uniform float uT, uH; varying float vA; void main(){ vec3 p = position; p.y = mod(p.y + uT * (0.03 + 0.05 * aAzar), 2.7); p.x += sin(uT * 0.5 + aAzar * 40.0) * 0.09; p.z += cos(uT * 0.4 + aAzar * 60.0) * 0.09; vec4 m = modelViewMatrix * vec4(p, 1.0); vA = (0.35 + 0.65 * sin(uT * 1.3 + aAzar * 90.0) * sin(uT * 1.3 + aAzar * 90.0)) * smoothstep(1.2, 2.4, -m.z); gl_Position = projectionMatrix * m; gl_PointSize = uH * (0.004 + 0.009 * aAzar * aAzar) * 3.0 / -m.z; }",
    fragmentShader: "varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vec3(1.0, 0.72, 0.4) * 0.16 * vA * smoothstep(0.5, 0.05, d), 1.0); }" }))
  motas.frustumCulled = false
  escena.add(motas)

  const camara = new THREE.PerspectiveCamera(26, ancho / alto, 0.1, 40)
  let signo = 1
  const foco = V()
  const luces = () => {
    clave.target.position.set(foco.x, 0.8, foco.z); clave.target.updateMatrixWorld()
    cenital.position.set(foco.x, 4.2, foco.z + 0.01); cenital.target.position.set(foco.x, 0, foco.z); cenital.target.updateMatrixWorld()
    uSuelo.uFoco.value.set(foco.x, foco.z)
  }
  /** Coloca clave y contraluces respecto a la cámara para que cualquier plano quede bien iluminado. */
  function iluminar(azGrados, s, centro) {
    signo = s
    foco.copy(centro)
    escena.environment = entorno[s < 0 ? 1 : 0]
    const a = (azGrados * Math.PI) / 180, en = (l, g, d, y) => { l.position.set(foco.x + Math.sin(a + g * s) * d, y, foco.z + Math.cos(a + g * s) * d) }
    escena.environmentRotation.y = 0
    en(clave, -0.92, 3.6, 4.5)
    en(recorte, 2.35, 3.2, 2.5); recorte.target.position.set(foco.x, 1, foco.z); recorte.target.updateMatrixWorld()
    en(hielo, -2.45, 3.4, 2.1); hielo.target.position.set(foco.x, 1, foco.z); hielo.target.updateMatrixWorld()
    luces()
  }
  const orientar = (s) => { signo = s }

  /* ---------- acabado ---------- */
  const rt = (o = {}) => new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, depthBuffer: false, ...o })
  const lienzo = rt({ depthBuffer: true, samples: 4 }), b1 = rt(), b2 = rt(), c1 = rt(), c2 = rt()
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), camQ = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), esQ = new THREE.Scene()
  esQ.add(quad)
  quad.frustumCulled = false
  const VQ = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }"
  const paseo = (f, u) => new THREE.ShaderMaterial({ vertexShader: VQ, fragmentShader: f, uniforms: u, depthTest: false, depthWrite: false })
  const mBrillo = paseo("uniform sampler2D t; uniform vec2 px; varying vec2 vUv; void main(){ vec3 c = vec3(0.0); for (int x = 0; x < 2; x++) for (int y = 0; y < 2; y++) { vec3 s = min(texture2D(t, vUv + (vec2(float(x), float(y)) * 2.0 - 1.0) * px).rgb, vec3(4.0)); float l = max(s.r, max(s.g, s.b)); c += s * smoothstep(1.0, 3.2, l); } gl_FragColor = vec4(c * 0.25, 1.0); }", { t: { value: null }, px: { value: new THREE.Vector2() } })
  const mBorra = paseo("uniform sampler2D t; uniform vec2 d; varying vec2 vUv; void main(){ vec3 c = texture2D(t, vUv).rgb * 0.196; c += (texture2D(t, vUv + d * 1.411).rgb + texture2D(t, vUv - d * 1.411).rgb) * 0.297; c += (texture2D(t, vUv + d * 3.294).rgb + texture2D(t, vUv - d * 3.294).rgb) * 0.0945; c += (texture2D(t, vUv + d * 5.18).rgb + texture2D(t, vUv - d * 5.18).rgb) * 0.0104; gl_FragColor = vec4(c, 1.0); }", { t: { value: null }, d: { value: new THREE.Vector2() } })
  const uFin = { t: { value: null }, a: { value: null }, b: { value: null }, barrido: { value: new THREE.Vector2() }, zoom: { value: 0 }, destello: { value: 0 } }
  const mFin = paseo(`uniform sampler2D t, a, b; uniform vec2 barrido; uniform float zoom, destello; varying vec2 vUv;
    void main(){
      vec3 c;
      if (abs(barrido.x) + abs(barrido.y) + abs(zoom) > 0.0005) {
        c = vec3(0.0);
        float az = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        for (int k = 0; k < 20; k++) { float f = (float(k) + az) / 20.0 - 0.5; vec2 u = vUv + barrido * f - (vUv - 0.5) * zoom * (f + 0.5); c += texture2D(t, clamp(u, 0.001, 0.999)).rgb; }
        c /= 20.0;
      } else c = texture2D(t, vUv).rgb;
      c += texture2D(a, vUv).rgb * 0.24 + texture2D(b, vUv).rgb * 0.3;
      c = c * (1.0 + destello * vec3(2.6, 2.1, 1.6));
      vec2 v = (vUv - vec2(0.5, 0.52)) * vec2(1.0, 0.92); c *= 1.0 - smoothstep(0.32, 0.82, length(v)) * 0.62;
      gl_FragColor = vec4(c, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      // Contraste medio-alto y color vivo, como el ajuste del archivo original.
      vec3 g = gl_FragColor.rgb; float l = dot(g, vec3(0.2126, 0.7152, 0.0722));
      g = mix(vec3(l), g, 1.1); g = saturate(g); vec3 s = g * g * (3.0 - 2.0 * g); g = mix(g, s, 0.5);
      g = max(vec3(0.0), g * 1.035 - 0.012);
      gl_FragColor.rgb = g;
    }`, uFin)
  const pasa = (m, d) => { quad.material = m; renderer.setRenderTarget(d); renderer.render(esQ, camQ) }
  const camR = new THREE.PerspectiveCamera(), sesgo = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1), tam = new THREE.Vector2()
  const ocultosEnReflejo = [suelo, motas]
  function medidas() {
    renderer.getDrawingBufferSize(tam)
    const { x: w, y: h } = tam
    if (lienzo.width === w && lienzo.height === h) return
    lienzo.setSize(w, h); reflejo.setSize(w >> 2, h >> 2); b1.setSize(w >> 2, h >> 2); b2.setSize(w >> 2, h >> 2); c1.setSize(w >> 4, h >> 4); c2.setSize(w >> 4, h >> 4)
    uMota.uH.value = h
  }
  /** Dibuja la escena con reflejo, resplandor y ajuste de color. `t` son segundos de vídeo. */
  function pintar({ t = 0, barrido = [0, 0], zoom = 0, destello = 0, turno = -1 } = {}) {
    medidas()
    uMota.uT.value = t
    camara.updateMatrixWorld()
    // Reflejo y sombra cenital se alternan: a 30 fotogramas por segundo no se aprecia y ahorra un tercio.
    const conReflejo = turno < 0 || turno % 2 === 0
    cenital.shadow.autoUpdate = false
    cenital.shadow.needsUpdate = turno < 0 || turno % 2 === 1
    renderer.shadowMap.autoUpdate = true
    if (conReflejo) {
    // Cámara simétrica bajo el suelo para el reflejo.
    camR.projectionMatrix.copy(camara.projectionMatrix)
    const e = camara.matrixWorld.elements, S = new THREE.Matrix4().makeScale(1, -1, 1)
    camR.matrixAutoUpdate = false
    camR.matrixWorldAutoUpdate = false
    camR.matrixWorld.copy(S).multiply(camara.matrixWorld).multiply(new THREE.Matrix4().makeScale(1, -1, 1))
    camR.matrixWorldInverse.copy(camR.matrixWorld).invert()
    camR.projectionMatrixInverse.copy(camR.projectionMatrix).invert()
    // La imagen simétrica queda del revés: se compensa al proyectarla.
    uSuelo.uProy.value.copy(sesgo).multiply(camR.projectionMatrix).multiply(camR.matrixWorldInverse)
    const vis = ocultosEnReflejo.map((o) => o.visible)
    ocultosEnReflejo.forEach((o) => { o.visible = false })
    renderer.setRenderTarget(reflejo); renderer.clear(); renderer.render(escena, camR)
    ocultosEnReflejo.forEach((o, k) => { o.visible = vis[k] })
    renderer.shadowMap.autoUpdate = false
    }
    renderer.setRenderTarget(lienzo); renderer.clear(); renderer.render(escena, camara)
    renderer.shadowMap.autoUpdate = true
    mBrillo.uniforms.t.value = lienzo.texture; mBrillo.uniforms.px.value.set(1 / lienzo.width, 1 / lienzo.height); pasa(mBrillo, b1)
    const borra = (d, x, y) => { mBorra.uniforms.t.value = d.texture; mBorra.uniforms.d.value.set(x, y) }
    borra(b1, 1 / b1.width, 0); pasa(mBorra, b2); borra(b2, 0, 1 / b1.height); pasa(mBorra, b1)
    borra(b1, 1.6 / b1.width, 0); pasa(mBorra, c1); borra(c1, 0, 1 / c1.height); pasa(mBorra, c2); borra(c2, 1.5 / c1.width, 0); pasa(mBorra, c1); borra(c1, 0, 1.5 / c1.height); pasa(mBorra, c2)
    uFin.t.value = lienzo.texture; uFin.a.value = b1.texture; uFin.b.value = c2.texture
    uFin.barrido.value.set(...barrido); uFin.zoom.value = zoom; uFin.destello.value = destello
    pasa(mFin, null)
  }
  const listo = texturaEmblema().then((t) => { uPared.uEmblema.value = t })
  /** De lejos bastan parte de los mechones (están barajados); de cerca se dibujan todos. */
  const melena = [], densidad = (k) => { for (const [g, n] of melena) g.setDrawRange(0, Math.floor((n * k) / 6) * 6) }
  return { melena, densidad, renderer, escena, camara, clave, suelo, orientar, iluminar, pintar, pared: uPared, ocultosEnReflejo, listo }
}

/** La textura trae las piernas más oscuras y anaranjadas que los brazos: se igualan sobre el color de vértice. */
function igualarPiel(o) {
  const im = o.material.map.image, c = document.createElement("canvas"), n = 512
  c.width = c.height = n
  const x = c.getContext("2d", { willReadFrequently: true })
  x.drawImage(im, 0, 0, n, n)
  const d = x.getImageData(0, 0, n, n).data, P = o.geometry.attributes.position, U = o.geometry.attributes.uv, C = o.geometry.attributes.color
  const li = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
  const media = (f) => { const s = [0, 0, 0]; let q = 0; for (let k = 0; k < P.count; k++) if (f(P.getX(k), P.getY(k))) { const i = (Math.min(n - 1, Math.floor((U.getY(k) % 1) * n)) * n + Math.min(n - 1, Math.floor((U.getX(k) % 1) * n))) * 4; for (let j = 0; j < 3; j++) s[j] += li(d[i + j]) * C.getComponent(k, j); q++ } return s.map((v) => v / q) }
  const brazo = media((a, y) => Math.abs(a) > 0.3 && y > 0.9), pierna = media((a, y) => y < 0.62 && y > 0.25)
  const k3 = brazo.map((v, j) => Math.min(2, (v / pierna[j]) * 0.97))
  for (let k = 0; k < P.count; k++) { const w = 1 - Math.max(0, Math.min(1, (P.getY(k) - 0.8) / 0.15)); if (w > 0 && Math.abs(P.getX(k)) < 0.4) for (let j = 0; j < 3; j++) C.setComponent(k, j, C.getComponent(k, j) * (1 + (k3[j] - 1) * w)) }
  C.needsUpdate = true
  return { brazo, pierna, k3 }
}

export async function cargarEntrenador(est, url) {
  await est.listo
  const gltf = await new GLTFLoader().loadAsync(url)
  const raiz = gltf.scene
  const musculos = crearMusculos(raiz)
  const { poro, tabla } = materiales(musculos.uni)
  const huesos = {}
  const vistos = new Set()
  raiz.traverse((o) => {
    if (o.isBone) huesos[o.name.replace(/^mixamorig:?/, "")] = o
    if (!o.isMesh) return
    o.castShadow = o.receiveShadow = true
    o.frustumCulled = false
    const n = o.material.name
    vistos.add(n)
    if (n.startsWith("Piel")) {
      const m = new THREE.MeshPhysicalMaterial({ map: o.material.map, vertexColors: true, color: lin(0.8, 0.93, 0.98), roughness: 0.5, bumpMap: poro, bumpScale: 0.3, specularIntensity: 0.75, envMapIntensity: 0.85 })
      m.map.anisotropy = 8
      window.tonoPiel = igualarPiel(o)
      o.material = retocar(m, { piel: true, musculo: musculos.uni })
    } else if (n.startsWith("Ojos")) {
      o.material = new THREE.MeshPhysicalMaterial({ map: o.material.map, color: lin(0.62, 0.58, 0.56), alphaTest: 0.5, roughness: 0.16, clearcoat: 0.5, clearcoatRoughness: 0.05, envMapIntensity: 0.55 })
      o.castShadow = false
    } else if (tabla[n]) {
      o.material = tabla[n]
      if (/^(Cejas|Pelo|Vello)/.test(n)) { o.castShadow = false; est.ocultosEnReflejo.push(o); if (o.geometry.index.count > 60000) est.melena.push([o.geometry, o.geometry.index.count]) }
      if (/^(Latón|Marfil|Costuras)/.test(n)) o.castShadow = false
      if (n.startsWith("Reflejo")) { o.castShadow = false; est.ocultosEnReflejo.push(o) }
    } else console.warn("material sin equivalencia", n)
  })
  est.escena.add(raiz)
  return { raiz, huesos, musculos, materiales: [...vistos] }
}
