import type { ProveedorClave } from "@/lib/tipos";
import { VARIABLE_POR_PROVEEDOR } from "@/lib/tipos";
import { resolverRef } from "@/lib/servidor/instancia";
import { marcarBootstrap } from "@/lib/servidor/precarga";
import { aplicarVariables, buscarServicioInstancia, desplegar, sesionRender } from "@/lib/servidor/render";
import { ErrorApi, leerCuerpo, manejar, respuestaOk } from "@/lib/servidor/respuestas";
import { COOKIE, guardarCookie, leerCookie, requireSesion, type CookieClaves } from "@/lib/servidor/sesion";
import { sesionSupabase } from "@/lib/servidor/supabase";

const PROVEEDORES: ProveedorClave[] = ["openai", "anthropic", "gemini"];

function configuradas(c: CookieClaves): Record<ProveedorClave, boolean> {
  return { openai: Boolean(c.openai), anthropic: Boolean(c.anthropic), gemini: Boolean(c.gemini) };
}

/** GET → {ok, configuradas} (nunca devuelve valores). */
export async function GET() {
  return manejar(async () => {
    await requireSesion();
    const c = (await leerCookie<CookieClaves>(COOKIE.claves)) ?? {};
    return respuestaOk({ configuradas: configuradas(c) });
  });
}

/**
 * POST {openai?, anthropic?, gemini?} → valor no vacío: guarda en cookie y como variable del servicio
 * (VARIABLE_POR_PROVEEDOR); cadena vacía: la elimina. Si existe el servicio "4n4-n8n" también pone
 * N4_SYNC_CREDENCIALES=1 y despliega para que el motor cree las credenciales al arrancar.
 * Si aún no hay servicio (o Render no está conectado) solo se guarda en la cookie y se aplica al instalar.
 * Responde {ok, configuradas, aplicadasEnServicio}.
 */
export async function POST(req: Request) {
  return manejar(async () => {
    await requireSesion();
    const cuerpo = await leerCuerpo(req);
    const cambios: [ProveedorClave, string][] = [];
    for (const p of PROVEEDORES) {
      const v = cuerpo[p];
      if (v === undefined || v === null) continue;
      if (typeof v !== "string") throw new ErrorApi(400, "Las claves deben ser texto.");
      const limpio = v.trim();
      if (limpio.length > 400 || /\s/.test(limpio)) throw new ErrorApi(400, `La clave de ${p} no tiene un formato válido.`);
      cambios.push([p, limpio]);
    }
    const actuales = (await leerCookie<CookieClaves>(COOKIE.claves)) ?? {};
    if (cambios.length === 0) return respuestaOk({ configuradas: configuradas(actuales), aplicadasEnServicio: false });

    for (const [p, v] of cambios) {
      if (v) actuales[p] = v;
      else delete actuales[p];
    }

    let aplicadasEnServicio = false;
    let render: Awaited<ReturnType<typeof sesionRender>> | null = null;
    try {
      render = await sesionRender();
    } catch (e) {
      if (!(e instanceof ErrorApi) || e.codigo !== "render_no_conectado") throw e;
    }
    if (render) {
      const servicio = await buscarServicioInstancia(render.apiKey, render.ownerId);
      if (servicio) {
        const hayAlguna = PROVEEDORES.some((p) => Boolean(actuales[p]));
        const variables: Record<string, string | null> = Object.fromEntries(
          cambios.map(([p, v]) => [VARIABLE_POR_PROVEEDOR[p], v || null]),
        );
        variables.N4_SYNC_CREDENCIALES = hayAlguna ? "1" : "0";
        await aplicarVariables(render.apiKey, servicio.id, variables);
        await desplegar(render.apiKey, servicio.id, "deploy_only");
        aplicadasEnServicio = true;
        // Para que el backend apague N4_SYNC_CREDENCIALES cuando las credenciales ya existan en n8n (mejor esfuerzo).
        try {
          const sb = await sesionSupabase();
          await marcarBootstrap(sb.accessToken, await resolverRef(sb), { credencialesPendientes: hayAlguna });
        } catch (e) {
          console.warn("[4n4] claves: no se pudo marcar bootstrap:", e instanceof Error ? e.message : e);
        }
      }
    }
    await guardarCookie(COOKIE.claves, actuales);
    return respuestaOk({ configuradas: configuradas(actuales), aplicadasEnServicio });
  });
}
