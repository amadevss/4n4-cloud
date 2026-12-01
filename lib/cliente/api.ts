"use client";

import type { RespuestaError } from "@/lib/tipos";

export type Resultado<T> = T | RespuestaError;

/** Llama a la API del panel y siempre devuelve JSON con `ok` (nunca lanza). */
export async function pedir<T extends { ok: true }>(
  url: string,
  opciones: { metodo?: "GET" | "POST" | "PUT"; cuerpo?: unknown; señal?: AbortSignal } = {},
): Promise<Resultado<T>> {
  const { metodo = "GET", cuerpo, señal } = opciones;
  let respuesta: Response;
  try {
    respuesta = await fetch(url, {
      method: metodo,
      cache: "no-store",
      signal: señal,
      headers: cuerpo !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: cuerpo !== undefined ? JSON.stringify(cuerpo) : undefined,
    });
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") throw e;
    return { ok: false, error: "No hay conexión con 4n4 Cloud. Revisa tu internet e inténtalo de nuevo.", codigo: "otro" };
  }

  let datos: unknown = null;
  try {
    datos = await respuesta.json();
  } catch {
    datos = null;
  }

  if (datos && typeof datos === "object" && "ok" in datos) {
    return datos as Resultado<T>;
  }
  if (respuesta.status === 401) {
    return { ok: false, error: "Tu sesión terminó. Vuelve a entrar con Google.", codigo: "no_sesion" };
  }
  return {
    ok: false,
    error: respuesta.ok
      ? "La respuesta del servidor no se pudo leer."
      : `El servidor respondió con un error (${respuesta.status}). Inténtalo de nuevo en un momento.`,
    codigo: "otro",
  };
}

export function esError<T>(r: Resultado<T> | null | undefined): r is RespuestaError {
  return Boolean(r && typeof r === "object" && "ok" in r && (r as { ok: boolean }).ok === false);
}

export const esperar = (ms: number) => new Promise<void>((resolver) => setTimeout(resolver, ms));
