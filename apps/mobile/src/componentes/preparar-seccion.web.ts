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
  "/perfil": () => import("../../app/perfil"),
}

/** Se solicita el código solo al pulsar. La pantalla decidirá qué datos necesita al abrirse. */
export function prepararSeccion(ruta: string): Promise<unknown> | undefined {
  return cargas[ruta]?.()
}
