import { manejar, respuestaOk } from "@/lib/servidor/respuestas";
import { borrarCookie, COOKIE, requireSesion } from "@/lib/servidor/sesion";

/** Olvida la clave de Render (borra la cookie `n4_render`). El servicio del usuario no se toca. */
export async function POST() {
  return manejar(async () => {
    await requireSesion();
    await borrarCookie(COOKIE.render);
    return respuestaOk({});
  });
}
