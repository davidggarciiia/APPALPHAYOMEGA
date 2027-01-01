# Cómo propone la app las subidas de peso

Código: `apps/mobile/src/entrenamiento/sesion/propuesta-carga.ts`. Lo ven el cliente al entrenar
y el entrenador en la ficha de cada sesión («La próxima vez»), con la misma regla.

## La regla

Doble progresión: primero se ganan repeticiones dentro del rango y después se sube el peso.

| La última vez…                                               | Hoy                                        |
| ------------------------------------------------------------ | ------------------------------------------ |
| Todas las series al tope del rango y con el RIR pedido o más | **Sube** el salto de su material           |
| Alguna serie sin llegar al tope, o faltan series             | Mismo peso, a por más repeticiones         |
| Fue subiendo de peso porque las primeras series le sobraban  | El último peso, desde la primera serie     |
| Tope alcanzado, pero con menos RIR del pedido                | Mismo peso, con más margen                 |
| Tope alcanzado sin apuntar el RIR                            | Mismo peso y se pide el RIR                |
| La mitad de las series por debajo del mínimo                 | **Baja**, según lo que faltó en la primera |
| Cuatro semanas o más sin hacerlo                             | Mismo peso                                 |
| Semana de descarga                                           | Mismo peso, nunca sube                     |
| Fase con porcentaje de carga                                 | Manda el porcentaje del entrenador         |

Entre series solo avisa si la anterior se alejó **dos o más** repeticiones de lo previsto.
El RIR que dice una persona suele fallar en una, así que por una no se cambia el peso.

## Cuánto sube

| Material                              | Salto                      |
| ------------------------------------- | -------------------------- |
| Barra, multipower, polea y máquina    | 2,5 kg                     |
| Lo mismo, pierna y glúteo desde 50 kg | 5 kg                       |
| Mancuernas de menos de 10 kg          | 1 kg por mancuerna         |
| Mancuernas de 10 kg o más             | 2 kg por mancuerna         |
| Kettlebell                            | 4 kg                       |
| Sin carga, bandas y suspensión        | 1 repetición más por serie |

- Si el entrenador escribe «Subida (kg)» en la rutina, se usa esa cifra siempre.
- Si sobró mucho puede subir más de un salto, pero no pasa del 10 % de la carga.
- Si el siguiente peso ya supone más del 10 % (mancuernas ligeras), pide antes dos repeticiones
  más que el tope.

## Quién decide

- Sin kilos en la rutina, el peso propuesto aparece ya puesto y con un toque se vuelve al anterior.
- Con kilos fijados por el entrenador no se cambian: la propuesta queda como botón.
- Nada se registra hasta que el cliente pulsa «Registrar serie».

## De dónde sale

- Subir entre un 2 y un 10 % cuando se superan en una o dos las repeticiones previstas, con saltos
  mayores en ejercicios de varias articulaciones:
  [ACSM 2009](https://pubmed.ncbi.nlm.nih.gov/19204579/) y su
  [versión de 2002](https://sfu.ca/~ryand/kin343/ACSMresistance.pdf).
- Progresar en repeticiones o en carga da resultados parecidos en ocho semanas:
  [Plotkin y otros, 2022](https://pubmed.ncbi.nlm.nih.gov/36199287/).
- Subir al llegar al tope con el RIR objetivo y corregir alrededor de un 4 % por repetición:
  [Ripped Body](https://rippedbody.com/progression/). Es experiencia de entrenadores, no un estudio.
- Saltos menores en ejercicios de aislamiento:
  [Legion](https://legionathletics.com/isolation-exercise-progress). También es experiencia.
- Saltos de 1–2 kg arriba y 2–4 kg abajo en principiantes, y el doble en avanzados:
  [guía del CSCS](https://app.achievable.me/study/cscs/learn/program-design-for-resistance-training-training-frequency-exercise-order-and-training-load-and-repetitions).
- El RIR se estima mejor cerca del fallo y suele fallar en torno a una repetición. Resumen de los
  estudios de Zourdos y otros; un punto de partida es
  [este artículo](https://pmc.ncbi.nlm.nih.gov/articles/PMC10901726).

Los umbrales concretos (cuatro semanas, 50 kg, mitad de las series) son decisiones de esta app
dentro de esos márgenes. Si el entrenador quiere otros, están al principio del archivo.
