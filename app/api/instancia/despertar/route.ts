import { reiniciarSpace, runtimeSpace, sesionHf } from "@/lib/servidor/hf";
import { resolverRef, resolverSpaceId } from "@/lib/servidor/instancia";
import { leerCuerpo, manejar, respuestaOk, textoOpcional } from "@/lib/servidor/respuestas";
import { requireSesion } from "@/lib/servidor/sesion";
import { obtenerProyecto, restaurarProyecto, sesionSupabase } from "@/lib/servidor/supabase";

/** POST {spaceId?, ref?} → reactiva Supabase si está INACTIVE y reinicia el Space si duerme/está pausado/detenido. */
export async function POST(req: Request) {
  return manejar(async () => {
    await requireSesion();
    const cuerpo = await leerCuerpo(req);
    const [hf, sb] = await Promise.all([sesionHf(), sesionSupabase()]);
    const spaceId = resolverSpaceId(hf, textoOpcional(cuerpo.spaceId));
    const ref = await resolverRef(sb, textoOpcional(cuerpo.ref));

    const [proyecto, runtime] = await Promise.all([obtenerProyecto(sb.accessToken, ref), runtimeSpace(hf.accessToken, spaceId)]);

    let supabase: "restaurando" | "sin_cambios" = "sin_cambios";
    if (proyecto.status === "INACTIVE") {
      await restaurarProyecto(sb.accessToken, ref);
      supabase = "restaurando";
    }
    let space: "reiniciando" | "sin_cambios" = "sin_cambios";
    if (runtime.existe && (runtime.etapa === "SLEEPING" || runtime.etapa === "PAUSED" || runtime.etapa === "STOPPED")) {
      await reiniciarSpace(hf.accessToken, spaceId);
      space = "reiniciando";
    }
    return respuestaOk({ acciones: { supabase, space } });
  });
}
