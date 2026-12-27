import { fireEvent, render, screen } from "@testing-library/react-native"
import { Text } from "react-native"
import { Modal, PlanoPrincipal } from "./modal.web"

function Ventanas({
  detalle = true,
  confirmar = true,
  otra = false,
}: {
  detalle?: boolean
  confirmar?: boolean
  otra?: boolean
}): React.JSX.Element {
  return (
    <PlanoPrincipal>
      <Text>Inicio</Text>
      {detalle && (
        <Modal visible testID="detalle">
          <Text>Detalle</Text>
        </Modal>
      )}
      {confirmar && (
        <Modal visible testID="confirmar">
          <Text>Confirmación</Text>
        </Modal>
      )}
      {otra && (
        <Modal visible testID="otra">
          <Text>Otra</Text>
        </Modal>
      )}
    </PlanoPrincipal>
  )
}
const ventana = (id: string) => screen.getByTestId(id, { includeHiddenElements: true })
const abrir = async (id: string) => fireEvent(ventana(id), "show")

it("la ventana superior aísla los planos anteriores hasta que se cierra", async () => {
  await render(<Ventanas />)
  await abrir("detalle")
  await abrir("confirmar")
  expect(ventana("detalle")).toHaveProp("aria-hidden", true)
  expect(ventana("detalle")).toHaveProp("inert", true)
  expect(ventana("confirmar")).not.toHaveProp("aria-hidden", true)
  await screen.rerender(<Ventanas confirmar={false} />)
  expect(ventana("detalle")).not.toHaveProp("aria-hidden", true)
  await screen.rerender(<Ventanas detalle={false} confirmar={false} />)
  expect(screen.getByText("Inicio")).toBeOnTheScreen()
})

it("quitar la ventana intermedia no reactiva el fondo ni duplica el cierre", async () => {
  await render(<Ventanas otra />)
  for (const id of ["detalle", "confirmar", "otra"]) await abrir(id)
  await screen.rerender(<Ventanas confirmar={false} otra />)
  expect(ventana("detalle")).toHaveProp("inert", true)
  expect(ventana("otra")).not.toHaveProp("aria-hidden", true)
  await fireEvent(ventana("otra"), "dismiss")
  await screen.rerender(<Ventanas confirmar={false} />)
  expect(ventana("detalle")).not.toHaveProp("inert", true)
})

it("la introducción mantiene el fondo inerte aunque el contenido ya se haya cargado", async () => {
  const inicio = (cubierto: boolean) => (
    <PlanoPrincipal cubierto={cubierto}>
      <Text>Detrás del vídeo</Text>
    </PlanoPrincipal>
  )
  const vista = await render(inicio(true))
  expect(screen.queryByText("Detrás del vídeo")).toBeNull()
  expect(screen.getByText("Detrás del vídeo", { includeHiddenElements: true })).toBeOnTheScreen()
  await vista.rerender(inicio(false))
  expect(screen.getByText("Detrás del vídeo")).toBeOnTheScreen()
})
