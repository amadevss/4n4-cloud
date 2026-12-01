import { completarOauth } from "@/lib/servidor/oauth";
import { COOKIE, guardarCookie } from "@/lib/servidor/sesion";
import { intercambiarCodigoSupabase } from "@/lib/servidor/supabase";

/** Callback OAuth de Supabase → cookie `n4_sb` → /panel?conectado=supabase */
export async function GET(req: Request) {
  return completarOauth(req, "supabase", async (code, verificador, redirectUri) => {
    const sesion = await intercambiarCodigoSupabase(code, verificador, redirectUri);
    await guardarCookie(COOKIE.supabase, sesion);
  });
}
