import { resolverRef, resolverServicio } from "@/lib/servidor/instancia";
import { reiniciarBootstrap } from "@/lib/servidor/precarga";
import { desplegar, establecerVariable, sesionRender } from "@/lib/servidor/render";
import { leerCuerpo, manejar, respuestaOk, textoOpcional } from "@/lib/servidor/respuestas";
import { requireSesion } from "@/lib/servidor/sesion";
import { sesionSupabase } from "@/lib/servidor/supabase";

/**
 * POST {serviceId?, ref?} → N4_PRECARGA=1 y despliega (el motor reimporta los ejemplos que falten al arrancar);
 * reinicia la marca "bootstrap".precargaCompleta para que se apague sola cuando terminen de importarse.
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
    await reiniciarBootstrap(sb.accessToken, ref);
    await establecerVariable(render.apiKey, servicio.id, "N4_PRECARGA", "1");
    await desplegar(render.apiKey, servicio.id, "deploy_only");
    return respuestaOk({});
  });
}
