import { NextResponse } from "next/server";

import { auth } from "@/auth";

/**
 * Proxy de Next 16 (antes "middleware"). Chequeo optimista de sesión de Google;
 * cada Route Handler vuelve a validar con requireSesion().
 *  - Páginas privadas (/panel, /instalar, /n8n) sin sesión → redirige a "/".
 *  - /api/conectar/supabase* (navegaciones del navegador, incluido el callback OAuth) sin sesión → redirige a "/".
 *  - Resto de /api/* (excepto /api/auth/*; incluye POST /api/conectar/render) sin sesión → 401 JSON.
 */
export default auth((req) => {
  if (req.auth?.user) return NextResponse.next();

  const { pathname } = req.nextUrl;
  if (pathname.startsWith("/api/") && !pathname.startsWith("/api/conectar/supabase")) {
    return NextResponse.json(
      { ok: false, error: "Tu sesión expiró. Vuelve a iniciar sesión con Google.", codigo: "no_sesion" },
      { status: 401 },
    );
  }
  return NextResponse.redirect(new URL("/", req.nextUrl.origin));
});

export const config = {
  matcher: ["/panel/:path*", "/instalar/:path*", "/n8n/:path*", "/api/((?!auth/).*)"],
};
