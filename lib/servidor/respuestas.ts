import "server-only";

import { unstable_rethrow } from "next/navigation";

import type { RespuestaError } from "@/lib/tipos";

export type CodigoError = NonNullable<RespuestaError["codigo"]>;

/**
 * Error controlado de la API: se convierte en `RespuestaError` con su status HTTP.
 * El mensaje SIEMPRE es apto para mostrarse al usuario (español de México).
 */
export class ErrorApi extends Error {
  readonly status: number;
  readonly codigo: CodigoError;

  constructor(status: number, mensaje: string, codigo: CodigoError = "otro") {
    super(mensaje);
    this.name = "ErrorApi";
    this.status = status;
    this.codigo = codigo;
  }
}

export function respuestaError(status: number, error: string, codigo: CodigoError = "otro"): Response {
  const cuerpo: RespuestaError = { ok: false, error, codigo };
  return Response.json(cuerpo, { status, headers: { "Cache-Control": "no-store" } });
}

export function respuestaOk<T extends object>(datos: T, status = 200): Response {
  return Response.json({ ok: true, ...datos }, { status, headers: { "Cache-Control": "no-store" } });
}

/** Ejecuta el handler y convierte cualquier error en una `RespuestaError` en español. */
export async function manejar(fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (e) {
    // Errores internos de Next (p. ej. connection() durante el prerender del build) no se convierten en 500.
    unstable_rethrow(e);
    if (e instanceof ErrorApi) {
      return respuestaError(e.status, e.message, e.codigo);
    }
    if (e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError")) {
      return respuestaError(504, "El servicio externo tardó demasiado en responder. Intenta de nuevo en unos segundos.");
    }
    console.error("[4n4] Error no controlado:", e);
    return respuestaError(500, "Ocurrió un error inesperado. Intenta de nuevo.");
  }
}

/** Lee el cuerpo JSON de la petición como objeto; lanza 400 si no es válido. */
export async function leerCuerpo(req: Request): Promise<Record<string, unknown>> {
  let datos: unknown;
  try {
    const texto = await req.text();
    datos = texto ? JSON.parse(texto) : {};
  } catch {
    throw new ErrorApi(400, "La petición no tiene un JSON válido.");
  }
  if (!datos || typeof datos !== "object" || Array.isArray(datos)) {
    throw new ErrorApi(400, "La petición debe ser un objeto JSON.");
  }
  return datos as Record<string, unknown>;
}

export function textoOpcional(valor: unknown, max = 200): string | undefined {
  if (typeof valor !== "string") return undefined;
  const limpio = valor.trim();
  if (!limpio) return undefined;
  return limpio.slice(0, max);
}
