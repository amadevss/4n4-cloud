// Crear el servicio o actualizar sus variables puede tardar unos segundos; margen sobre el límite por defecto.
export const maxDuration = 30;

import bcrypt from "bcryptjs";

import type { InstanciaInfo, ProveedorClave } from "@/lib/tipos";
import { VARIABLE_POR_PROVEEDOR } from "@/lib/tipos";
import { paqueteFlujos, ramaMotor, regionRender, repoMotor, urlApp, ZONA_HORARIA } from "@/lib/servidor/config";
import { escribirClave, leerSecretos } from "@/lib/servidor/estado-remoto";
import { errorContrasena, resolverRef, resolverServicio } from "@/lib/servidor/instancia";
import { leerBootstrap, marcarBootstrap, verificarPrecarga } from "@/lib/servidor/precarga";
import {
  aplicarVariables,
  buscarServicioInstancia,
  crearServicio,
  desplegar,
  estadoServicio,
  leerVariables,
  reanudarServicio,
  sesionRender,
  type ParClaveValor,
} from "@/lib/servidor/render";
import { ErrorApi, leerCuerpo, manejar, respuestaOk, textoOpcional } from "@/lib/servidor/respuestas";
import { COOKIE, leerCookie, requireSesion, type CookieClaves } from "@/lib/servidor/sesion";
import { obtenerPooler, recordarRef, sesionSupabase, validarRef } from "@/lib/servidor/supabase";

const PROVEEDORES = Object.keys(VARIABLE_POR_PROVEEDOR) as ProveedorClave[];

function dividirNombre(completo?: string): { nombre?: string; apellido?: string } {
  const partes = (completo ?? "").trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return {};
  if (partes.length === 1) return { nombre: partes[0] };
  return { nombre: partes.slice(0, -1).join(" "), apellido: partes[partes.length - 1] };
}

function proveedoresConfigurados(c: CookieClaves | null): ProveedorClave[] {
  return PROVEEDORES.filter((p) => Boolean(c?.[p]));
}

/**
 * POST {ref, contrasena, nombre?, apellido?} → crea en Render el web_service "4n4-n8n" con las variables del motor.
 * Si ya existe en el workspace, mezcla sus variables (sin borrar otras) y lanza un deploy.
 * Guarda `instancia` en n4.estado. Responde {ok, serviceId, url, actualizado}.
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

    const [render, sb] = await Promise.all([sesionRender(), sesionSupabase()]);
    const [secretos, pooler, bootstrap] = await Promise.all([
      leerSecretos(sb.accessToken, ref),
      obtenerPooler(sb.accessToken, ref),
      leerBootstrap(sb.accessToken, ref).catch(() => ({ precargaCompleta: false, credencialesPendientes: false })),
    ]);
    if (!secretos) {
      throw new ErrorApi(409, "La base de datos aún no está preparada. Repite el paso anterior del asistente.");
    }

    const deGoogle = dividirNombre(usuario.nombre);
    const nombre = textoOpcional(cuerpo.nombre, 50) ?? deGoogle.nombre ?? "Usuario";
    const apellido = textoOpcional(cuerpo.apellido, 50) ?? deGoogle.apellido ?? "4n4";
    const hash = await bcrypt.hash(contrasena, 10);
    const pack = paqueteFlujos();
    const claves = await leerCookie<CookieClaves>(COOKIE.claves);
    const conClave = proveedoresConfigurados(claves);

    const variables: ParClaveValor[] = [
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
      { key: "N4_APP_URL", value: urlApp(new URL(req.url).origin) },
      { key: "N4_WORKFLOW_PACK", value: pack },
      { key: "N4_PRECARGA", value: bootstrap.precargaCompleta ? "0" : "1" },
      { key: "GENERIC_TIMEZONE", value: ZONA_HORARIA },
      { key: "PORT", value: "5678" },
      ...conClave.map((p) => ({ key: VARIABLE_POR_PROVEEDOR[p], value: claves![p]! })),
    ];

    const existente = await buscarServicioInstancia(render.apiKey, render.ownerId);
    let serviceId: string;
    let url: string | undefined;
    let sincronizar: boolean;
    if (!existente) {
      sincronizar = conClave.length > 0;
      variables.push({ key: "N4_SYNC_CREDENCIALES", value: sincronizar ? "1" : "0" });
      const creado = await crearServicio(render.apiKey, {
        ownerId: render.ownerId,
        repo: repoMotor(),
        rama: ramaMotor(),
        region: regionRender(),
        envVars: variables,
      });
      serviceId = creado.id;
      url = creado.url;
    } else {
      serviceId = existente.id;
      url = existente.url;
      // Mezcla (lee + reemplaza con todo): conserva claves que el servicio ya tenga aunque esta cookie no las traiga.
      const actuales = await leerVariables(render.apiKey, serviceId);
      sincronizar = conClave.length > 0 || PROVEEDORES.some((p) => Boolean(actuales.get(VARIABLE_POR_PROVEEDOR[p])));
      const cambios: Record<string, string | null> = Object.fromEntries(variables.map((v) => [v.key, v.value]));
      cambios.N4_SYNC_CREDENCIALES = sincronizar ? "1" : "0";
      await aplicarVariables(render.apiKey, serviceId, cambios, actuales);
      if (existente.suspendido) await reanudarServicio(render.apiKey, serviceId);
      // build_and_deploy: toma también la versión más reciente del motor en el repo.
      await desplegar(render.apiKey, serviceId, "build_and_deploy");
    }

    if (sincronizar !== bootstrap.credencialesPendientes) {
      await marcarBootstrap(sb.accessToken, ref, { credencialesPendientes: sincronizar }).catch((e) =>
        console.error("[4n4] bootstrap credenciales:", e),
      );
    }

    const urlFinal = url ?? "";
    const ahora = new Date().toISOString();
    const instancia: InstanciaInfo = { serviceId, url: urlFinal, supabaseRef: ref, pack, creadaEn: ahora };
    await escribirClave(sb.accessToken, ref, "instancia", instancia, ahora);
    await recordarRef(sb, ref);

    return respuestaOk({ serviceId, url: urlFinal, actualizado: Boolean(existente) });
  });
}

/**
 * GET ?serviceId=&ref? → {ok, etapa, enLinea, url, precargaCompleta}.
 * Cuando n8n ya está en línea y existen todos los flujos del paquete, apaga la precarga (N4_PRECARGA=0, sin desplegar).
 */
export async function GET(req: Request) {
  return manejar(async () => {
    await requireSesion();
    const params = new URL(req.url).searchParams;
    const render = await sesionRender();
    const servicio = await resolverServicio(render, params.get("serviceId"));
    const estado = await estadoServicio(render.apiKey, servicio.id);

    let precargaCompleta = false;
    if (estado.existe) {
      try {
        const sb = await sesionSupabase();
        const ref = await resolverRef(sb, params.get("ref"));
        const claves = await leerCookie<CookieClaves>(COOKIE.claves);
        precargaCompleta = await verificarPrecarga({
          apiKey: render.apiKey,
          serviceId: servicio.id,
          sbToken: sb.accessToken,
          ref,
          enLinea: estado.enLinea,
          proveedores: proveedoresConfigurados(claves),
        });
      } catch {
        precargaCompleta = false;
      }
    }
    return respuestaOk({ etapa: estado.etapa, enLinea: estado.enLinea, url: estado.url, precargaCompleta });
  });
}
