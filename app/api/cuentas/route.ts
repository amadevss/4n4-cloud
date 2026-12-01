import type { CuentasResp } from "@/lib/tipos";
import { listarServicios, sesionRender } from "@/lib/servidor/render";
import { ErrorApi, manejar } from "@/lib/servidor/respuestas";
import { borrarCookie, COOKIE, requireSesion } from "@/lib/servidor/sesion";
import { listarOrganizaciones, listarProyectos, proyectoActivo, sesionSupabase } from "@/lib/servidor/supabase";

/** Si el token/clave del proveedor ya no sirve, se informa como "no conectado" con motivo para mostrar "Reconectar". */
function esDesconexion(e: unknown): e is ErrorApi {
  return e instanceof ErrorApi && (e.codigo === "token_expirado" || e.codigo === "render_no_conectado" || e.codigo === "supabase_no_conectado");
}

/** Workspace de Render y sus web services (no se consulta el estado de cada uno para no gastar peticiones). */
async function cuentaRender(): Promise<CuentasResp["render"]> {
  try {
    const c = await sesionRender();
    const servicios = await listarServicios(c.apiKey, c.ownerId);
    return {
      conectado: true,
      workspace: { id: c.ownerId, nombre: c.nombre ?? c.ownerId },
      servicios: servicios.map((s) => ({ id: s.id, nombre: s.nombre, ...(s.url ? { url: s.url } : {}), suspendido: s.suspendido })),
    };
  } catch (e) {
    if (esDesconexion(e)) {
      if (e.codigo === "token_expirado") await borrarCookie(COOKIE.render);
      return { conectado: false, ...(e.codigo === "token_expirado" ? { motivo: "token_expirado" as const } : {}) };
    }
    throw e;
  }
}

async function cuentaSupabase(): Promise<CuentasResp["supabase"] & { motivo?: string }> {
  try {
    const s = await sesionSupabase();
    const [orgs, proyectos] = await Promise.all([listarOrganizaciones(s.accessToken), listarProyectos(s.accessToken)]);
    return {
      conectado: true,
      organizaciones: orgs.map((o) => ({ slug: o.slug, nombre: o.name })),
      proyectos: proyectos
        .filter((p) => p.status !== "REMOVED")
        .map((p) => ({ ref: p.ref, nombre: p.name, estado: p.status, region: p.region, orgSlug: p.organization_slug })),
      proyectosActivos: proyectos.filter(proyectoActivo).length,
    };
  } catch (e) {
    if (esDesconexion(e)) {
      if (e.codigo === "token_expirado") await borrarCookie(COOKIE.supabase);
      return { conectado: false, ...(e.codigo === "token_expirado" ? { motivo: "token_expirado" } : {}) };
    }
    throw e;
  }
}

export async function GET() {
  return manejar(async () => {
    const usuario = await requireSesion();
    const [render, supabase] = await Promise.all([cuentaRender(), cuentaSupabase()]);
    const cuerpo: CuentasResp = {
      ok: true,
      google: { email: usuario.email, nombre: usuario.nombre, imagen: usuario.imagen },
      render,
      supabase,
    };
    return Response.json(cuerpo, { headers: { "Cache-Control": "no-store" } });
  });
}
