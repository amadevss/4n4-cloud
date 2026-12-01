import "server-only";

import type { ProveedorClave } from "@/lib/tipos";
import { ID_CREDENCIAL, PAQUETES, PAQUETE_POR_DEFECTO } from "@/lib/paquetes";
import { paqueteFlujos } from "./config";
import { establecerVariable } from "./render";
import { ejecutarSql } from "./supabase";

/**
 * Precarga de ejemplos y sincronización de credenciales.
 *
 * El motor (servicio de Render) importa, ANTES de arrancar n8n, los flujos del paquete que falten mientras
 * N4_PRECARGA != 0, y las credenciales de las claves opcionales mientras N4_SYNC_CREDENCIALES != 0.
 * Cuando ya existen en n8n, el backend pone la variable en "0" SIN desplegar (aplica en el próximo arranque)
 * y lo anota en n4.estado "bootstrap" ({precargaCompleta, credencialesPendientes}), para que borrar un
 * ejemplo no lo haga reaparecer y para no repetir la escritura de la variable.
 *
 * Tablas verificadas en @n8n/db@1.49.9: n8n.workflow_entity(id) y n8n.credentials_entity(id varchar(36)).
 */

export function idsDelPaquete(pack = paqueteFlujos()): string[] {
  return (PAQUETES[pack] ?? PAQUETES[PAQUETE_POR_DEFECTO]).flujos.map((f) => f.id);
}

export interface Bootstrap {
  precargaCompleta: boolean;
  credencialesPendientes: boolean;
}

export async function leerBootstrap(sbToken: string, ref: string): Promise<Bootstrap> {
  const filas = await ejecutarSql<{ completa: boolean | null; pendientes: boolean | null }>(
    sbToken,
    ref,
    `select (valor->>'precargaCompleta')::boolean as completa, (valor->>'credencialesPendientes')::boolean as pendientes
       from n4.estado where clave = $1`,
    ["bootstrap"],
  );
  return { precargaCompleta: filas[0]?.completa === true, credencialesPendientes: filas[0]?.pendientes === true };
}

export async function leerPrecargaCompleta(sbToken: string, ref: string): Promise<boolean> {
  return (await leerBootstrap(sbToken, ref)).precargaCompleta;
}

/** Mezcla campos en la fila "bootstrap" (la crea si no existe). */
export async function marcarBootstrap(sbToken: string, ref: string, parcial: Partial<Bootstrap>): Promise<void> {
  await ejecutarSql(
    sbToken,
    ref,
    `insert into n4.estado (clave, valor, actualizado_en) values ($1, $2::jsonb, now())
     on conflict (clave) do update set valor = n4.estado.valor || excluded.valor, actualizado_en = now()`,
    ["bootstrap", JSON.stringify({ ...parcial, fecha: new Date().toISOString() })],
  );
}

async function cuantosExisten(sbToken: string, ref: string, tabla: "workflow_entity" | "credentials_entity", ids: string[]): Promise<number> {
  const marcadores = ids.map((_, i) => `$${i + 1}`).join(", ");
  const filas = await ejecutarSql<{ n: number | string }>(
    sbToken,
    ref,
    `select count(distinct id) as n from n8n.${tabla} where id in (${marcadores})`,
    ids,
    { timeoutMs: 5000 },
  );
  return Number(filas[0]?.n ?? 0);
}

/**
 * Si n8n está en línea:
 *  - precarga sin marcar y todos los flujos del paquete existen → N4_PRECARGA=0 + bootstrap.precargaCompleta.
 *  - credenciales pendientes y existen las de `proveedores` → N4_SYNC_CREDENCIALES=0 + bootstrap.credencialesPendientes=false.
 * Variables sin desplegar (aplican en el próximo arranque). Devuelve si la precarga está completa. Nunca lanza.
 */
export async function verificarPrecarga(opc: {
  apiKey: string;
  serviceId: string;
  sbToken: string;
  ref: string;
  enLinea: boolean;
  proveedores: ProveedorClave[];
}): Promise<boolean> {
  try {
    const b = await leerBootstrap(opc.sbToken, opc.ref);
    let completa = b.precargaCompleta;
    if (!opc.enLinea) return completa;

    if (!completa) {
      const ids = idsDelPaquete();
      if (ids.length === 0 || (await cuantosExisten(opc.sbToken, opc.ref, "workflow_entity", ids)) >= ids.length) {
        await establecerVariable(opc.apiKey, opc.serviceId, "N4_PRECARGA", "0");
        await marcarBootstrap(opc.sbToken, opc.ref, { precargaCompleta: true });
        completa = true;
      }
    }

    if (b.credencialesPendientes) {
      const ids = opc.proveedores.map((p) => ID_CREDENCIAL[p]);
      // Sin la lista de claves (otro dispositivo, cookie vencida) no podemos confirmar: se deja pendiente.
      if (ids.length > 0 && (await cuantosExisten(opc.sbToken, opc.ref, "credentials_entity", ids)) >= ids.length) {
        await establecerVariable(opc.apiKey, opc.serviceId, "N4_SYNC_CREDENCIALES", "0");
        await marcarBootstrap(opc.sbToken, opc.ref, { credencialesPendientes: false });
      }
    }
    return completa;
  } catch (e) {
    console.error("[4n4] verificarPrecarga:", e);
    return false;
  }
}

/** Para "restaurar ejemplos": vuelve a encender la precarga en n4.estado. */
export async function reiniciarBootstrap(sbToken: string, ref: string): Promise<void> {
  await marcarBootstrap(sbToken, ref, { precargaCompleta: false });
}
