import { ZONA_HORARIA } from "@/lib/servidor/config";
import { resolverRef } from "@/lib/servidor/instancia";
import { exportarFlujos } from "@/lib/servidor/n8n-metricas";
import { manejar } from "@/lib/servidor/respuestas";
import { requireSesion } from "@/lib/servidor/sesion";
import { sesionSupabase } from "@/lib/servidor/supabase";

/**
 * GET ?ref? → descarga `4n4-respaldo-AAAA-MM-DD.json`: arreglo de flujos
 * ({id, name, nodes, connections, settings, active}), importable con `n8n import:workflow`.
 */
export async function GET(req: Request) {
  return manejar(async () => {
    await requireSesion();
    const sb = await sesionSupabase();
    const ref = await resolverRef(sb, new URL(req.url).searchParams.get("ref"));
    const flujos = await exportarFlujos(sb.accessToken, ref);
    const fecha = new Intl.DateTimeFormat("en-CA", { timeZone: ZONA_HORARIA, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
    return new Response(JSON.stringify(flujos, null, 2), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="4n4-respaldo-${fecha}.json"`,
        "Cache-Control": "no-store",
      },
    });
  });
}
