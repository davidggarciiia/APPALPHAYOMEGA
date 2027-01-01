# Datos de demostración

Una nutricionista, once clientes, seis leads, tres rutinas de ejemplo y tres semanas de citas inventados, con doce semanas de historia que se
calculan desde el día en que se siembra (hora de Madrid). Cuelgan del entrenador que ya existe en
la instalación; su cuenta no cambia.

## Sembrar

Antes tienen que existir el entrenador (`node apps/api/dist/seed.js`) y la biblioteca de ejercicios
(`preparar-catalogo`, `preparar-ampliacion` y `preparar-dataset`, con `--confirmar`; ver
[DESPLIEGUE.md](DESPLIEGUE.md)). Si falta algo, el sembrado lo dice y no escribe nada.

Se usan las mismas variables que la API (`POSTGRES_*`, `ALMACEN`, `S3_*`…) y tres más:

| Variable                | Qué es                                                                          |
| ----------------------- | ------------------------------------------------------------------------------- |
| `SEED_ENTRENADOR_EMAIL` | El correo del entrenador que firma los planes.                                  |
| `DEMO_BASE`             | El destino, escrito a mano: `POSTGRES_HOST/POSTGRES_DB`. Si no coincide, no va. |
| `DEMO_CONTRASENA`       | La contraseña de todas las cuentas de demostración, de diez caracteres o más.   |

```bash
npm run build --workspace apps/api
DEMO_BASE=localhost/alpha_omega_presentacion DEMO_CONTRASENA='…' \
  node apps/api/dist/demo/sembrar-demo.js --confirmar
```

Sin `--confirmar` solo enseña el destino. Tarda un par de minutos y más contra un servidor remoto.
Volver a ejecutarlo borra la demostración anterior y la crea de nuevo: **hazlo la mañana de la
presentación** para que «hoy» sea hoy y los leads acaben de entrar.

## Cuentas

Todas usan la contraseña de `DEMO_CONTRASENA`. El entrenador entra con la suya.

| Correo                               | Qué se ve                                                                                                                              |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| `cliente@demo.alphaomega.test`       | Lucía, la protagonista: sesión de hoy sin empezar, dieta, fotos, todo. Le quedan cuatro entrenos personales para enseñar cómo se piden |
| `nutricionista@demo.alphaomega.test` | Irene, con cinco clientes y su dieta en estados distintos                                                                              |
| `sara.ortega@demo.alphaomega.test`   | Va perfecta esta semana; su primera dieta está en borrador                                                                             |
| `nerea.campos@demo.alphaomega.test`  | Lleva dos semanas sin enviar nada                                                                                                      |
| `pablo.vidal@demo.alphaomega.test`   | Su plan acaba esta semana y ha preguntado si sigue                                                                                     |
| `marcos.gil@demo.alphaomega.test`    | Ha avisado de una molestia lumbar, sin responder                                                                                       |
| `ruben.aguilar@demo.alphaomega.test` | Baja en press de banca; dieta publicada y otra en borrador                                                                             |
| `hugo.serrano@demo.alphaomega.test`  | Boxeo; compartió ayer una foto que nadie ha revisado                                                                                   |
| `carmen.nieto@demo.alphaomega.test`  | Fuerza para mayores                                                                                                                    |
| `elena.prieto@demo.alphaomega.test`  | Readaptación de hombro; asignada a Irene, aún sin dieta                                                                                |
| `marta.lozano@demo.alphaomega.test`  | Recién llegada, sin plan                                                                                                               |
| `javier.ruiz@demo.alphaomega.test`   | Pendiente de activar: no puede entrar                                                                                                  |

En las sesiones de la demo la app pregunta el RIR después de cada serie. Las de hoy en adelante no
llevan kilos puestos: los propone ella con lo que se hizo la vez anterior ([PROGRESION.md](PROGRESION.md)).

Las fotos son maniquíes dibujados, no personas.

Marcos y Sara han pedido un entreno personal y Carmen un masaje deportivo. Esperan la respuesta del
entrenador, en su Inicio y en la Agenda. Sus teléfonos tampoco existen: el botón de WhatsApp se
abre, pero no llega a nadie. Lucía tiene además dos masajes, para enseñar que cada servicio lleva
su propio saldo.

## Borrar

```bash
DEMO_BASE=localhost/alpha_omega_presentacion node apps/api/dist/demo/limpiar-demo.js --confirmar
```

Quita las cuentas de clientes y nutricionistas acabadas en `@demo.alphaomega.test`, todo lo que
cuelga de ellas (también las fotos del almacén), los leads con teléfono `+34 400 000 …` y campaña
«demo», las tres rutinas de ejemplo del entrenador y los huecos que se abrieron en su agenda. Nada más: esos teléfonos no existen y el
formulario público los rechaza. Se puede repetir. Si el entrenador quiere conservar una rutina de
ejemplo, que la guarde antes con otro nombre: las suyas no se tocan.

Si durante la demostración la nutricionista escribe la dieta de un cliente real, el borrado se
detiene y avisa.
