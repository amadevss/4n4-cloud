import { urlAutorizacionHf } from "@/lib/servidor/hf";
import { iniciarOauth } from "@/lib/servidor/oauth";

/** Inicia OAuth con Hugging Face (PKCE S256 + state). */
export async function GET(req: Request) {
  return iniciarOauth(req, "hf", urlAutorizacionHf);
}
