import { cookieDesdeTokenHf, intercambiarCodigoHf, whoami } from "@/lib/servidor/hf";
import { completarOauth } from "@/lib/servidor/oauth";
import { COOKIE, guardarCookie } from "@/lib/servidor/sesion";

/** Callback OAuth de Hugging Face → cookie `n4_hf` → /panel?conectado=hf */
export async function GET(req: Request) {
  return completarOauth(req, "hf", async (code, verificador, redirectUri) => {
    const token = await intercambiarCodigoHf(code, verificador, redirectUri);
    const yo = await whoami(token.access_token);
    await guardarCookie(COOKIE.hf, cookieDesdeTokenHf(token, { username: yo.name, avatar: yo.avatarUrl }));
  });
}
