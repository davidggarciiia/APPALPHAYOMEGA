import { AL_REVES, alReves, LADOS } from "/src/ajustes.js"
import { T1 } from "/src/tabla1.js"
import { T2 } from "/src/tabla2.js"
import { T3 } from "/src/tabla3.js"
import { T4 } from "/src/tabla4.js"
export const TABLA = { ...T1, ...T2, ...T3, ...T4 }
for (const i of AL_REVES) { const f = TABLA[i]; TABLA[i] = () => alReves(f()) }
for (const [i, lado] of Object.entries(LADOS)) { const f = TABLA[i]; TABLA[i] = () => ({ ...f(), lado }) }
