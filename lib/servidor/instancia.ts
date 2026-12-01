import "server-only";

import { buscarServicioInstancia, obtenerServicio, validarServiceId, type ServicioRender } from "./render";
import { ErrorApi } from "./respuestas";
import { buscarProyectoInstancia, listarProyectos, recordarRef, validarRef } from "./supabase";
import type { CookieRender, CookieSupabase } from "./sesion";

/**
 * Resuelve qué servicio de Render y qué proyecto de Supabase forman la instancia del usuario, sin BD propia:
 *  1. Lo que mande el cliente (query/body: serviceId, ref) — viene de su localStorage.
 *  2. Servicio: el web_service "4n4-n8n" del workspace conectado. Ref: el recordado en `n4_sb` o el proyecto "4n4-n8n".
 * Si se pide un serviceId, se consulta con la API key del usuario: si su clave no lo ve, no existe para él.
 */
export async function resolverServicio(render: CookieRender, pedido?: string | null): Promise<ServicioRender> {
  if (pedido) {
    if (!validarServiceId(pedido)) throw new ErrorApi(400, "El identificador del servicio de Render no es válido.");
    const s = await obtenerServicio(render.apiKey, pedido);
    if (!s) throw new ErrorApi(404, "No encontramos ese servicio en tu cuenta de Render. Vuelve a instalar desde el asistente.");
    return s;
  }
  const s = await buscarServicioInstancia(render.apiKey, render.ownerId);
  if (!s) throw new ErrorApi(404, "Aún no tienes n8n instalado en Render. Abre el asistente de instalación.");
  return s;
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
