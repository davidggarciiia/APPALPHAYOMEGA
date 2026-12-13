# Cómo hacer el tutorial de un ejercicio

Cada tutorial es un vídeo horizontal de 10 s (1920×1080, 24 fps, 240 fotogramas) del muñeco 3D de David
haciendo el ejercicio, con rótulos de la marca y flechas que señalan los puntos clave de la técnica.

Un ejercicio son **dos archivos** en `ejercicios/`:

- `<slug>.py` — material, poses y planos de cámara (Blender, usando `lib_tutorial.py`).
- `<slug>.json` — título, grupo muscular y, por plano, el titular y las llamadas (etiqueta + flecha).

Ejemplo completo y probado: `ejercicios/press_banca.py` y `ejercicios/press_banca.json`. Léelos primero,
y lee `lib_tutorial.py` entero (es corto): ahí están `Pose`, el material y `ejecutar`.

## Flujo de trabajo

```bash
bash tutorial.sh prueba <slug>
```

Renderiza el fotograma central de cada plano, imprime las coordenadas de todas las anclas en ese
fotograma (líneas `ANCLAS …`, en píxeles de 1920×1080) y compone la vista previa con rótulos en
`salida/<slug>/prueba/hoja.png` (y `vista_*.png` a tamaño real). **Abre esas imágenes y míralas** tras
cada cambio: es la única forma de saber si la pose es anatómicamente correcta y si los rótulos tapan algo.
Para ver otros momentos del movimiento (arriba y abajo de la repetición), añade `FRAMES="60,95"` delante.

No ejecutes `tutorial.sh final`: el render completo lo lanza quien coordina, de uno en uno.

## Estructura fija del vídeo

| plano    | fotogramas | contenido |
|----------|-----------:|-----------|
| `intro`  | 54 | plano general; el título ocupa la izquierda, así que el muñeco debe quedar en la mitad derecha (x > 950) |
| paso 1   | 76 | un ángulo que enseñe bien el primer punto clave; 2 llamadas |
| paso 2   | 76 | otro ángulo distinto para el segundo punto clave; 2 llamadas |
| `cierre` | 34 | plano general; encima va la animación del logo (no lleva textos) |

Los nombres de los dos pasos los eliges tú (una palabra en minúsculas: `bajada`, `subida`, `agarre`…) y
deben coincidir en el `.py` y en el `.json`.

## Reglas de encuadre

- En los dos pasos, todo el muñeco y el material dentro de x 80–1840, y 170–900. Abajo a la izquierda
  (x < 800, y > 850) va el titular del paso: que no haya nada importante debajo.
- Cámaras con sentido: que se vea lo que se explica (un disco delante del hombro arruina el plano).
  El muñeco de pie mira a −Y; su lado izquierdo (L) es +X.
- La cámara se mueve muy poco dentro de un plano (10–30 cm entre `cam0` y `cam1`).
- Las sombras están desactivadas a propósito. No toques luces ni motor de render.

## Reglas de pose

- Pies clavados: usa `Pose.pie` / `Pose.pies_en_suelo` con el tobillo a `TOBILLO` (0,09 m) para que no floten ni se hundan.
- Manos al material: `Pose.mano(lado, punto)` y mueve el objeto al mismo punto con `mover`.
- Primero tronco (`giro` de raiz/columna/pecho y `cadera`), luego piernas, luego brazos.
- Una repetición dura 72 fotogramas (`repeticion(i)`); usa el `desfase` de cada plano para que el momento
  que explicas caiga hacia la mitad del plano, que es cuando aparecen las flechas.
- Nada debe atravesar nada: ni la barra el cuerpo, ni las manos los muslos, ni los pies el suelo.
- Si necesitas material que no está en la librería (kettlebell, cajón…), constrúyelo en tu `.py` con
  `caja` y `cilindro`. **No edites** `lib_tutorial.py`, `crear_muneco.py` ni nada dentro de `video/`.

## Textos (`<slug>.json`)

- Sal de la ficha del ejercicio en `apps/api/src/catalogo-ejercicios/catalogo-inicial.ts` (`pasos`, `evita`,
  `consejos`). No inventes técnica que no esté ahí; resume.
- `titulo`: el nombre del ejercicio, corto (quita «con barra» si no cabe). `grupo`: el grupo muscular principal.
- Cada paso: `titulo` de una palabra (máx. 12 letras) y 2 llamadas.
- Cada llamada: `texto` de 1–2 líneas, máx. 22 caracteres por línea; `ancla` (una de las que imprime
  `ANCLAS`, o una de tus `anclas_extra`); `origen` [x, y] = punto del borde de la etiqueta del que sale la
  flecha; `lado` = dónde queda la etiqueta respecto al origen (`arriba`, `abajo`, `izq`, `der`);
  `desde` = fotograma del plano en que aparece (8 la primera, 30 la segunda); `curva` opcional (±0,1–0,2).
- Coloca las etiquetas en zonas vacías, a 150–400 px del ancla, sin tapar al muñeco y sin que la flecha
  cruce la cara ni el material. Etiquetas dentro de x 60–1860, y 130–840.

## Hecho cuando

`bash tutorial.sh prueba <slug>` termina sin errores y en `hoja.png` se ve: el ejercicio reconocible y
bien ejecutado en los dos extremos de la repetición, los pies en el suelo, el material en las manos, las
flechas apuntando a la articulación correcta y ningún rótulo tapando al muñeco.
