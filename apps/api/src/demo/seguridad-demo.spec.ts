import { normalizarTelefono } from "@alpha-omega/shared"

import { esCorreoDemo, LEADS_DEMO, motivoParaNoEscribir } from "./seguridad-demo.js"

describe("límites de los datos de demostración", () => {
  const destino = "db.ejemplo.eu/alpha_omega"

  it("solo escribe con --confirmar y con el destino exacto en DEMO_BASE", () => {
    expect(motivoParaNoEscribir(destino, ["--confirmar"], destino)).toBeNull()
    expect(motivoParaNoEscribir(destino, [], destino)).toMatch(/Simulación/)
    expect(motivoParaNoEscribir(destino, ["--confirmar"], undefined)).toMatch(/sin definir/)
    for (const otra of ["localhost/alpha_omega", "alpha_omega", `${destino}_2`, ""])
      expect(motivoParaNoEscribir(destino, ["--confirmar"], otra)).toMatch(/no se escribe nada/)
  })

  it("reconoce solo los correos del dominio reservado", () => {
    expect(esCorreoDemo(" Cliente@DEMO.alphaomega.test ")).toBe(true)
    expect(esCorreoDemo("alguien@demo.alphaomega.test.com")).toBe(false)
    expect(esCorreoDemo("alguien@otrodemo.alphaomega.test")).toBe(false)
    expect(esCorreoDemo("demo.alphaomega.test@gmail.com")).toBe(false)
  })

  it("marca los leads con un teléfono que el formulario público rechaza", () => {
    expect(normalizarTelefono(`${LEADS_DEMO.telefono.startsWith}101`)).toBeNull()
  })
})
