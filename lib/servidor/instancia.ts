import "server-only";

import { NOMBRE_INSTANCIA } from "./config";
import { validarSpaceId } from "./hf";
import { ErrorApi } from "./respuestas";
import { buscarProyectoInstancia, listarProyectos, recordarRef, validarRef } from "./supabase";
import type { CookieHf, CookieSupabase } from "./sesion";

/**
 * Resuelve qué Space y qué proyecto de Supabase forman la instancia del usuario, sin BD propia:
 *  1. Lo que mande el cliente (query/body: spaceId, ref) — viene de su localStorage.
 *  2. Space: `{usuarioHF}/4n4-n8n`. Ref: el recordado en la cookie `n4_sb` o el proyecto llamado "4n4-n8n".
 */
export function resolverSpaceId(hf: CookieHf, pedido?: string | null): string {
  if (pedido) {
    if (!validarSpaceId(pedido)) throw new ErrorApi(400, "El identificador del Space no es válido.");
    // Solo permitimos operar Spaces de la cuenta conectada.
    if (pedido.split("/")[0].toLowerCase() !== hf.username.toLowerCase()) {
      throw new ErrorApi(403, "Ese Space no pertenece a tu cuenta de Hugging Face conectada.");
    }
    return pedido;
  }
  return `${hf.username}/${NOMBRE_INSTANCIA}`;
}

export async function resolverRef(sb: CookieSupabase, pedido?: string | null): Promise<string> {
  if (pedido) {
    if (!validarRef(pedido)) throw new ErrorApi(400, "El identificador del proyecto de Supabase no es válido.");
    return pedido;
  }
  if (sb.projectRef && validarRef(sb.projectRef)) return sb.projectRef;
  const proyecto = buscarProyectoInstancia(await listarProyectos(sb.accessToken));
  if (!proyecto) {
    throw new ErrorApi(404, "Aún no tienes una instancia instalada. Abre el asistente de instalación.");
  }
  await recordarRef(sb, proyecto.ref);
  return proyecto.ref;
}

/** Política de contraseña de n8n en 4n4: mínimo 8, al menos 1 número y 1 mayúscula. Devuelve el error o null. */
export function errorContrasena(c: unknown): string | null {
  if (typeof c !== "string" || c.length < 8) return "La contraseña debe tener al menos 8 caracteres.";
  // bcrypt solo usa los primeros 72 bytes.
  if (c.length > 64 || Buffer.byteLength(c, "utf8") > 72) return "La contraseña puede tener como máximo 64 caracteres.";
  if (!/[0-9]/.test(c)) return "La contraseña debe incluir al menos un número.";
  if (!/[A-ZÁÉÍÓÚÑÜ]/.test(c)) return "La contraseña debe incluir al menos una letra mayúscula.";
  return null;
}
