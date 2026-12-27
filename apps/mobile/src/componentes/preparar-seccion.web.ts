const cargas: Record<string, () => Promise<unknown>> = {
  "/": () => import("../../app/index"),
  "/cartera": () => import("../../app/cartera"),
  "/rutinas": () => import("../../app/rutinas/index"),
  "/catalogo": () => import("../../app/catalogo/index"),
  "/entrenamiento": () => import("../../app/entrenamiento/index"),
  "/nutricion": () => import("../../app/nutricion/index"),
  "/progreso": () => import("../../app/progreso"),
  "/mis-clientes": () => import("../../app/mis-clientes"),
  "/entrenador/fotos": () => import("../../app/entrenador/fotos"),
  "/nutricionista": () => import("../../app/nutricionista"),
  "/entrenador/cliente/[id]": () => import("../../app/entrenador/cliente/[id]/index"),
  "/entrenador/cliente/[id]/ejercicio/[ejercicioId]": () =>
    import("../../app/entrenador/cliente/[id]/ejercicio/[ejercicioId]"),
  "/entrenador/cliente/[id]/progreso": () => import("../../app/entrenador/cliente/[id]/progreso"),
  "/entrenador/cliente/[id]/sesiones": () => import("../../app/entrenador/cliente/[id]/sesiones"),
  "/entrenador/cliente/[id]/entrenos": () => import("../../app/entrenador/cliente/[id]/entrenos"),
  "/entrenador/cliente/[id]/valoraciones": () =>
    import("../../app/entrenador/cliente/[id]/valoraciones"),
  "/entrenador/cliente/[id]/plan": () => import("../../app/entrenador/cliente/[id]/plan"),
  "/entrenador/cliente/[id]/fotos": () => import("../../app/entrenador/cliente/[id]/fotos"),
  "/entrenador/cliente/[id]/molestias": () => import("../../app/entrenador/cliente/[id]/molestias"),
  "/entrenamiento/[id]": () => import("../../app/entrenamiento/[id]"),
  "/rutinas/[id]": () => import("../../app/rutinas/[id]"),
  "/cliente/nuevo": () => import("../../app/cliente/nuevo"),
  "/cliente/[id]": () => import("../../app/cliente/[id]"),
  "/reservas": () => import("../../app/reservas"),
  "/notificaciones": () => import("../../app/notificaciones"),
  "/perfil": () => import("../../app/perfil"),
}

// Solo almacena las rutas estáticas del mapa. Un fallo sigue admitiendo reintento.
const preparadas = new Set<string>()
/** Se solicita el código solo al pulsar. La pantalla decidirá qué datos necesita al abrirse. */
export function prepararSeccion(ruta: string): Promise<unknown> | undefined {
  if (preparadas.has(ruta) || !Object.hasOwn(cargas, ruta)) return undefined
  return cargas[ruta]?.().then(() => {
    preparadas.add(ruta)
  })
}
