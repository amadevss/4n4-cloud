import { iniciarOauth } from "@/lib/servidor/oauth";
import { urlAutorizacionSupabase } from "@/lib/servidor/supabase";

/** Inicia OAuth con Supabase (PKCE S256 + state). */
export async function GET(req: Request) {
  return iniciarOauth(req, "supabase", urlAutorizacionSupabase);
}
