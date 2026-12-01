import { agregarVariable, sesionHf } from "@/lib/servidor/hf";
import { resolverRef, resolverSpaceId } from "@/lib/servidor/instancia";
import { reiniciarBootstrap } from "@/lib/servidor/precarga";
import { leerCuerpo, manejar, respuestaOk, textoOpcional } from "@/lib/servidor/respuestas";
import { requireSesion } from "@/lib/servidor/sesion";
import { sesionSupabase } from "@/lib/servidor/supabase";

/**
 * POST {spaceId?, ref?} → N4_PRECARGA=1 (el Space reimporta los ejemplos que falten al reiniciar)
 * y reinicia la marca "bootstrap".precargaCompleta para que se apague sola cuando terminen de importarse.
 */
export async function POST(req: Request) {
  return manejar(async () => {
    await requireSesion();
    const cuerpo = await leerCuerpo(req);
    const [hf, sb] = await Promise.all([sesionHf(), sesionSupabase()]);
    const spaceId = resolverSpaceId(hf, textoOpcional(cuerpo.spaceId));
    const ref = await resolverRef(sb, textoOpcional(cuerpo.ref));
    await reiniciarBootstrap(sb.accessToken, ref);
    await agregarVariable(hf.accessToken, spaceId, "N4_PRECARGA", "1");
    return respuestaOk({});
  });
}
