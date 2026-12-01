import "server-only";

import type { EstadoInstanciaResp } from "@/lib/tipos";
import { ejecutarSql } from "./supabase";

/**
 * Métricas de n8n por SQL sobre el esquema `n8n` (DB_POSTGRESDB_SCHEMA=n8n).
 * Nombres verificados en @n8n/db@1.49.9 (dependencia de n8n@2.49.9):
 *  - n8n.workflow_entity: id, name, active, "isArchived", nodes, connections, settings
 *  - n8n.execution_entity: id, "workflowId", status ('success'|'error'|'crashed'|'canceled'|'running'|'new'|'waiting'|'unknown'),
 *    "startedAt", "deletedAt"
 * Columnas camelCase entre comillas. Sin DB_TABLE_PREFIX.
 */

type MetricasN8n = NonNullable<EstadoInstanciaResp["n8n"]>;

const SQL_METRICAS = `
with w as (
  select id, name, active from n8n.workflow_entity where not coalesce("isArchived", false)
), e as (
  select "workflowId", status, "startedAt" from n8n.execution_entity
   where "startedAt" >= now() - interval '7 days' and "deletedAt" is null
)
select json_build_object(
  'flujos',  (select count(*) from w),
  'activos', (select count(*) from w where active),
  'exito',   (select count(*) from e where status = 'success'),
  'error',   (select count(*) from e where status in ('error', 'crashed')),
  'total',   (select count(*) from e),
  'porFlujo', coalesce((
    select json_agg(json_build_object(
      'id', w.id, 'nombre', w.name, 'activo', w.active,
      'ejecuciones', (select count(*) from e where e."workflowId" = w.id),
      'ultima', (select to_char(max(x."startedAt") at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
                   from n8n.execution_entity x where x."workflowId" = w.id and x."deletedAt" is null)
    ) order by w.name)
    from w
  ), '[]'::json)
) as m
`;

interface FilaMetricas {
  m: {
    flujos: number;
    activos: number;
    exito: number;
    error: number;
    total: number;
    porFlujo: { id: string; nombre: string; activo: boolean; ejecuciones: number; ultima: string | null }[];
  } | string;
}

/** Devuelve null si no se pudo consultar (base pausada, n8n aún no crea sus tablas, etc.). Nunca lanza. */
export async function metricasN8n(token: string, ref: string, enLinea: boolean): Promise<MetricasN8n | null> {
  try {
    const filas = await ejecutarSql<FilaMetricas>(token, ref, SQL_METRICAS, undefined, { timeoutMs: 6000 });
    const crudo = filas[0]?.m;
    if (!crudo) return null;
    const m = typeof crudo === "string" ? (JSON.parse(crudo) as Exclude<FilaMetricas["m"], string>) : crudo;
    return {
      enLinea,
      flujos: Number(m.flujos) || 0,
      activos: Number(m.activos) || 0,
      ejecuciones7d: { exito: Number(m.exito) || 0, error: Number(m.error) || 0, total: Number(m.total) || 0 },
      porFlujo: (m.porFlujo ?? []).map((f) => ({
        id: String(f.id),
        nombre: String(f.nombre ?? ""),
        activo: Boolean(f.activo),
        ejecuciones: Number(f.ejecuciones) || 0,
        ...(f.ultima ? { ultima: f.ultima } : {}),
      })),
    };
  } catch {
    return null;
  }
}

const SQL_EXPORTAR = `
select coalesce(json_agg(json_build_object(
  'id', id, 'name', name, 'nodes', nodes, 'connections', connections, 'settings', settings, 'active', active
) order by name), '[]'::json) as flujos
from n8n.workflow_entity
where not coalesce("isArchived", false)
`;

export async function exportarFlujos(token: string, ref: string): Promise<unknown[]> {
  const filas = await ejecutarSql<{ flujos: unknown }>(token, ref, SQL_EXPORTAR, undefined, { timeoutMs: 9000 });
  const v = filas[0]?.flujos;
  const lista = typeof v === "string" ? (JSON.parse(v) as unknown) : v;
  return Array.isArray(lista) ? lista : [];
}
