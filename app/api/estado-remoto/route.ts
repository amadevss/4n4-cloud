import { CLAVES_PUBLICAS, escribirClave, leerClavesPublicas, type ClavePublica } from "@/lib/servidor/estado-remoto";
import { resolverRef } from "@/lib/servidor/instancia";
import { ErrorApi, leerCuerpo, manejar, respuestaOk } from "@/lib/servidor/respuestas";
import { requireSesion } from "@/lib/servidor/sesion";
import { sesionSupabase } from "@/lib/servidor/supabase";

/** GET ?ref? → {ok, instancia?, avances?, actualizadoEn?, actualizadoPorClave} desde n4.estado (nunca "secretos"). */
export async function GET(req: Request) {
  return manejar(async () => {
    await requireSesion();
    const sb = await sesionSupabase();
    const ref = await resolverRef(sb, new URL(req.url).searchParams.get("ref"));
    const filas = await leerClavesPublicas(sb.accessToken, ref);
    const salida: Record<string, unknown> = {};
    const porClave: Partial<Record<ClavePublica, string>> = {};
    let actualizadoEn: string | undefined;
    for (const f of filas) {
      if (!(CLAVES_PUBLICAS as readonly string[]).includes(f.clave)) continue;
      const clave = f.clave as ClavePublica;
      salida[clave] = typeof f.valor === "string" ? JSON.parse(f.valor) : f.valor;
      porClave[clave] = f.actualizado_en;
      if (!actualizadoEn || f.actualizado_en > actualizadoEn) actualizadoEn = f.actualizado_en;
    }
    return respuestaOk({ ...salida, ...(actualizadoEn ? { actualizadoEn } : {}), actualizadoPorClave: porClave });
  });
}

/** PUT {clave:"avances"|"instancia", valor, actualizadoEn, ref?} → upsert si es más reciente. */
export async function PUT(req: Request) {
  return manejar(async () => {
    await requireSesion();
    const cuerpo = await leerCuerpo(req);
    const clave = cuerpo.clave;
    if (typeof clave !== "string" || !(CLAVES_PUBLICAS as readonly string[]).includes(clave)) {
      throw new ErrorApi(400, "Solo se pueden guardar \"avances\" o \"instancia\".");
    }
    if (cuerpo.valor === undefined || cuerpo.valor === null || typeof cuerpo.valor !== "object") {
      throw new ErrorApi(400, "Falta el valor a guardar.");
    }
    const actualizadoEn = cuerpo.actualizadoEn;
    if (typeof actualizadoEn !== "string" || Number.isNaN(Date.parse(actualizadoEn))) {
      throw new ErrorApi(400, "La fecha de actualización no es válida.");
    }
    if (Date.parse(actualizadoEn) > Date.now() + 5 * 60_000) {
      throw new ErrorApi(400, "La fecha de actualización está en el futuro. Revisa la hora de tu dispositivo.");
    }
    if (JSON.stringify(cuerpo.valor).length > 64_000) throw new ErrorApi(413, "El estado es demasiado grande para guardarse.");

    const sb = await sesionSupabase();
    const ref = await resolverRef(sb, typeof cuerpo.ref === "string" ? cuerpo.ref : null);
    const aplicado = await escribirClave(sb.accessToken, ref, clave as ClavePublica, cuerpo.valor, new Date(actualizadoEn).toISOString());
    return respuestaOk({ aplicado });
  });
}
