// Duplicar el Space y escribir secretos puede tardar unos segundos; margen sobre el límite por defecto.
export const maxDuration = 30;

import bcrypt from "bcryptjs";

import type { InstanciaInfo, ProveedorClave } from "@/lib/tipos";
import { SECRETO_HF_POR_PROVEEDOR } from "@/lib/tipos";
import { NOMBRE_INSTANCIA, paqueteFlujos, spacePlantilla, urlApp, ZONA_HORARIA } from "@/lib/servidor/config";
import { escribirClave, leerSecretos } from "@/lib/servidor/estado-remoto";
import {
  agregarSecreto,
  agregarVariable,
  duplicarSpace,
  existeSpace,
  reiniciarSpace,
  runtimeSpace,
  saludN8n,
  sesionHf,
  urlSpace,
  type ParClaveValor,
} from "@/lib/servidor/hf";
import { errorContrasena, resolverRef, resolverSpaceId } from "@/lib/servidor/instancia";
import { leerPrecargaCompleta, verificarPrecarga } from "@/lib/servidor/precarga";
import { ErrorApi, leerCuerpo, manejar, respuestaOk, textoOpcional } from "@/lib/servidor/respuestas";
import { COOKIE, leerCookie, requireSesion, type CookieClaves } from "@/lib/servidor/sesion";
import { obtenerPooler, recordarRef, sesionSupabase, validarRef } from "@/lib/servidor/supabase";

function dividirNombre(completo?: string): { nombre?: string; apellido?: string } {
  const partes = (completo ?? "").trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return {};
  if (partes.length === 1) return { nombre: partes[0] };
  return { nombre: partes.slice(0, -1).join(" "), apellido: partes[partes.length - 1] };
}

/**
 * POST {ref, contrasena, nombre?, apellido?} → duplica el Space plantilla a `{hfUser}/4n4-n8n`
 * con los secretos/variables del contrato. Si ya existe, actualiza secretos/variables y lo reinicia.
 */
export async function POST(req: Request) {
  return manejar(async () => {
    const usuario = await requireSesion();
    const cuerpo = await leerCuerpo(req);
    const ref = cuerpo.ref;
    if (!validarRef(ref)) throw new ErrorApi(400, "Falta el identificador del proyecto de Supabase (ref).");
    const errorPass = errorContrasena(cuerpo.contrasena);
    if (errorPass) throw new ErrorApi(400, errorPass);
    const contrasena = cuerpo.contrasena as string;

    const [hf, sb] = await Promise.all([sesionHf(), sesionSupabase()]);
    const [secretos, pooler, precargaCompleta] = await Promise.all([
      leerSecretos(sb.accessToken, ref),
      obtenerPooler(sb.accessToken, ref),
      leerPrecargaCompleta(sb.accessToken, ref).catch(() => false),
    ]);
    if (!secretos) {
      throw new ErrorApi(409, "La base de datos aún no está preparada. Repite el paso anterior del asistente.");
    }

    const deGoogle = dividirNombre(usuario.nombre);
    const nombre = textoOpcional(cuerpo.nombre, 50) ?? deGoogle.nombre ?? "Usuario";
    const apellido = textoOpcional(cuerpo.apellido, 50) ?? deGoogle.apellido ?? "4n4";
    const hash = await bcrypt.hash(contrasena, 10);
    const pack = paqueteFlujos();

    const secretosSpace: ParClaveValor[] = [
      { key: "DB_POSTGRESDB_HOST", value: pooler.host },
      { key: "DB_POSTGRESDB_PORT", value: String(pooler.port) },
      { key: "DB_POSTGRESDB_USER", value: pooler.user },
      { key: "DB_POSTGRESDB_PASSWORD", value: secretos.dbPass },
      { key: "DB_POSTGRESDB_DATABASE", value: pooler.database },
      { key: "N8N_ENCRYPTION_KEY", value: secretos.encryptionKey },
      { key: "N8N_INSTANCE_OWNER_EMAIL", value: usuario.email },
      { key: "N8N_INSTANCE_OWNER_PASSWORD_HASH", value: hash },
      { key: "N8N_INSTANCE_OWNER_FIRST_NAME", value: nombre },
      { key: "N8N_INSTANCE_OWNER_LAST_NAME", value: apellido },
    ];
    const claves = (await leerCookie<CookieClaves>(COOKIE.claves)) ?? {};
    for (const [proveedor, valor] of Object.entries(claves) as [ProveedorClave, string | undefined][]) {
      if (valor) secretosSpace.push({ key: SECRETO_HF_POR_PROVEEDOR[proveedor], value: valor });
    }
    const variables: ParClaveValor[] = [
      { key: "N4_APP_URL", value: urlApp(new URL(req.url).origin) },
      { key: "N4_WORKFLOW_PACK", value: pack },
      { key: "N4_PRECARGA", value: precargaCompleta ? "0" : "1" },
      { key: "GENERIC_TIMEZONE", value: ZONA_HORARIA },
    ];

    const spaceId = `${hf.username}/${NOMBRE_INSTANCIA}`;
    let actualizado = false;
    if (await existeSpace(hf.accessToken, spaceId)) {
      actualizado = true;
    } else {
      // 409 en duplicate = ya existía (carrera): se trata como actualización.
      const { yaExistia } = await duplicarSpace(hf.accessToken, spacePlantilla(), spaceId, secretosSpace, variables);
      actualizado = yaExistia;
    }
    if (actualizado) {
      // En lotes de 4 para no disparar el límite de peticiones de Hugging Face (429).
      const tareas: (() => Promise<unknown>)[] = [
        ...secretosSpace.map((s) => () => agregarSecreto(hf.accessToken, spaceId, s.key, s.value)),
        ...variables.map((v) => () => agregarVariable(hf.accessToken, spaceId, v.key, v.value)),
      ];
      for (let i = 0; i < tareas.length; i += 4) {
        await Promise.all(tareas.slice(i, i + 4).map((t) => t()));
      }
      await reiniciarSpace(hf.accessToken, spaceId);
    }

    const { url } = await runtimeSpace(hf.accessToken, spaceId).catch(() => ({ url: urlSpace(spaceId) }));
    const ahora = new Date().toISOString();
    const instancia: InstanciaInfo = { spaceId, url, supabaseRef: ref, pack, creadaEn: ahora };
    await escribirClave(sb.accessToken, ref, "instancia", instancia, ahora);
    await recordarRef(sb, ref);

    return respuestaOk({ spaceId, url, actualizado });
  });
}

/**
 * GET ?spaceId=&ref? → {ok, etapa, enLinea, precargaCompleta}.
 * Cuando n8n ya está en línea y existen todos los flujos del paquete, apaga la precarga (N4_PRECARGA=0).
 */
export async function GET(req: Request) {
  return manejar(async () => {
    await requireSesion();
    const params = new URL(req.url).searchParams;
    const hf = await sesionHf();
    const spaceId = resolverSpaceId(hf, params.get("spaceId"));
    const { etapa, url, existe } = await runtimeSpace(hf.accessToken, spaceId);
    const enLinea = existe && (etapa === "RUNNING" || etapa === "RUNNING_BUILDING") ? await saludN8n(url) : false;

    let precargaCompleta = false;
    if (existe) {
      try {
        const sb = await sesionSupabase();
        const ref = await resolverRef(sb, params.get("ref"));
        precargaCompleta = await verificarPrecarga({ hfToken: hf.accessToken, spaceId, sbToken: sb.accessToken, ref, enLinea });
      } catch {
        precargaCompleta = false;
      }
    }
    return respuestaOk({ etapa, enLinea, url, precargaCompleta });
  });
}
