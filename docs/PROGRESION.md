# Cómo propone la app las subidas de peso

Hay dos reglas. La **general** (`propuesta-carga.ts`) mira solo la última vez y sirve para cualquiera.
La **personal** (`progreso-personal.ts` y `senales-progreso.ts`) aprende de cada cliente y entra en
cuanto hay dos entrenos útiles de ese ejercicio. Están en `apps/mobile/src/entrenamiento/sesion/`.
Las ve el cliente al entrenar y al acabar («La próxima vez»).

## La regla general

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

## La regla personal

La diseñó y escribió Astra (ChatGPT) el 1 de enero de 2027, con revisión de Claude. Usa las seis últimas
veces de ese ejercicio y esa persona. No cuentan descargas, fases con porcentaje, días con dolor,
sesiones a medias ni rangos distintos a los de hoy.

| Qué aprende                                    | Qué hace con ello                                                        |
| ---------------------------------------------- | ------------------------------------------------------------------------ |
| Cuántas repeticiones puede hacer con cada peso | Un objetivo por serie: «Prueba a llegar a 9 en la serie 3»               |
| Cuánto pierde de una serie a la siguiente      | Si solo caen las últimas, baja esas: «20 kg y la última con 17,5»        |
| Si también cae la primera serie                | No es cansancio dentro del entreno: baja el ejercicio entero             |
| Si ya falló con el peso que tocaría            | Pide repetir el tope o acabar con más reserva antes de volver a probarlo |
| Dos veces al tope con mancuernas ligeras       | Permite el salto, aunque pase del 10 %, si el rango absorbe la caída     |
| Lo que contesta en «Contar cómo llegas hoy»    | Con dolor no sube; con poca energía se queda en el mínimo de cada serie  |

Lo que no cambia: no pasa del 10 % sobre un peso con el que ya cumplió (salvo un único salto
indivisible), no pide repeticiones fuera del rango y respeta los kilos, la subida, la descarga y los
porcentajes del entrenador. El objetivo se enseña, pero no se rellena como hecho: si alguien confirma
sin mirar, la app aprendería de datos inventados.

**Comparada con la general.** Trece perfiles inventados (quien se cansa mucho, quien apunta siempre el
mismo RIR, quien empezó muy ligero…), seis ejercicios y doce semanas cada uno:

| Media de los trece perfiles                         | General | Personal |
| --------------------------------------------------- | ------- | -------- |
| Series dentro del rango y del RIR pedido            | 58 %    | 60 %     |
| … en quien se cansa mucho                           | 39 %    | 48 %     |
| … en quien apunta siempre el mismo RIR              | 57 %    | 66 %     |
| Series por debajo del mínimo                        | 20 %    | 19 %     |
| Entrenos hasta el primero con todas las series bien | 5,3     | 4,7      |

Son simulaciones: dicen que no empeora a ningún perfil, no que una persona vaya a progresar más.
Las fórmulas y los umbrales son criterio de diseño y **los tiene que validar el entrenador**.

**Que escale.** El cálculo se hace en el teléfono (40 ejercicios con 60 sesiones, unos milisegundos). Cada
entreno abierto pide una sola vez los 24 últimos y no los guarda en el dispositivo; si no llegan en
1,5 segundos, vale la regla general. En el servidor, la migración `20270102000000_entrenos_por_cliente`
añade el índice por cliente: con 120.000 entrenos, esa consulta pasa de 12–20 ms a 0,7–3 ms. Se aplica al
publicar la API. Para añadir una señal basta una función más en `senales-progreso.ts`; para leer el
historial de otra ruta, solo cambia `leerHistorial`.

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
- La gente se queda corta al estimar las repeticiones que le quedan: 0,95 de media, con mucha
  diferencia entre personas: [Halperin y otros, 2022](https://pubmed.ncbi.nlm.nih.gov/34542869/).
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
