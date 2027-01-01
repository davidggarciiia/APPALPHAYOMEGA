/* global window, sessionStorage, navigator, location, setTimeout */
/*
 * Si un archivo de código no llega (mala cobertura, o el alojamiento saturado), se vuelve a pedir.
 * web.mjs lo escribe al principio de index.html: tiene que estar antes de que Expo instale su
 * cargador, que solo lo intenta una vez.
 */
{
  let cargar
  const espera = (intento) =>
    new Promise((seguir) => setTimeout(seguir, 400 * 2 ** intento + Math.random() * 800))
  Object.defineProperty(window, "__loadBundleAsync", {
    configurable: true,
    get: () => cargar,
    set(original) {
      cargar = async (ruta) => {
        for (let intento = 1; ; intento++) {
          try {
            return await original(ruta)
          } catch (error) {
            if (intento > 3 || navigator.onLine === false) throw error
            await espera(intento)
          }
        }
      }
      cargar.isReady = original.isReady
    },
  })
  // Los primeros archivos los pide la propia página: si falla uno, hay que recargarla.
  const recargar = async ({ target }) => {
    if (target?.tagName !== "SCRIPT" || !target.defer) return
    const recargas = Number(sessionStorage.getItem("recargas")) + 1
    if (recargas > 3) return
    sessionStorage.setItem("recargas", recargas)
    await espera(recargas)
    location.reload()
  }
  window.addEventListener("error", recargar, true)
  window.addEventListener("load", () => cargar && sessionStorage.removeItem("recargas"))
}
