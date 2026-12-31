const { getDefaultConfig } = require("expo/metro-config")

/**
 * Expo detecta los workspaces y resuelve las dependencias desde su consumidor.
 * Forzar una búsqueda plana hace que Expo cargue dependencias de Jest del móvil
 * con versiones incompatibles, aunque el lockfile tenga ambas versiones correctas.
 */
const config = getDefaultConfig(__dirname)

/**
 * Una sola copia de zod y sin sus traducciones.
 *
 * `packages/shared` se compila a CommonJS y la app usa ESM, así que Metro metía
 * las dos ediciones de zod. Cada una arrastraba además los mensajes de error en
 * unos 60 idiomas, que la app no enseña nunca: sus textos son propios. Era un
 * megabyte que había que descargar y evaluar antes de ver la primera pantalla.
 */
const DENTRO_DE_ZOD = /[\\/]node_modules[\\/]zod[\\/]/
const TODOS_LOS_IDIOMAS = /[\\/]locales[\\/]index\.c?js$/
const resolverAnterior = config.resolver.resolveRequest

config.resolver.resolveRequest = (contexto, modulo, plataforma) => {
  if (DENTRO_DE_ZOD.test(contexto.originModulePath) && TODOS_LOS_IDIOMAS.test(modulo)) {
    return { type: "empty" }
  }
  const esZod = modulo === "zod" || modulo.startsWith("zod/")
  const entorno = esZod ? { ...contexto, isESMImport: true } : contexto
  return (resolverAnterior ?? contexto.resolveRequest)(entorno, modulo, plataforma)
}

/**
 * En la web publicada cada módulo se evalúa al usarse por primera vez y no todos al
 * arrancar. En iOS y Android se deja como viene hasta medirlo en un teléfono: cambia
 * el orden de los efectos de carga y aquí no hay dónde comprobarlo (ADR 0007).
 */
const opcionesAnteriores = config.transformer.getTransformOptions
config.transformer.getTransformOptions = async (entradas, opciones, dependencias) => {
  const base = await opcionesAnteriores(entradas, opciones, dependencias)
  if (opciones.platform !== "web" || opciones.dev) return base
  return { ...base, transform: { ...base.transform, inlineRequires: true } }
}

module.exports = config
