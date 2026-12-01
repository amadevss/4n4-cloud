import "server-only";

import type { ClaveEstadoRemoto, SecretosInstancia } from "@/lib/tipos";
import { ejecutarSql } from "./supabase";

/**
 * Copia remota del estado en el Supabase DEL USUARIO: tabla n4.estado.
 * Todos los valores variables viajan como `parameters` ($1, $2…), nunca interpolados.
 * La fila "secretos" solo se lee en el servidor y nunca se devuelve al navegador.
 */

export const SQL_PREPARAR = `
create schema if not exists n8n;
create schema if not exists n4;
create table if not exists n4.estado (
  clave text primary key,
  valor jsonb not null,
  actualizado_en timestamptz not null default now()
);
alter table n4.estado enable row level security;
revoke all on schema n4 from anon, authenticated;
revoke all on all tables in schema n4 from anon, authenticated;
`;

export async function prepararEsquema(token: string, ref: string): Promise<void> {
  await ejecutarSql(token, ref, SQL_PREPARAR, undefined, { timeoutMs: 9000 });
}

export interface FilaEstado {
  clave: ClaveEstadoRemoto;
  valor: unknown;
  actualizado_en: string;
}

/** Claves que pueden leerse/escribirse desde el navegador. */
export const CLAVES_PUBLICAS = ["instancia", "avances"] as const;
export type ClavePublica = (typeof CLAVES_PUBLICAS)[number];

export async function leerClavesPublicas(token: string, ref: string): Promise<FilaEstado[]> {
  return ejecutarSql<FilaEstado>(
    token,
    ref,
    `select clave, valor, to_char(actualizado_en at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as actualizado_en
       from n4.estado where clave in ($1, $2)`,
    [CLAVES_PUBLICAS[0], CLAVES_PUBLICAS[1]],
  );
}

/**
 * Upsert con "gana el más reciente": solo escribe si `actualizadoEn` es posterior al guardado.
 * Devuelve true si se aplicó.
 */
export async function escribirClave(
  token: string,
  ref: string,
  clave: ClaveEstadoRemoto,
  valor: unknown,
  actualizadoEn: string,
): Promise<boolean> {
  const filas = await ejecutarSql<{ clave: string }>(
    token,
    ref,
    `insert into n4.estado (clave, valor, actualizado_en)
       values ($1, $2::jsonb, $3::timestamptz)
     on conflict (clave) do update
       set valor = excluded.valor, actualizado_en = excluded.actualizado_en
       where n4.estado.actualizado_en < excluded.actualizado_en
     returning clave`,
    [clave, JSON.stringify(valor), actualizadoEn],
  );
  return filas.length > 0;
}

export async function leerSecretos(token: string, ref: string): Promise<SecretosInstancia | null> {
  const filas = await ejecutarSql<{ valor: unknown }>(token, ref, `select valor from n4.estado where clave = $1`, ["secretos"]);
  const v = filas[0]?.valor;
  // Algunas versiones de la API devuelven jsonb como texto.
  const obj = typeof v === "string" ? (JSON.parse(v) as unknown) : v;
  if (obj && typeof obj === "object") {
    const s = obj as Partial<SecretosInstancia>;
    if (typeof s.dbPass === "string" && typeof s.encryptionKey === "string") {
      return { dbPass: s.dbPass, encryptionKey: s.encryptionKey };
    }
  }
  return null;
}

/** Inserta la fila "secretos" solo si no existe (nunca sobrescribe). Devuelve los secretos vigentes. */
export async function guardarSecretosSiNoExisten(token: string, ref: string, s: SecretosInstancia): Promise<SecretosInstancia> {
  await ejecutarSql(
    token,
    ref,
    `insert into n4.estado (clave, valor) values ($1, $2::jsonb) on conflict (clave) do nothing`,
    ["secretos", JSON.stringify(s)],
  );
  return (await leerSecretos(token, ref)) ?? s;
}

/** Fuerza la fila "secretos" (solo cuando se acaba de cambiar la contraseña de la BD). */
export async function sobrescribirSecretos(token: string, ref: string, s: SecretosInstancia): Promise<void> {
  await ejecutarSql(
    token,
    ref,
    `insert into n4.estado (clave, valor, actualizado_en) values ($1, $2::jsonb, now())
     on conflict (clave) do update set valor = excluded.valor, actualizado_en = now()`,
    ["secretos", JSON.stringify(s)],
  );
}
