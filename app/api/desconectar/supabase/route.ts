import { manejar, respuestaOk } from "@/lib/servidor/respuestas";
import { borrarCookie, COOKIE, leerCookie, requireSesion, type CookieSupabase } from "@/lib/servidor/sesion";
import { revocarSupabase } from "@/lib/servidor/supabase";

/** Olvida la conexión con Supabase (revoca el token y borra la cookie `n4_sb`). El proyecto no se toca. */
export async function POST() {
  return manejar(async () => {
    await requireSesion();
    const sb = await leerCookie<CookieSupabase>(COOKIE.supabase);
    if (sb?.refreshToken) await revocarSupabase(sb.refreshToken);
    await borrarCookie(COOKIE.supabase);
    return respuestaOk({});
  });
}
