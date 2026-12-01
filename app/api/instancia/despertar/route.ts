import { resolverRef, resolverServicio } from "@/lib/servidor/instancia";
import { reanudarServicio, saludN8n, sesionRender } from "@/lib/servidor/render";
import { leerCuerpo, manejar, respuestaOk, textoOpcional } from "@/lib/servidor/respuestas";
import { requireSesion } from "@/lib/servidor/sesion";
import { obtenerProyecto, restaurarProyecto, sesionSupabase } from "@/lib/servidor/supabase";

/**
 * POST {serviceId?, ref?} → reactiva Supabase si está INACTIVE; si el servicio está suspendido lo reanuda;
 * si está dormido (plan Free), un `GET {url}/healthz` lo despierta (tarda ~1 min; no esperamos la respuesta completa).
 * Responde {ok, acciones:{supabase, servicio}}.
 */
export async function POST(req: Request) {
  return manejar(async () => {
    await requireSesion();
    const cuerpo = await leerCuerpo(req);
    const [render, sb] = await Promise.all([sesionRender(), sesionSupabase()]);
    const [servicio, ref] = await Promise.all([
      resolverServicio(render, textoOpcional(cuerpo.serviceId)),
      resolverRef(sb, textoOpcional(cuerpo.ref)),
    ]);

    const proyecto = await obtenerProyecto(sb.accessToken, ref);
    let supabase: "restaurando" | "sin_cambios" = "sin_cambios";
    if (proyecto.status === "INACTIVE") {
      await restaurarProyecto(sb.accessToken, ref);
      supabase = "restaurando";
    }

    let accion: "reanudando" | "despertando" | "sin_cambios" = "sin_cambios";
    if (servicio.suspendido) {
      await reanudarServicio(render.apiKey, servicio.id);
      accion = "reanudando";
    } else if (servicio.url && !(await saludN8n(servicio.url, 3000))) {
      // La petición ya llegó a Render y basta para que empiece a despertar.
      accion = "despertando";
    }
    return respuestaOk({ acciones: { supabase, servicio: accion } });
  });
}
