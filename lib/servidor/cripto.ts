import "server-only";

import { createHash, hkdfSync, randomBytes, randomInt } from "node:crypto";
import { EncryptJWT, jwtDecrypt } from "jose";

import { envObligatoria } from "./config";

/* ───────────── Cifrado de cookies (JWE dir + A256GCM) ───────────── */

let claveCache: { secreto: string; clave: Uint8Array } | null = null;

/**
 * Clave de 256 bits derivada de AUTH_SECRET con HKDF-SHA256.
 * Usamos un "info" propio para que la clave NO coincida con la que Auth.js deriva para su JWT.
 * Si AUTH_SECRET trae varias claves separadas por coma (rotación), se usa la primera.
 */
function claveCookies(): Uint8Array {
  const secreto = envObligatoria("AUTH_SECRET").split(",")[0].trim();
  if (claveCache?.secreto === secreto) return claveCache.clave;
  const derivada = hkdfSync("sha256", secreto, "4n4-cloud", "4n4 Cloud cookies cifradas v1", 32);
  claveCache = { secreto, clave: new Uint8Array(derivada) };
  return claveCache.clave;
}

export async function cifrar(valor: unknown, segundosValidez: number): Promise<string> {
  return new EncryptJWT({ v: valor })
    .setProtectedHeader({ alg: "dir", enc: "A256GCM" })
    .setIssuedAt()
    .setExpirationTime(`${Math.max(1, Math.floor(segundosValidez))}s`)
    .encrypt(claveCookies());
}

/** Devuelve null si el token no se puede descifrar, expiró o fue manipulado. */
export async function descifrar<T>(token: string): Promise<T | null> {
  try {
    const { payload } = await jwtDecrypt(token, claveCookies(), {
      keyManagementAlgorithms: ["dir"],
      contentEncryptionAlgorithms: ["A256GCM"],
    });
    return (payload.v ?? null) as T | null;
  } catch {
    return null;
  }
}

/* ───────────── Aleatorios y PKCE ───────────── */

const ALFANUM = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

/** Cadena alfanumérica uniforme (sin sesgo de módulo). Segura para contraseñas de Supabase/Postgres y URLs. */
export function alfanumerico(longitud: number): string {
  let salida = "";
  for (let i = 0; i < longitud; i++) salida += ALFANUM[randomInt(ALFANUM.length)];
  return salida;
}

export function hexAleatorio(bytes: number): string {
  return randomBytes(bytes).toString("hex");
}

export function base64url(bytes: Buffer): string {
  return bytes.toString("base64url");
}

export function crearPkce(): { verificador: string; desafio: string; estado: string } {
  const verificador = base64url(randomBytes(48)); // 64 caracteres (RFC 7636: 43–128)
  const desafio = base64url(createHash("sha256").update(verificador).digest());
  const estado = base64url(randomBytes(24));
  return { verificador, desafio, estado };
}

/** Comparación en tiempo constante para el parámetro `state` de OAuth. */
export function igualesSeguro(a: string, b: string): boolean {
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  let dif = a.length ^ b.length;
  for (let i = 0; i < ha.length; i++) dif |= ha[i] ^ hb[i];
  return dif === 0;
}
