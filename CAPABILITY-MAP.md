# Mapa de capacidades — App Alpha & Omega

> Plan activo de experiencia del cliente: [plan](tasks/plan.md) y
> [tareas](tasks/todo.md). Los planes previos y sus pendientes siguen
> disponibles en el [archivo](tasks/planes%20antiguos/2026-09-24/INDEX.md).

> Aprobado por David el 2026-09-11. Producido por `spec-driven-development`, fase 0.
> Este documento es el índice del proyecto. Las especificaciones se nombran por
> el id de módulo (`SPEC-identity.md`, `SPEC-agenda.md`...). Los ids no se renombran.
>
> Intención confirmada: [docs/intent/app-alpha-omega.md](docs/intent/app-alpha-omega.md)

## Módulos

| Id                     | Responsabilidad                                                                      | Depende de                                  |
| ---------------------- | ------------------------------------------------------------------------------------ | ------------------------------------------- |
| `identity`             | Cuentas, sesión, los cuatro roles y qué ve cada uno                                  | —                                           |
| `catalogo-ejercicios`  | Ejercicios, grupos musculares, mapa Symmetry, figuras animadas, hueco de vídeo       | `identity`                                  |
| `agenda`               | Sesión programada: cliente, fecha, hora, tipo. Clases de boxeo                       | `identity`                                  |
| `entrenamiento`        | Rutina prescrita, registro real de series/peso/reps/notas, panel del entrenador      | `identity`, `catalogo-ejercicios`, `agenda` |
| `seguimiento-corporal` | Configuración profesional de indicadores y pruebas; registro e historial del cliente | `identity`                                  |
| `nutricion`            | Dietas por comida configuradas por profesional; elección y registro del cliente      | `identity`                                  |
| `leads`                | Envíos del formulario de la landing y su seguimiento                                 | `identity`                                  |
| `fichajes`             | Registro de jornada del empleado                                                     | `identity`                                  |

## Orden de construcción

```
identity
   ├──→ catalogo-ejercicios ──┐
   ├──→ agenda ───────────────┼──→ entrenamiento
   ├──→ nutricion             │
   ├──→ seguimiento-corporal  │
   ├──→ leads                 │
   └──→ fichajes              │
```

Secuencia: `identity` → `catalogo-ejercicios` + `agenda` → `entrenamiento` →
`nutricion` + `seguimiento-corporal` → `leads` → `fichajes`

## Decisiones de frontera

- **Los horarios viven en `agenda`, no en un módulo de gestión.** La pantalla de
  inicio del cliente ya muestra "Viernes 16, boxeo, 10:00", así que `agenda` es
  necesaria desde el primer día. El panel de horarios del entrenador es su cara
  de admin y sale casi gratis.
- **El panel del entrenador vive en `entrenamiento`.** Lee únicamente el resultado
  confirmado al enviar; el borrador del cliente es privado. Son DTOs diferentes
  dentro del mismo módulo, sin duplicar la fuente de verdad.
- **`fichajes` no depende de nada salvo el login.** Se puede cortar entero sin
  tocar el resto. Por eso es el último.

## Pantallas por módulo

| Pantalla                           | Módulo                                        |
| ---------------------------------- | --------------------------------------------- |
| Login / recuperación de contraseña | `identity`                                    |
| Perfil propio                      | `identity`                                    |
| Listado de clientes (entrenador)   | `identity`                                    |
| Alta y edición de cliente          | `identity`                                    |
| Inicio cliente                     | `agenda` + `seguimiento-corporal` (compuesta) |
| Entrenos — semana                  | `entrenamiento`                               |
| Entrenos — mes                     | `agenda` + `entrenamiento`                    |
| Detalle de ejercicio               | `catalogo-ejercicios` + `entrenamiento`       |
| Librería Symmetry                  | `catalogo-ejercicios`                         |
| Panel admin de entrenos            | `entrenamiento`                               |
| Nutrición cliente y registro       | `nutricion`                                   |
| Nutrición del nutricionista        | `nutricion`                                   |
| Seguimiento corporal               | `seguimiento-corporal`                        |
| Horarios (admin)                   | `agenda`                                      |
| Leads                              | `leads`                                       |
| Fichajes                           | `fichajes`                                    |

Dieciséis pantallas, no las ocho del boceto. Las cuatro primeras no estaban
dibujadas por nadie y no son opcionales.

## Estado

| Módulo               | Spec     | Plan                  | Implementación                                                                            |
| -------------------- | -------- | --------------------- | ----------------------------------------------------------------------------------------- |
| identity             | aprobada | aprobado              | 17 de 21 tareas; pendientes originales conservados                                        |
| catalogo-ejercicios  | definida | subconjunto aprobado  | Catálogo textual integrado; figuras, vídeo y mapa pendientes                              |
| agenda               | aprobada | aprobado              | Sesiones de entrenamiento por día y cambios auditados; clases/horas fuera de esta entrega |
| entrenamiento        | aprobada | iteración de cliente  | Sesión guiada, guardado y revisión integrados; prueba en móvil físico pendiente           |
| nutricion            | aprobada | iteración de cliente  | Formato por comida, elección y registro explícito; prueba de usabilidad pendiente         |
| seguimiento-corporal | definida | iteración de cliente  | Configuración profesional, registros y progreso; prueba de usabilidad pendiente           |
| leads                | definida | aprobado              | Formulario público, avisos en el Inicio y seguimiento ([SPEC-leads](SPEC-leads.md))       |
| fichajes             | —        | fuera de esta entrega | Conserva el estado documentado en sus planes anteriores                                   |

Evidencia histórica de la iteración 2 en [su verificación archivada](tasks/planes%20antiguos/2026-09-24/entrenamiento/verificacion.md). La evidencia de esta iteración se recoge en [tareas activas](tasks/todo.md).

### Detalle de `identity`

| Fase            | Tareas  | Estado                                                         |
| --------------- | ------- | -------------------------------------------------------------- |
| 0. Andamiaje    | 1 a 4   | Hecha. Falta abrir la app en un móvil real                     |
| 1. Sesión       | 5 a 8   | Hecha                                                          |
| 2. Permisos     | 9 y 10  | Hecha. Checkpoint 2 superado tras arreglar 8 hallazgos         |
| 3. Invitaciones | 11 a 14 | 11 y 12 hechas. 13 y 14 aplazadas: falta el proyecto de Google |
| 4. Gestión      | 15 a 18 | Hecha                                                          |
| 5. Cumplimiento | 19 a 21 | 20 hecha. La 19 y la 21, aplazadas por David el 17-09          |
