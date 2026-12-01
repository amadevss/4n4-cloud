import { resolverServicio } from "@/lib/servidor/instancia";
import { reiniciarServicio, sesionRender } from "@/lib/servidor/render";
import { leerCuerpo, manejar, respuestaOk, textoOpcional } from "@/lib/servidor/respuestas";
import { requireSesion } from "@/lib/servidor/sesion";

/** POST {serviceId?} → reinicia el servicio de Render (POST /v1/services/{id}/restart). */
export async function POST(req: Request) {
  return manejar(async () => {
    await requireSesion();
    const cuerpo = await leerCuerpo(req);
    const render = await sesionRender();
    const servicio = await resolverServicio(render, textoOpcional(cuerpo.serviceId));
    await reiniciarServicio(render.apiKey, servicio.id);
    return respuestaOk({ serviceId: servicio.id });
  });
}
