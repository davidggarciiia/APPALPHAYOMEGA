import { createHash } from "node:crypto"

import type { Ia } from "@alpha-omega/shared"

import { EMPRESAS } from "./clientes-ia.js"
import { EMBLEMA } from "./emblema.js"

// Los colores son los de apps/mobile/src/tema.ts.
const ESTILO = `
*{box-sizing:border-box}
:root{color-scheme:dark}
body{margin:0;min-height:100vh;min-height:100dvh;display:grid;place-items:center;padding:24px 16px;background:#08090a;color:#fafaf9;font:16px/1.5 Inter,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
main{width:100%;max-width:420px}
img{display:block;width:72px;height:72px;margin:0 auto 20px}
h1{margin:0 0 8px;font-size:26px;line-height:1.2;letter-spacing:-.02em;text-align:center;text-wrap:balance}
p{margin:0;color:#dadadd}
.centro{text-align:center}
.caja{margin:24px 0;padding:16px 18px;background:#161719;border:1px solid #303135;border-radius:16px}
.caja ul{margin:0;padding:0;list-style:none;display:grid;gap:10px}
.caja li{padding-left:26px;position:relative}
.caja li::before{content:"";position:absolute;left:3px;top:7px;width:11px;height:6px;border:solid #f0d27d;border-width:0 0 2px 2px;transform:rotate(-45deg)}
.caja li.no::before{width:12px;height:0;top:11px;border-width:0 0 2px;border-color:#afb0b6;transform:none}
label{display:block;margin:0 0 6px;font-weight:600;font-size:15px}
input{width:100%;min-height:52px;margin:0 0 16px;padding:12px 14px;border:1px solid #797b82;border-radius:12px;background:#1b1c1f;color:#fafaf9;font:inherit}
button,.boton{display:block;width:100%;min-height:52px;padding:13px 16px;border:0;border-radius:12px;background:#f0d27d;color:#100e07;font:inherit;font-weight:700;text-align:center;text-decoration:none;cursor:pointer}
a.cancelar{display:block;padding:14px;margin-top:6px;color:#dadadd;text-align:center}
:focus-visible{outline:3px solid #f0d27d;outline-offset:3px}
.fallo{margin:0 0 16px;padding:12px 14px;border:1px solid #a35452;border-radius:12px;background:#341f21;color:#ffd4d0}
.nota{margin-top:20px;font-size:14px;color:#afb0b6;text-align:center;text-wrap:pretty}
`

/** Sin guiones ni recursos de fuera: solo este estilo y el emblema que va dentro. */
export const POLITICA_DE_LA_PAGINA = [
  "default-src 'none'",
  `style-src 'sha256-${createHash("sha256").update(ESTILO).digest("base64")}'`,
  "img-src data:",
  "form-action 'self'",
  "base-uri 'none'",
  "frame-ancestors 'none'",
].join("; ")

const limpio = (texto: string): string =>
  texto.replace(/[&<>"']/g, (letra) => `&#${String(letra.charCodeAt(0))};`)

const documento = (titulo: string, cuerpo: string, cabecera = ""): string =>
  `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">${cabecera}<title>${limpio(titulo)} · Alpha &amp; Omega</title><style>${ESTILO}</style></head><body><main><img src="${EMBLEMA}" alt="Alpha &amp; Omega" width="72" height="72">${cuerpo}</main></body></html>`

export function paginaDeAcceso(datos: {
  ia: Ia
  solicitud: string
  cancelar: string
  /** A dónde vuelve, para que se pueda comprobar. */
  destino: string
  email?: string
  fallo?: string
}): string {
  const { nombre, empresa } = EMPRESAS[datos.ia]
  const quien = datos.ia === "local" ? "un programa de este ordenador" : nombre
  return documento(
    `Conectar ${quien}`,
    `<h1>Conectar ${limpio(quien)} a tu cuenta</h1>
<p class="centro">Entra con tu correo y contraseña de la app.</p>
<div class="caja"><ul>
<li>Podrá ver y cambiar lo mismo que tú: clientes, planes, dietas, seguimiento y agenda.</li>
<li class="no">No recibirá fotos ni podrá borrar cuentas.</li>
<li class="no">No verá tu contraseña.</li>
</ul></div>
${datos.fallo === undefined ? "" : `<p class="fallo" role="alert">${limpio(datos.fallo)}</p>`}
<form method="post" action="/oauth/authorize">
<input type="hidden" name="solicitud" value="${limpio(datos.solicitud)}">
<label for="email">Correo</label>
<input id="email" name="email" type="email" autocomplete="username" inputmode="email" autocapitalize="none" required maxlength="254" value="${limpio(datos.email ?? "")}"${datos.email === undefined ? " autofocus" : ""}>
<label for="contrasena">Contraseña</label>
<input id="contrasena" name="contrasena" type="password" autocomplete="current-password" required maxlength="200"${datos.email === undefined ? "" : " autofocus"}>
<button type="submit">Conectar</button>
</form>
<a class="cancelar" href="${limpio(datos.cancelar)}">Cancelar</a>
<p class="nota">Lo que le pidas consultar pasa a ${limpio(empresa)}. Puedes desconectarla cuando quieras desde tu perfil. Volverás a ${limpio(datos.destino)}.</p>`,
  )
}

/**
 * Se vuelve con una recarga y no con una redirección: `form-action` también vigila a dónde lleva
 * la respuesta de un formulario, y cada IA salta después a donde quiere.
 */
export function paginaDeVuelta(ia: Ia, vuelta: string): string {
  const direccion = limpio(vuelta)
  const destino = ia === "local" ? "al programa" : `a ${EMPRESAS[ia].nombre}`
  return documento(
    "Conectado",
    `<h1>Listo, está conectado</h1><p class="centro">Volviendo ${limpio(destino)}…</p>
<div class="caja centro"><a class="boton" href="${direccion}">Volver ${limpio(destino)}</a></div>`,
    `<meta http-equiv="refresh" content="0;url=${direccion}">`,
  )
}

export const paginaDeFallo = (titulo: string, explicacion: string): string =>
  documento(titulo, `<h1>${limpio(titulo)}</h1><p class="centro">${limpio(explicacion)}</p>`)
