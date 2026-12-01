import "server-only";

import { NextResponse } from "next/server";

import { urlApp } from "./config";
import { crearPkce, igualesSeguro } from "./cripto";
import { ErrorApi } from "./respuestas";
import { borrarCookie, guardarCookie, leerCookie, obtenerSesion, type CookieOauth } from "./sesion";

/**
 * Flujo OAuth genérico (authorization code + PKCE S256 + state en cookie cifrada de 10 min)
 * para /api/conectar/{hf|supabase} y sus callbacks. Siempre responde con redirecciones del navegador.
 */

type Proveedor = "hf" | "supabase";

const COOKIE_OAUTH = { hf: "n4_oauth_hf", supabase: "n4_oauth_sb" } as const;

function base(req: Request): string {
  return urlApp(new URL(req.url).origin);
}

export function redirectUri(req: Request, proveedor: Proveedor): string {
  return `${base(req)}/api/conectar/${proveedor}/callback`;
}

function aPanel(req: Request, params: Record<string, string>): NextResponse {
  const u = new URL(`${base(req)}/panel`);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  return NextResponse.redirect(u, 303);
}

export async function iniciarOauth(
  req: Request,
  proveedor: Proveedor,
  construirUrl: (redirectUri: string, estado: string, desafio: string) => string,
): Promise<NextResponse> {
  if (!(await obtenerSesion())) return NextResponse.redirect(new URL(`${base(req)}/`), 303);
  try {
    const { verificador, desafio, estado } = crearPkce();
    const destino = construirUrl(redirectUri(req, proveedor), estado, desafio);
    await guardarCookie(COOKIE_OAUTH[proveedor], { estado, verificador } satisfies CookieOauth);
    return NextResponse.redirect(destino, 303);
  } catch (e) {
    console.error(`[4n4] OAuth ${proveedor} inicio:`, e);
    return aPanel(req, { error: proveedor, motivo: "configuracion" });
  }
}

export async function completarOauth(
  req: Request,
  proveedor: Proveedor,
  alRecibirCodigo: (code: string, verificador: string, redirectUri: string) => Promise<void>,
): Promise<NextResponse> {
  if (!(await obtenerSesion())) return NextResponse.redirect(new URL(`${base(req)}/`), 303);

  const url = new URL(req.url);
  const guardado = await leerCookie<CookieOauth>(COOKIE_OAUTH[proveedor]);
  await borrarCookie(COOKIE_OAUTH[proveedor]);

  const errorProveedor = url.searchParams.get("error");
  if (errorProveedor) {
    return aPanel(req, { error: proveedor, motivo: errorProveedor === "access_denied" ? "cancelado" : "proveedor" });
  }
  const code = url.searchParams.get("code");
  const estado = url.searchParams.get("state");
  if (!code || !estado || !guardado || !igualesSeguro(estado, guardado.estado)) {
    return aPanel(req, { error: proveedor, motivo: "estado_invalido" });
  }
  try {
    await alRecibirCodigo(code, guardado.verificador, redirectUri(req, proveedor));
  } catch (e) {
    if (!(e instanceof ErrorApi)) console.error(`[4n4] OAuth ${proveedor} callback:`, e);
    return aPanel(req, { error: proveedor, motivo: "intercambio" });
  }
  return aPanel(req, { conectado: proveedor });
}
