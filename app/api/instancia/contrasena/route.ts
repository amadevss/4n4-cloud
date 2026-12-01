import bcrypt from "bcryptjs";

import { errorContrasena, resolverServicio } from "@/lib/servidor/instancia";
import { desplegar, establecerVariable, sesionRender } from "@/lib/servidor/render";
import { ErrorApi, leerCuerpo, manejar, respuestaOk, textoOpcional } from "@/lib/servidor/respuestas";
import { requireSesion } from "@/lib/servidor/sesion";

/** POST {contrasena, serviceId?} → nuevo hash en N8N_INSTANCE_OWNER_PASSWORD_HASH y despliega para aplicarlo. */
export async function POST(req: Request) {
  return manejar(async () => {
    await requireSesion();
    const cuerpo = await leerCuerpo(req);
    const error = errorContrasena(cuerpo.contrasena);
    if (error) throw new ErrorApi(400, error);
    const render = await sesionRender();
    const servicio = await resolverServicio(render, textoOpcional(cuerpo.serviceId));
    const hash = await bcrypt.hash(cuerpo.contrasena as string, 10);
    await establecerVariable(render.apiKey, servicio.id, "N8N_INSTANCE_OWNER_PASSWORD_HASH", hash);
    await desplegar(render.apiKey, servicio.id, "deploy_only");
    return respuestaOk({});
  });
}
