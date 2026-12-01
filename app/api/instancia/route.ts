import type { EstadoInstanciaResp, ProveedorClave } from "@/lib/tipos";
import { VARIABLE_POR_PROVEEDOR } from "@/lib/tipos";
import { resolverRef, resolverServicio } from "@/lib/servidor/instancia";
import { metricasN8n } from "@/lib/servidor/n8n-metricas";
import { verificarPrecarga } from "@/lib/servidor/precarga";
import { estadoServicio, sesionRender } from "@/lib/servidor/render";
import { manejar } from "@/lib/servidor/respuestas";
import { COOKIE, leerCookie, requireSesion, type CookieClaves } from "@/lib/servidor/sesion";
import { obtenerProyecto, sesionSupabase } from "@/lib/servidor/supabase";

/** GET ?serviceId?&ref? → EstadoInstanciaResp (servicio de Render, Supabase y métricas de n8n por SQL). */
export async function GET(req: Request) {
  return manejar(async () => {
    await requireSesion();
    const params = new URL(req.url).searchParams;
    const [render, sb] = await Promise.all([sesionRender(), sesionSupabase()]);
    const [servicio, ref] = await Promise.all([resolverServicio(render, params.get("serviceId")), resolverRef(sb, params.get("ref"))]);

    const [estado, proyecto] = await Promise.all([
      estadoServicio(render.apiKey, servicio.id).catch(() => null),
      obtenerProyecto(sb.accessToken, ref).catch(() => null),
    ]);
    const estadoSb = proyecto?.status ?? "UNKNOWN";
    const enLinea = estado?.enLinea ?? false;

    let n8n: EstadoInstanciaResp["n8n"] = null;
    if (estadoSb === "ACTIVE_HEALTHY") {
      const claves = await leerCookie<CookieClaves>(COOKIE.claves);
      const proveedores = (Object.keys(VARIABLE_POR_PROVEEDOR) as ProveedorClave[]).filter((p) => Boolean(claves?.[p]));
      const [metricas] = await Promise.all([
        metricasN8n(sb.accessToken, ref, enLinea),
        estado?.existe
          ? verificarPrecarga({ apiKey: render.apiKey, serviceId: servicio.id, sbToken: sb.accessToken, ref, enLinea, proveedores })
          : false,
      ]);
      n8n = metricas;
    }

    const cuerpo: EstadoInstanciaResp = {
      ok: true,
      servicio: { id: servicio.id, url: estado?.url || servicio.url || "", etapa: estado?.etapa ?? "DESCONOCIDO" },
      supabase: { ref, estado: estadoSb },
      n8n,
    };
    return Response.json(cuerpo, { headers: { "Cache-Control": "no-store" } });
  });
}
