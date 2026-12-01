import "server-only";

import { cookies } from "next/headers";
import { connection } from "next/server";

import { auth } from "@/auth";
import { ES_PRODUCCION } from "./config";
import { cifrar, descifrar } from "./cripto";
import { ErrorApi } from "./respuestas";

/* ───────────── Sesión de Google (Auth.js) ───────────── */

export interface UsuarioGoogle {
  email: string;
  nombre?: string;
  imagen?: string;
}

/** Devuelve el usuario de Google o null (no lanza). */
export async function obtenerSesion(): Promise<UsuarioGoogle | null> {
  // Marca la ruta como dinámica antes de que Auth.js use crypto (evita errores de prerender en el build).
  await connection();
  const sesion = await auth();
  const email = sesion?.user?.email;
  if (!email) return null;
  return {
    email,
    nombre: sesion.user?.name ?? undefined,
    imagen: sesion.user?.image ?? undefined,
  };
}

/**
 * Exige sesión de Google. Lanza `ErrorApi` 401 (`no_sesion`) que `manejar()` convierte en `RespuestaError`.
 * Uso: `const usuario = await requireSesion();` dentro de `manejar(async () => {...})`.
 */
export async function requireSesion(): Promise<UsuarioGoogle> {
  const usuario = await obtenerSesion();
  if (!usuario) {
    throw new ErrorApi(401, "Tu sesión expiró. Vuelve a iniciar sesión con Google.", "no_sesion");
  }
  return usuario;
}

/* ───────────── Cookies cifradas (JWE, httpOnly) ───────────── */

export const COOKIE = {
  hf: "n4_hf",
  supabase: "n4_sb",
  claves: "n4_claves",
  tmp: "n4_tmp",
  oauthHf: "n4_oauth_hf",
  oauthSupabase: "n4_oauth_sb",
} as const;

export type NombreCookie = (typeof COOKIE)[keyof typeof COOKIE];

const TREINTA_DIAS = 60 * 60 * 24 * 30;
const DURACION: Record<NombreCookie, number> = {
  n4_hf: TREINTA_DIAS,
  n4_sb: TREINTA_DIAS,
  n4_claves: TREINTA_DIAS,
  n4_tmp: 60 * 60, // 1 h
  n4_oauth_hf: 60 * 10, // PKCE/state: 10 min
  n4_oauth_sb: 60 * 10,
};

function opcionesCookie(nombre: NombreCookie) {
  return {
    httpOnly: true,
    secure: ES_PRODUCCION,
    sameSite: "lax" as const,
    path: "/",
    maxAge: DURACION[nombre],
  };
}

export async function leerCookie<T>(nombre: NombreCookie): Promise<T | null> {
  const almacen = await cookies();
  const valor = almacen.get(nombre)?.value;
  if (!valor) return null;
  return descifrar<T>(valor);
}

/** Solo en Route Handlers / Server Functions. */
export async function guardarCookie(nombre: NombreCookie, valor: unknown): Promise<void> {
  const almacen = await cookies();
  const token = await cifrar(valor, DURACION[nombre]);
  almacen.set(nombre, token, opcionesCookie(nombre));
}

/** Solo en Route Handlers / Server Functions. */
export async function borrarCookie(nombre: NombreCookie): Promise<void> {
  const almacen = await cookies();
  almacen.set(nombre, "", { ...opcionesCookie(nombre), maxAge: 0 });
}

/* ───────────── Formas de las cookies ───────────── */

export interface CookieHf {
  accessToken: string;
  /** epoch ms */
  expiresAt?: number;
  refreshToken?: string;
  username: string;
  avatar?: string;
}

export interface CookieSupabase {
  accessToken: string;
  refreshToken: string;
  /** epoch ms */
  expiresAt: number;
  /** ref del proyecto "4n4-n8n" cuando ya se conoce (evita buscarlo cada vez) */
  projectRef?: string;
}

export interface CookieTmp {
  ref: string;
  dbPass: string;
}

export interface CookieOauth {
  estado: string;
  verificador: string;
}

export type CookieClaves = Partial<Record<"openai" | "anthropic" | "gemini", string>>;
