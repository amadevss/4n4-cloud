import "server-only";

/** Tiempo máximo por llamada externa (Vercel: cada ruta debe terminar en < 10 s). */
export const TIMEOUT_MS = 8000;

export interface RespuestaHttp<T> {
  status: number;
  ok: boolean;
  datos: T | null;
  texto: string;
}

/** fetch con timeout que nunca lanza por status HTTP; sí lanza TimeoutError o errores de red. */
export async function pedir<T = unknown>(
  url: string,
  init: RequestInit & { timeoutMs?: number } = {},
): Promise<RespuestaHttp<T>> {
  const { timeoutMs = TIMEOUT_MS, ...resto } = init;
  const res = await fetch(url, {
    ...resto,
    cache: "no-store",
    signal: resto.signal ?? AbortSignal.timeout(timeoutMs),
  });
  const texto = await res.text();
  let datos: T | null = null;
  if (texto) {
    try {
      datos = JSON.parse(texto) as T;
    } catch {
      datos = null;
    }
  }
  return { status: res.status, ok: res.ok, datos, texto };
}

/** Extrae un mensaje legible del cuerpo de error de una API externa (para logs / detalles). */
export function mensajeExterno(r: RespuestaHttp<unknown>): string {
  const d = r.datos;
  if (d && typeof d === "object") {
    const o = d as Record<string, unknown>;
    for (const k of ["error_description", "message", "msg", "error"]) {
      const v = o[k];
      if (typeof v === "string" && v) return v;
    }
  }
  return r.texto.slice(0, 300);
}
