import "server-only";

import type { EtapaSpace } from "@/lib/tipos";
import { envObligatoria } from "./config";
import { pedir, mensajeExterno, type RespuestaHttp } from "./http";
import { ErrorApi } from "./respuestas";
import { COOKIE, guardarCookie, leerCookie, type CookieHf } from "./sesion";

/**
 * Cliente mínimo de Hugging Face Hub (OAuth + API de Spaces).
 * Rutas y cuerpos verificados contra huggingface_hub/src/huggingface_hub/hf_api.py:
 *  - duplicate_repo:      POST /api/spaces/{from}/duplicate  {repository, visibility?, hardware?, secrets?:[{key,value}], variables?:[{key,value}]}
 *  - add_space_secret:    POST   /api/spaces/{id}/secrets    {key, value, description?}
 *  - delete_space_secret: DELETE /api/spaces/{id}/secrets    {key}
 *  - add_space_variable:  POST   /api/spaces/{id}/variables  {key, value, description?}
 *  - restart_space:       POST   /api/spaces/{id}/restart    (?factory=true opcional)
 *  - get_space_runtime:   GET    /api/spaces/{id}/runtime    → {stage, hardware:{current,requested}, domains?, ...}
 *  - whoami:              GET    /api/whoami-v2
 */

export const HF = "https://huggingface.co";
export const SCOPES_HF = "openid profile email manage-repos";

/* ───────────── OAuth ───────────── */

export function urlAutorizacionHf(redirectUri: string, estado: string, desafio: string): string {
  const u = new URL(`${HF}/oauth/authorize`);
  u.searchParams.set("client_id", envObligatoria("HF_CLIENT_ID"));
  u.searchParams.set("redirect_uri", redirectUri);
  u.searchParams.set("response_type", "code");
  u.searchParams.set("scope", SCOPES_HF);
  u.searchParams.set("state", estado);
  u.searchParams.set("code_challenge", desafio);
  u.searchParams.set("code_challenge_method", "S256");
  return u.toString();
}

interface TokenHfResp {
  access_token: string;
  expires_in?: number;
  refresh_token?: string;
  token_type?: string;
}

function basicAuthHf(): string {
  const id = envObligatoria("HF_CLIENT_ID");
  const secreto = envObligatoria("HF_CLIENT_SECRET");
  return `Basic ${Buffer.from(`${id}:${secreto}`).toString("base64")}`;
}

async function pedirTokenHf(params: Record<string, string>): Promise<TokenHfResp> {
  const r = await pedir<TokenHfResp>(`${HF}/oauth/token`, {
    method: "POST",
    headers: {
      Authorization: basicAuthHf(),
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
    },
    body: new URLSearchParams({ client_id: envObligatoria("HF_CLIENT_ID"), ...params }).toString(),
  });
  if (!r.ok || !r.datos?.access_token) {
    console.error("[4n4] HF token:", r.status, mensajeExterno(r));
    throw new ErrorApi(502, "Hugging Face no aceptó la autorización. Intenta conectar de nuevo.");
  }
  return r.datos;
}

export async function intercambiarCodigoHf(code: string, verificador: string, redirectUri: string): Promise<TokenHfResp> {
  return pedirTokenHf({ grant_type: "authorization_code", code, redirect_uri: redirectUri, code_verifier: verificador });
}

function aCookieHf(t: TokenHfResp, base: Pick<CookieHf, "username" | "avatar">, refreshPrevio?: string): CookieHf {
  return {
    accessToken: t.access_token,
    expiresAt: typeof t.expires_in === "number" ? Date.now() + t.expires_in * 1000 : undefined,
    refreshToken: t.refresh_token ?? refreshPrevio,
    username: base.username,
    avatar: base.avatar,
  };
}

export function cookieDesdeTokenHf(t: TokenHfResp, usuario: { username: string; avatar?: string }): CookieHf {
  return aCookieHf(t, usuario);
}

/**
 * Token vigente de HF desde la cookie `n4_hf`.
 * - Sin cookie → 409 `hf_no_conectado`.
 * - Expirado (o a < 1 min) → intenta refresh_token si HF lo dio; si no, 401 `token_expirado` (la UI muestra "Reconectar").
 */
export async function sesionHf(): Promise<CookieHf> {
  const c = await leerCookie<CookieHf>(COOKIE.hf);
  if (!c?.accessToken) {
    throw new ErrorApi(409, "Primero conecta tu cuenta de Hugging Face.", "hf_no_conectado");
  }
  if (c.expiresAt && c.expiresAt - Date.now() < 60_000) {
    if (!c.refreshToken) {
      throw new ErrorApi(401, "Tu conexión con Hugging Face expiró. Vuelve a conectarla.", "token_expirado");
    }
    try {
      const t = await pedirTokenHf({ grant_type: "refresh_token", refresh_token: c.refreshToken });
      const nueva = aCookieHf(t, c, c.refreshToken);
      await guardarCookie(COOKIE.hf, nueva);
      return nueva;
    } catch {
      throw new ErrorApi(401, "Tu conexión con Hugging Face expiró. Vuelve a conectarla.", "token_expirado");
    }
  }
  return c;
}

/* ───────────── Llamadas a la API ───────────── */

async function hf<T>(token: string, ruta: string, init: RequestInit & { timeoutMs?: number } = {}): Promise<RespuestaHttp<T>> {
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${token}`);
  headers.set("Accept", "application/json");
  if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  const r = await pedir<T>(`${HF}${ruta}`, { ...init, headers });
  if (r.status === 401) {
    throw new ErrorApi(401, "Tu conexión con Hugging Face expiró. Vuelve a conectarla.", "token_expirado");
  }
  return r;
}

function fallaHf(r: RespuestaHttp<unknown>, accion: string): never {
  console.error(`[4n4] HF ${accion}:`, r.status, mensajeExterno(r));
  if (r.status === 403) {
    throw new ErrorApi(
      403,
      `Hugging Face no dio permiso para ${accion}. Reconecta tu cuenta y acepta el permiso para administrar repositorios.`,
      "token_expirado",
    );
  }
  if (r.status === 429) {
    throw new ErrorApi(429, "Hugging Face está limitando las peticiones. Espera un minuto e intenta de nuevo.");
  }
  throw new ErrorApi(502, `Hugging Face respondió con un error al ${accion}. Intenta de nuevo en unos minutos.`);
}

export function validarSpaceId(id: string): boolean {
  return /^[A-Za-z0-9][\w.-]{0,95}\/[A-Za-z0-9][\w.-]{0,95}$/.test(id);
}

function rutaSpace(id: string): string {
  if (!validarSpaceId(id)) throw new ErrorApi(400, "El identificador del Space no es válido.");
  const [dueno, nombre] = id.split("/");
  return `/api/spaces/${encodeURIComponent(dueno)}/${encodeURIComponent(nombre)}`;
}

export interface WhoamiHf {
  name: string;
  fullname?: string;
  email?: string;
  avatarUrl?: string;
}

export async function whoami(token: string): Promise<WhoamiHf> {
  const r = await hf<WhoamiHf>(token, "/api/whoami-v2");
  if (!r.ok || !r.datos?.name) fallaHf(r, "consultar tu cuenta");
  const d = r.datos;
  const avatar = d.avatarUrl && d.avatarUrl.startsWith("/") ? `${HF}${d.avatarUrl}` : d.avatarUrl;
  return { name: d.name, fullname: d.fullname, email: d.email, avatarUrl: avatar };
}

export async function listarSpaces(token: string, autor: string): Promise<{ id: string }[]> {
  const r = await hf<{ id: string }[]>(token, `/api/spaces?author=${encodeURIComponent(autor)}&limit=100`);
  if (!r.ok || !Array.isArray(r.datos)) fallaHf(r, "listar tus Spaces");
  return r.datos.filter((s) => typeof s?.id === "string").map((s) => ({ id: s.id }));
}

export async function existeSpace(token: string, id: string): Promise<boolean> {
  const r = await hf<unknown>(token, rutaSpace(id));
  if (r.status === 404) return false;
  if (!r.ok) fallaHf(r, "consultar el Space");
  return true;
}

export interface ParClaveValor {
  key: string;
  value: string;
}

export async function duplicarSpace(
  token: string,
  desde: string,
  hacia: string,
  secretos: ParClaveValor[],
  variables: ParClaveValor[],
): Promise<{ url?: string; yaExistia: boolean }> {
  // `visibility` es lo que envía huggingface_hub actual (antes `private:false`); `hardware` fijo al gratuito.
  const r = await hf<{ url?: string }>(token, `${rutaSpace(desde)}/duplicate`, {
    method: "POST",
    body: JSON.stringify({ repository: hacia, visibility: "public", hardware: "cpu-basic", secrets: secretos, variables }),
  });
  if (r.status === 409) return { yaExistia: true }; // ya existe: el llamador actualiza secretos y reinicia
  if (!r.ok) fallaHf(r, "crear tu Space");
  return { url: r.datos?.url, yaExistia: false };
}

export async function agregarSecreto(token: string, id: string, key: string, value: string): Promise<void> {
  const r = await hf<unknown>(token, `${rutaSpace(id)}/secrets`, { method: "POST", body: JSON.stringify({ key, value }) });
  if (!r.ok) fallaHf(r, `guardar el secreto ${key}`);
}

export async function borrarSecreto(token: string, id: string, key: string): Promise<void> {
  const r = await hf<unknown>(token, `${rutaSpace(id)}/secrets`, { method: "DELETE", body: JSON.stringify({ key }) });
  if (!r.ok && r.status !== 404) fallaHf(r, `borrar el secreto ${key}`);
}

export async function agregarVariable(token: string, id: string, key: string, value: string): Promise<void> {
  const r = await hf<unknown>(token, `${rutaSpace(id)}/variables`, { method: "POST", body: JSON.stringify({ key, value }) });
  if (!r.ok) fallaHf(r, `guardar la variable ${key}`);
}

export async function reiniciarSpace(token: string, id: string): Promise<void> {
  const r = await hf<unknown>(token, `${rutaSpace(id)}/restart`, { method: "POST" });
  if (!r.ok) fallaHf(r, "reiniciar el Space");
}

const ETAPAS: ReadonlySet<string> = new Set<EtapaSpace>([
  "NO_CONFIGURED", "BUILDING", "BUILD_ERROR", "RUNNING", "RUNNING_BUILDING", "SLEEPING",
  "PAUSED", "STOPPED", "RUNTIME_ERROR", "APP_STARTING", "CONFIG_ERROR",
]);

export function mapearEtapa(stage: unknown): EtapaSpace {
  if (typeof stage !== "string") return "DESCONOCIDO";
  if (ETAPAS.has(stage)) return stage as EtapaSpace;
  if (stage === "NO_APP_FILE") return "NO_CONFIGURED";
  if (stage === "RUNNING_APP_STARTING") return "APP_STARTING";
  return "DESCONOCIDO";
}

interface RuntimeHf {
  stage?: string;
  domains?: { domain?: string; stage?: string }[];
}

export async function runtimeSpace(token: string, id: string): Promise<{ etapa: EtapaSpace; url: string; existe: boolean }> {
  const r = await hf<RuntimeHf>(token, `${rutaSpace(id)}/runtime`);
  if (r.status === 404) return { etapa: "DESCONOCIDO", url: urlSpace(id), existe: false };
  if (!r.ok) fallaHf(r, "consultar el estado del Space");
  const dominio = r.datos?.domains?.find((d) => d.domain)?.domain;
  return { etapa: mapearEtapa(r.datos?.stage), url: dominio ? `https://${dominio}` : urlSpace(id), existe: true };
}

/** "Usuario/4n4-n8n" → "https://usuario-4n4-n8n.hf.space" (regla de subdominios de HF). */
export function urlSpace(id: string): string {
  const sub = id.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return `https://${sub}.hf.space`;
}

/** true si `{url}/healthz` responde 200 en menos de 4 s. Nunca lanza. */
export async function saludN8n(url: string): Promise<boolean> {
  try {
    const res = await fetch(`${url}/healthz`, { cache: "no-store", redirect: "manual", signal: AbortSignal.timeout(4000) });
    return res.status === 200;
  } catch {
    return false;
  }
}
