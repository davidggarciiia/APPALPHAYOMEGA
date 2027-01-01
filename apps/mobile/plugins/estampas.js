const { cpSync } = require("node:fs")
const { join } = require("node:path")
const { withDangerousMod } = require("expo/config-plugins")

/**
 * Mete en el APK las imágenes pequeñas de los ejercicios para verlas sin cobertura. Van como
 * archivos sueltos y no con `require`: 1.383 recursos registrados pesarían en cada arranque y
 * en cada actualización.
 */
module.exports = (config) =>
  withDangerousMod(config, [
    "android",
    (mod) => {
      const { projectRoot, platformProjectRoot } = mod.modRequest
      cpSync(
        join(projectRoot, "public/ejercicios/mini"),
        join(platformProjectRoot, "app/src/main/assets/ejercicios"),
        { recursive: true },
      )
      return mod
    },
  ])
