import { nuevaComida, nuevaDieta } from "./editor-modelo"
import { distribuirSemana, copiarEntreTipos } from "./semana-editor"

let n = 0
const ids = () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`

it.each([
  ["entreno", "Entreno,Descanso,Entreno,Descanso,Entreno,Descanso,Descanso"],
  ["laborables", "Laborable,Laborable,Laborable,Laborable,Laborable,Fin de semana,Fin de semana"],
  ["turnos", "Mañana,Mañana,Tarde,Tarde,Noche,Noche,Noche"],
  ["diario", "Lunes,Martes,Miércoles,Jueves,Viernes,Sábado,Domingo"],
] as const)(
  "la semana %s deja todos los días asignados, sin prescribir contenido",
  (reparto, esperado) => {
    const inicial = {
      ...nuevaDieta(ids),
      nombre: "Equipo",
      nota: "Nota propia",
      registroComidas: false,
    }
    const d = distribuirSemana(inicial, reparto, ids)
    expect(d.semana.map((id) => d.tipos.find((t) => t.id === id)?.nombre).join(",")).toBe(esperado)
    expect(d).toMatchObject({ nombre: "Equipo", nota: "Nota propia", registroComidas: false })
    expect(
      d.tipos.every((t) => !t.comidas.length && Object.values(t.objetivo).every((v) => v === "")),
    ).toBe(true)
    expect(distribuirSemana(d, "diario", ids)).toBe(d)
  },
)
it("no reemplaza una semana en curso aunque tenga un solo tipo", () => {
  const inicial = nuevaDieta(ids)
  inicial.tipos[0]!.objetivo.proteinaG = "100"
  expect(distribuirSemana(inicial, "turnos", ids)).toBe(inicial)
})
it("la copia solo añade al destino, excluye comidas ajenas y propias y no supera el límite de diez", () => {
  const base = distribuirSemana(nuevaDieta(ids), "laborables", ids)
  const [a, b] = base.tipos
  a!.comidas = [
    nuevaComida(ids, "intercambio", "Cena"),
    nuevaComida(ids, "alternativas", "Merienda"),
  ]
  b!.comidas = Array.from({ length: 9 }, (_, i) => nuevaComida(ids, "alternativas", "Comida " + i))
  const sel = a!.comidas.map((c) => c.id)
  expect(copiarEntreTipos(base, b!.id, sel, ids)).toBe(base)
  const conCena = copiarEntreTipos(base, b!.id, [sel[0]!, b!.comidas[0]!.id, ids()], ids)
  expect(conCena.tipos[1]!.comidas).toHaveLength(10)
  const copia = conCena.tipos[1]!.comidas.at(-1)!
  expect(copia.nombre).toBe("Cena")
  expect(copia.columnas[0]!.clave).not.toBe(a!.comidas[0]!.columnas[0]!.clave)
  expect(b!.comidas).toHaveLength(9)
})
