import { manejar, respuestaOk } from "@/lib/servidor/respuestas";
import { borrarCookie, COOKIE, requireSesion } from "@/lib/servidor/sesion";

/** Olvida la conexión con Hugging Face (borra la cookie `n4_hf`). El Space del usuario no se toca. */
export async function POST() {
  return manejar(async () => {
    await requireSesion();
    await borrarCookie(COOKIE.hf);
    return respuestaOk({});
  });
}
