import type { EstadoInstanciaResp } from "@/lib/tipos";
import { runtimeSpace, saludN8n, sesionHf } from "@/lib/servidor/hf";
import { resolverRef, resolverSpaceId } from "@/lib/servidor/instancia";
import { metricasN8n } from "@/lib/servidor/n8n-metricas";
import { verificarPrecarga } from "@/lib/servidor/precarga";
import { manejar } from "@/lib/servidor/respuestas";
import { requireSesion } from "@/lib/servidor/sesion";
import { obtenerProyecto, sesionSupabase } from "@/lib/servidor/supabase";

/** GET ?spaceId?&ref? → EstadoInstanciaResp (Space, Supabase y métricas de n8n por SQL). */
export async function GET(req: Request) {
  return manejar(async () => {
    await requireSesion();
    const params = new URL(req.url).searchParams;
    const [hf, sb] = await Promise.all([sesionHf(), sesionSupabase()]);
    const spaceId = resolverSpaceId(hf, params.get("spaceId"));
    const ref = await resolverRef(sb, params.get("ref"));

    const [runtime, proyecto] = await Promise.all([
      runtimeSpace(hf.accessToken, spaceId).catch(() => null),
      obtenerProyecto(sb.accessToken, ref).catch(() => null),
    ]);
    const etapa = runtime?.etapa ?? "DESCONOCIDO";
    const url = runtime?.url ?? "";
    const estadoSb = proyecto?.status ?? "UNKNOWN";

    const enLinea = runtime?.existe && (etapa === "RUNNING" || etapa === "RUNNING_BUILDING") ? await saludN8n(url) : false;
    let n8n: EstadoInstanciaResp["n8n"] = null;
    if (estadoSb === "ACTIVE_HEALTHY") {
      const [metricas] = await Promise.all([
        metricasN8n(sb.accessToken, ref, enLinea),
        runtime?.existe ? verificarPrecarga({ hfToken: hf.accessToken, spaceId, sbToken: sb.accessToken, ref, enLinea }) : false,
      ]);
      n8n = metricas;
    }

    const cuerpo: EstadoInstanciaResp = {
      ok: true,
      space: { id: spaceId, url, etapa },
      supabase: { ref, estado: estadoSb },
      n8n,
    };
    return Response.json(cuerpo, { headers: { "Cache-Control": "no-store" } });
  });
}
