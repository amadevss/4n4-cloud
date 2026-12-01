import "server-only";

import { envObligatoria, NOMBRE_INSTANCIA } from "./config";
import { pedir, mensajeExterno, type RespuestaHttp } from "./http";
import { ErrorApi } from "./respuestas";
import { COOKIE, guardarCookie, leerCookie, type CookieSupabase } from "./sesion";

/**
 * Cliente mínimo de la Management API de Supabase.
 * Formas verificadas contra docs/referencias/supabase-management-api.d.ts
 * (OrganizationResponseV1, V1ProjectWithDatabaseResponse, V1CreateProjectBody, SupavisorConfigResponse,
 *  V1RunQueryBody, OAuthTokenResponse, V1OrganizationSlugResponse).
 */

export const SB = "https://api.supabase.com";

/* ───────────── Tipos (subconjunto del .d.ts de referencia) ───────────── */

export interface OrganizacionSb {
  id: string;
  slug: string;
  name: string;
}

export interface ProyectoSb {
  ref: string;
  name: string;
  region: string;
  organization_slug: string;
  status: string;
  created_at: string;
}

interface PoolerSb {
  identifier: string;
  database_type: "PRIMARY" | "READ_REPLICA";
  db_user: string;
  db_host: string;
  db_port: number;
  db_name: string;
  pool_mode: "transaction" | "session";
}

interface TokenSbResp {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  token_type: "Bearer";
}

/** Estados que cuentan contra el límite de 2 proyectos activos del plan gratuito. */
const ESTADOS_ACTIVOS = new Set([
  "ACTIVE_HEALTHY", "ACTIVE_UNHEALTHY", "COMING_UP", "RESTORING", "UPGRADING", "RESTARTING", "RESIZING", "UNKNOWN",
]);

export function proyectoActivo(p: Pick<ProyectoSb, "status">): boolean {
  return ESTADOS_ACTIVOS.has(p.status);
}

export function validarRef(ref: unknown): ref is string {
  return typeof ref === "string" && /^[a-z]{20}$/.test(ref);
}

/* ───────────── OAuth ───────────── */

export function urlAutorizacionSupabase(redirectUri: string, estado: string, desafio: string): string {
  const u = new URL(`${SB}/v1/oauth/authorize`);
  u.searchParams.set("client_id", envObligatoria("SUPABASE_OAUTH_CLIENT_ID"));
  u.searchParams.set("redirect_uri", redirectUri);
  u.searchParams.set("response_type", "code");
  u.searchParams.set("state", estado);
  u.searchParams.set("code_challenge", desafio);
  u.searchParams.set("code_challenge_method", "S256");
  return u.toString();
}

async function pedirTokenSb(params: Record<string, string>): Promise<TokenSbResp> {
  const id = envObligatoria("SUPABASE_OAUTH_CLIENT_ID");
  const secreto = envObligatoria("SUPABASE_OAUTH_CLIENT_SECRET");
  const r = await pedir<TokenSbResp>(`${SB}/v1/oauth/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${id}:${secreto}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
    },
    body: new URLSearchParams(params).toString(),
  });
  if (!r.ok || !r.datos?.access_token) {
    console.error("[4n4] Supabase token:", r.status, mensajeExterno(r));
    throw new ErrorApi(401, "Tu conexión con Supabase expiró. Vuelve a conectarla.", "token_expirado");
  }
  return r.datos;
}

function aCookieSb(t: TokenSbResp, previa?: CookieSupabase): CookieSupabase {
  return {
    accessToken: t.access_token,
    refreshToken: t.refresh_token || previa?.refreshToken || "",
    expiresAt: Date.now() + (t.expires_in || 3600) * 1000,
    projectRef: previa?.projectRef,
  };
}

export async function intercambiarCodigoSupabase(code: string, verificador: string, redirectUri: string): Promise<CookieSupabase> {
  const t = await pedirTokenSb({ grant_type: "authorization_code", code, redirect_uri: redirectUri, code_verifier: verificador });
  return aCookieSb(t);
}

/**
 * Sesión de Supabase desde la cookie `n4_sb`; refresca si faltan < 2 min y reescribe la cookie.
 * Sin cookie → 409 `supabase_no_conectado`; refresh fallido → 401 `token_expirado`.
 */
export async function sesionSupabase(): Promise<CookieSupabase> {
  const c = await leerCookie<CookieSupabase>(COOKIE.supabase);
  if (!c?.accessToken) {
    throw new ErrorApi(409, "Primero conecta tu cuenta de Supabase.", "supabase_no_conectado");
  }
  if (c.expiresAt - Date.now() < 2 * 60_000) {
    if (!c.refreshToken) {
      throw new ErrorApi(401, "Tu conexión con Supabase expiró. Vuelve a conectarla.", "token_expirado");
    }
    const t = await pedirTokenSb({ grant_type: "refresh_token", refresh_token: c.refreshToken });
    const nueva = aCookieSb(t, c);
    await guardarCookie(COOKIE.supabase, nueva);
    return nueva;
  }
  return c;
}

/** Recuerda el ref del proyecto 4n4-n8n en la cookie (no es secreto, solo evita búsquedas). */
export async function recordarRef(sesion: CookieSupabase, ref: string): Promise<void> {
  if (sesion.projectRef === ref) return;
  sesion.projectRef = ref;
  await guardarCookie(COOKIE.supabase, sesion);
}

/** Revoca el refresh token (mejor esfuerzo, no lanza). */
export async function revocarSupabase(refreshToken: string): Promise<void> {
  try {
    await pedir(`${SB}/v1/oauth/revoke`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        client_id: envObligatoria("SUPABASE_OAUTH_CLIENT_ID"),
        client_secret: envObligatoria("SUPABASE_OAUTH_CLIENT_SECRET"),
        refresh_token: refreshToken,
      }),
      timeoutMs: 3000,
    });
  } catch {
    /* sin efecto: la cookie se borra de todos modos */
  }
}

/* ───────────── Llamadas a la API ───────────── */

async function sb<T>(token: string, ruta: string, init: RequestInit & { timeoutMs?: number } = {}): Promise<RespuestaHttp<T>> {
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${token}`);
  headers.set("Accept", "application/json");
  if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  const r = await pedir<T>(`${SB}${ruta}`, { ...init, headers });
  if (r.status === 401) {
    throw new ErrorApi(401, "Tu conexión con Supabase expiró. Vuelve a conectarla.", "token_expirado");
  }
  return r;
}

function fallaSb(r: RespuestaHttp<unknown>, accion: string): never {
  console.error(`[4n4] Supabase ${accion}:`, r.status, mensajeExterno(r));
  if (r.status === 403) {
    throw new ErrorApi(403, `Supabase no dio permiso para ${accion}. Reconecta tu cuenta y acepta todos los permisos.`, "token_expirado");
  }
  if (r.status === 404) {
    throw new ErrorApi(404, "No encontramos el proyecto de Supabase. ¿Lo borraste desde su panel?");
  }
  if (r.status === 429) {
    throw new ErrorApi(429, "Supabase está limitando las peticiones. Espera un minuto e intenta de nuevo.");
  }
  throw new ErrorApi(502, `Supabase respondió con un error al ${accion}. Intenta de nuevo en unos minutos.`);
}

export async function listarOrganizaciones(token: string): Promise<OrganizacionSb[]> {
  const r = await sb<OrganizacionSb[]>(token, "/v1/organizations");
  if (!r.ok || !Array.isArray(r.datos)) fallaSb(r, "listar tus organizaciones");
  return r.datos;
}

export async function planOrganizacion(token: string, slug: string): Promise<string | undefined> {
  const r = await sb<{ plan?: string }>(token, `/v1/organizations/${encodeURIComponent(slug)}`);
  if (!r.ok) return undefined;
  return r.datos?.plan;
}

export async function listarProyectos(token: string): Promise<ProyectoSb[]> {
  const r = await sb<ProyectoSb[]>(token, "/v1/projects");
  if (!r.ok || !Array.isArray(r.datos)) fallaSb(r, "listar tus proyectos");
  return r.datos;
}

export async function obtenerProyecto(token: string, ref: string): Promise<ProyectoSb> {
  const r = await sb<ProyectoSb>(token, `/v1/projects/${ref}`);
  if (!r.ok || !r.datos) fallaSb(r, "consultar el proyecto");
  return r.datos;
}

/** Busca el proyecto "4n4-n8n" (no eliminado). Si hay varios, prefiere la organización indicada y el más reciente. */
export function buscarProyectoInstancia(proyectos: ProyectoSb[], orgSlug?: string): ProyectoSb | undefined {
  const candidatos = proyectos
    .filter((p) => p.name === NOMBRE_INSTANCIA && p.status !== "REMOVED" && p.status !== "GOING_DOWN")
    .sort((a, b) => (b.created_at || "").localeCompare(a.created_at || ""));
  return candidatos.find((p) => !orgSlug || p.organization_slug === orgSlug) ?? candidatos[0];
}

type CodigoRegion =
  | "us-east-1" | "us-east-2" | "us-west-1" | "us-west-2" | "ap-east-1" | "ap-southeast-1" | "ap-northeast-1"
  | "ap-northeast-2" | "ap-southeast-2" | "eu-west-1" | "eu-west-2" | "eu-west-3" | "eu-north-1" | "eu-central-1"
  | "eu-central-2" | "ca-central-1" | "ap-south-1" | "sa-east-1";

export async function crearProyecto(token: string, orgSlug: string, dbPass: string, region: string): Promise<ProyectoSb> {
  const cuerpo = {
    organization_slug: orgSlug,
    name: NOMBRE_INSTANCIA,
    db_pass: dbPass,
    region_selection: { type: "specific" as const, code: region as CodigoRegion },
  };
  const r = await sb<ProyectoSb>(token, "/v1/projects", { method: "POST", body: JSON.stringify(cuerpo), timeoutMs: 9000 });
  if (!r.ok || !r.datos?.ref) {
    const detalle = mensajeExterno(r).toLowerCase();
    if (r.status === 402 || /limit|maximum|free project|quota/.test(detalle)) {
      throw new ErrorApi(
        409,
        "Ya tienes 2 proyectos activos en el plan gratuito de Supabase. Pausa o borra uno desde supabase.com y vuelve a intentarlo.",
        "limite_proyectos",
      );
    }
    fallaSb(r, "crear el proyecto");
  }
  return r.datos;
}

export async function restaurarProyecto(token: string, ref: string): Promise<void> {
  const r = await sb<unknown>(token, `/v1/projects/${ref}/restore`, { method: "POST" });
  if (!r.ok) fallaSb(r, "reactivar el proyecto");
}

export async function cambiarPasswordBd(token: string, ref: string, password: string): Promise<void> {
  const r = await sb<unknown>(token, `/v1/projects/${ref}/database/password`, {
    method: "PATCH",
    body: JSON.stringify({ password }),
  });
  if (!r.ok) fallaSb(r, "asignar la contraseña de la base de datos");
}

export interface ConexionBd {
  host: string;
  port: number;
  user: string;
  database: string;
}

/**
 * Datos de conexión para n8n vía el pooler compartido (Supavisor).
 *
 * Por qué el pooler y no `db.<ref>.supabase.co`: la conexión directa del plan gratuito es solo IPv6
 * y la salida IPv6 de los servicios de Render no está garantizada. El pooler compartido sí es IPv4.
 *
 * Por qué el puerto 5432 aunque la respuesta diga otro: en el pooler compartido el puerto 5432 es
 * SIEMPRE modo sesión y el 6543 modo transacción (pool_mode/db_port describen la config del proyecto,
 * que suele ser "transaction"/6543). n8n (TypeORM) usa sentencias preparadas, `SET search_path` y
 * transacciones largas en migraciones, que se rompen en modo transacción, así que forzamos 5432.
 * El usuario es `postgres.<ref>` (db_user) y la BD `postgres` (db_name), iguales en ambos modos.
 *
 * La API devuelve un arreglo (una entrada por base: PRIMARY y réplicas); elegimos la PRIMARY,
 * preferentemente la que ya está en modo sesión.
 */
export async function obtenerPooler(token: string, ref: string): Promise<ConexionBd> {
  const r = await sb<PoolerSb[] | PoolerSb>(token, `/v1/projects/${ref}/config/database/pooler`);
  if (!r.ok || !r.datos) fallaSb(r, "consultar la conexión de la base de datos");
  const lista = Array.isArray(r.datos) ? r.datos : [r.datos];
  const primarias = lista.filter((p) => p.database_type === "PRIMARY" || !p.database_type);
  const elegido = primarias.find((p) => p.pool_mode === "session") ?? primarias[0] ?? lista[0];
  if (!elegido?.db_host || !elegido.db_user) {
    throw new ErrorApi(502, "Supabase todavía no tiene lista la conexión de la base de datos. Espera un minuto e intenta de nuevo.");
  }
  return { host: elegido.db_host, port: 5432, user: elegido.db_user, database: elegido.db_name || "postgres" };
}

/**
 * Ejecuta SQL con `POST /v1/projects/{ref}/database/query`. Usa SIEMPRE `parameters` ($1, $2…)
 * para cualquier valor que venga del usuario. Devuelve las filas del último statement.
 */
export async function ejecutarSql<Fila = Record<string, unknown>>(
  token: string,
  ref: string,
  query: string,
  parameters?: unknown[],
  opciones: { timeoutMs?: number } = {},
): Promise<Fila[]> {
  if (!validarRef(ref)) throw new ErrorApi(400, "El identificador del proyecto de Supabase no es válido.");
  const cuerpo: { query: string; parameters?: unknown[] } = { query };
  if (parameters && parameters.length) cuerpo.parameters = parameters;
  const r = await sb<Fila[]>(token, `/v1/projects/${ref}/database/query`, {
    method: "POST",
    body: JSON.stringify(cuerpo),
    timeoutMs: opciones.timeoutMs,
  });
  if (!r.ok) {
    console.error("[4n4] Supabase SQL:", r.status, mensajeExterno(r));
    if (r.status === 401 || r.status === 403 || r.status === 404 || r.status === 429) fallaSb(r, "consultar la base de datos");
    throw new ErrorApi(502, "No se pudo consultar tu base de datos de Supabase. Si está pausada, reactívala e intenta de nuevo.");
  }
  return Array.isArray(r.datos) ? r.datos : [];
}
