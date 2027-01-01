import { fireEvent, render, screen } from "@testing-library/react-native"
import { Text } from "react-native"

import { recordado, recordar } from "../lib/recuerdos"
import { SitioGuardado } from "./sitio-guardado"

jest.mock("../lib/recuerdos", () => ({ recordado: jest.fn(), recordar: jest.fn() }))

const ver = (cargando: boolean, hay = true) => (
  <SitioGuardado nombre="cita" cargando={cargando}>
    {hay ? <Text>Martes, 18:00</Text> : null}
  </SitioGuardado>
)
beforeEach(() => jest.clearAllMocks())

it("mientras carga guarda el alto de la última vez, y después apunta el nuevo", async () => {
  jest.mocked(recordado).mockReturnValue("71")
  await render(ver(true))
  expect(recordado).toHaveBeenCalledWith("alto.cita")
  expect(screen.toJSON()).toHaveStyle({ height: 71 })
  expect(screen.queryByText("Martes, 18:00")).toBeNull()
  await screen.rerender(ver(false))
  await fireEvent(screen.getByText("Martes, 18:00"), "layout", {
    nativeEvent: { layout: { height: 92.4 } },
  })
  expect(recordar).toHaveBeenLastCalledWith("alto.cita", "92")
})

it("sin apunte no reserva nada, y si no hay nada que enseñar lo olvida", async () => {
  jest.mocked(recordado).mockReturnValue(null)
  await render(ver(true, false))
  expect(screen.toJSON()).toBeNull()
  expect(recordar).not.toHaveBeenCalled()
  await screen.rerender(ver(false, false))
  expect(screen.toJSON()).toBeNull()
  expect(recordar).toHaveBeenCalledWith("alto.cita", "0")
})
