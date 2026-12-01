import { reiniciarSpace, sesionHf } from "@/lib/servidor/hf";
import { resolverSpaceId } from "@/lib/servidor/instancia";
import { leerCuerpo, manejar, respuestaOk, textoOpcional } from "@/lib/servidor/respuestas";
import { requireSesion } from "@/lib/servidor/sesion";

/** POST {spaceId?} → reinicia el Space. */
export async function POST(req: Request) {
  return manejar(async () => {
    await requireSesion();
    const cuerpo = await leerCuerpo(req);
    const hf = await sesionHf();
    const spaceId = resolverSpaceId(hf, textoOpcional(cuerpo.spaceId));
    await reiniciarSpace(hf.accessToken, spaceId);
    return respuestaOk({ spaceId });
  });
}
