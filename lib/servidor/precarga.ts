import "server-only";

import { PAQUETES, PAQUETE_POR_DEFECTO } from "@/lib/paquetes";
import { paqueteFlujos } from "./config";
import { agregarVariable } from "./hf";
import { ejecutarSql } from "./supabase";

/**
 * Precarga de ejemplos: el Space reimporta los flujos del paquete que falten en cada arranque
 * mientras la variable N4_PRECARGA=1. Cuando todos ya existen en n8n, apagamos la precarga
 * (N4_PRECARGA=0, lo que reinicia el Space una vez) y lo anotamos en n4.estado "bootstrap",
 * para que borrar un ejemplo no lo haga reaparecer.
 */

export function idsDelPaquete(pack = paqueteFlujos()): string[] {
  return (PAQUETES[pack] ?? PAQUETES[PAQUETE_POR_DEFECTO]).flujos.map((f) => f.id);
}

export async function leerPrecargaCompleta(sbToken: string, ref: string): Promise<boolean> {
  const filas = await ejecutarSql<{ completa: boolean | null }>(
    sbToken,
    ref,
    `select (valor->>'precargaCompleta')::boolean as completa from n4.estado where clave = $1`,
    ["bootstrap"],
  );
  return filas[0]?.completa === true;
}

/**
 * Si n8n está en línea, la precarga no se ha marcado y todos los flujos del paquete existen:
 * pone N4_PRECARGA=0 en el Space y marca bootstrap.precargaCompleta. Devuelve si la precarga está completa.
 * Nunca lanza (falla suave → false).
 */
export async function verificarPrecarga(opc: {
  hfToken: string;
  spaceId: string;
  sbToken: string;
  ref: string;
  enLinea: boolean;
}): Promise<boolean> {
  try {
    if (await leerPrecargaCompleta(opc.sbToken, opc.ref)) return true;
    if (!opc.enLinea) return false;
    const ids = idsDelPaquete();
    if (ids.length === 0) return true;
    const marcadores = ids.map((_, i) => `$${i + 1}`).join(", ");
    const filas = await ejecutarSql<{ n: number | string }>(
      opc.sbToken,
      opc.ref,
      `select count(distinct id) as n from n8n.workflow_entity where id in (${marcadores})`,
      ids,
      { timeoutMs: 5000 },
    );
    if (Number(filas[0]?.n ?? 0) < ids.length) return false;

    await agregarVariable(opc.hfToken, opc.spaceId, "N4_PRECARGA", "0");
    await ejecutarSql(
      opc.sbToken,
      opc.ref,
      `insert into n4.estado (clave, valor, actualizado_en) values ($1, $2::jsonb, now())
       on conflict (clave) do update set valor = n4.estado.valor || excluded.valor, actualizado_en = now()`,
      ["bootstrap", JSON.stringify({ precargaCompleta: true, fecha: new Date().toISOString() })],
    );
    return true;
  } catch (e) {
    console.error("[4n4] verificarPrecarga:", e);
    return false;
  }
}

/** Para "restaurar ejemplos": vuelve a encender la precarga en n4.estado. */
export async function reiniciarBootstrap(sbToken: string, ref: string): Promise<void> {
  await ejecutarSql(
    sbToken,
    ref,
    `insert into n4.estado (clave, valor, actualizado_en) values ($1, $2::jsonb, now())
     on conflict (clave) do update set valor = n4.estado.valor || excluded.valor, actualizado_en = now()`,
    ["bootstrap", JSON.stringify({ precargaCompleta: false, fecha: new Date().toISOString() })],
  );
}
