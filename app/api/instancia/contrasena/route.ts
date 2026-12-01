import bcrypt from "bcryptjs";

import { agregarSecreto, sesionHf } from "@/lib/servidor/hf";
import { errorContrasena, resolverSpaceId } from "@/lib/servidor/instancia";
import { ErrorApi, leerCuerpo, manejar, respuestaOk, textoOpcional } from "@/lib/servidor/respuestas";
import { requireSesion } from "@/lib/servidor/sesion";

/** POST {contrasena, spaceId?} → nuevo hash en N8N_INSTANCE_OWNER_PASSWORD_HASH (HF reinicia el Space). */
export async function POST(req: Request) {
  return manejar(async () => {
    await requireSesion();
    const cuerpo = await leerCuerpo(req);
    const error = errorContrasena(cuerpo.contrasena);
    if (error) throw new ErrorApi(400, error);
    const hf = await sesionHf();
    const spaceId = resolverSpaceId(hf, textoOpcional(cuerpo.spaceId));
    const hash = await bcrypt.hash(cuerpo.contrasena as string, 10);
    await agregarSecreto(hf.accessToken, spaceId, "N8N_INSTANCE_OWNER_PASSWORD_HASH", hash);
    return respuestaOk({});
  });
}
