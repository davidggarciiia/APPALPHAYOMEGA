# ADR 0007: Arranque de la app y por qué no se activa el compilador de React

- **Fecha:** 2026-12-27
- **Estado:** aceptado para la web; pendiente de medir en un teléfono

## Contexto

Al abrir la app se descargaban y evaluaban 4,17 MB de JavaScript antes de ver la
primera pantalla. Se probaron cinco cambios de empaquetado sobre la misma versión,
con la web exportada, datos ficticios, la CPU frenada a la mitad y siete vueltas
alternadas por variante. Medianas en milisegundos:

| Variante                               | Cliente, primera imagen | Cliente, datos a la vista | Entrenador, primera imagen | Entrenador, datos a la vista |
| -------------------------------------- | ----------------------: | ------------------------: | -------------------------: | ---------------------------: |
| Antes                                  |                   3.312 |                     4.762 |                      3.288 |                        4.754 |
| Una sola copia de zod, sin sus idiomas |                   2.968 |                     4.322 |                      2.924 |                        4.464 |
| + reparto fino de archivos             |                   2.924 |                     4.447 |                      2.968 |                        4.609 |
| + evaluar cada módulo al usarlo        |                   2.416 |                     4.218 |                      2.376 |                        4.407 |
| + compilador de React                  |                   2.400 |                     4.231 |                      2.004 |                        4.249 |

Con la versión terminada, que ya incluye los cambios de uso, se repitió la medida:

| Medida (ms)                | Cliente, antes | Cliente, después | Entrenador, antes | Entrenador, después |
| -------------------------- | -------------: | ---------------: | ----------------: | ------------------: |
| Primera imagen             |          3.492 |            2.652 |             3.596 |               2.228 |
| Datos a la vista           |          5.054 |            4.755 |             5.227 |               4.739 |
| Trabajo del hilo principal |          4.928 |            4.811 |             4.905 |               4.558 |

El tiempo atribuido a script sube de 2,7 a unos 3,5 s, pero el trabajo total del hilo
baja: evaluar los módulos sobre la marcha lo cambia de sitio, no lo aumenta. En Android,
el paquete compilado pasa de 9,74 a 8,94 MB.

## Decisión

1. **Una sola copia de zod y sin traducciones**, en todas las plataformas. El código
   común baja de 4,17 a 3,31 MB.
2. **Reparto fino de archivos** (`experiments.chunking`), que solo afecta a la web.
3. **Evaluar cada módulo al usarlo** (`inlineRequires`) solo en la web publicada.
   Expo lo trae apagado porque cambia el orden de los efectos de carga, y en este
   equipo no hay emulador ni teléfono para comprobar el arranque nativo.
4. **El compilador de React no se activa.**

## Por qué no el compilador

`react-compiler-healthcheck` da por compatibles los 388 componentes. Aun así, al pasar
las pruebas del móvil sobre el código ya compilado fallan 51 de 2.981, frente a 4 sin
compilar. Los fallos son botones «Reintentar» que no recargan y pantallas que no se
actualizan al volver a ellas.

La causa es un patrón que esta app usa en 38 sitios de unos 30 archivos:

```tsx
useFocusEffect(
  useCallback(() => {
    api.cargar()
  }, [api, intento]),
)
```

`intento` está en la lista para repetir la lectura, pero el cuerpo no lo lee. El
compilador recalcula las dependencias a partir del cuerpo, descarta `intento` y la
función no cambia nunca: el botón deja de hacer nada, sin aviso ni error.

Con `useEffect` a secas no pasa: al compilar un ejemplo, conserva `[api, intento]`.

## Si se retoma

- Sustituir antes ese patrón por un gancho propio que reciba la lista de repetición
  aparte, y volver a pasar la suite sobre código compilado (`caller.supportsReactCompiler`
  en la configuración de `babel-jest`). El diagnóstico oficial no basta.
- Para `inlineRequires` en iOS y Android: quitar la condición de `metro.config.js`,
  generar una versión de prueba y comparar el arranque en frío en un teléfono real.

## Fuentes

- [React Compiler en Expo](https://docs.expo.dev/guides/react-compiler/)
- [Tree shaking e inlineRequires](https://docs.expo.dev/guides/tree-shaking/)
- [Rendimiento en React Native](https://reactnative.dev/docs/performance)
