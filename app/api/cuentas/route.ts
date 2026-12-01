import type { CuentasResp } from "@/lib/tipos";
import { NOMBRE_INSTANCIA } from "@/lib/servidor/config";
import { listarSpaces, runtimeSpace, sesionHf, whoami } from "@/lib/servidor/hf";
import { ErrorApi, manejar } from "@/lib/servidor/respuestas";
import { borrarCookie, COOKIE, requireSesion } from "@/lib/servidor/sesion";
import { listarOrganizaciones, listarProyectos, proyectoActivo, sesionSupabase } from "@/lib/servidor/supabase";

/** Si el token del proveedor ya no sirve, se informa como "no conectado" con motivo para mostrar "Reconectar". */
function esDesconexion(e: unknown): e is ErrorApi {
  return e instanceof ErrorApi && (e.codigo === "token_expirado" || e.codigo === "hf_no_conectado" || e.codigo === "supabase_no_conectado");
}

async function cuentaHf(): Promise<CuentasResp["hf"] & { motivo?: string }> {
  try {
    const c = await sesionHf();
    const [yo, spaces] = await Promise.all([whoami(c.accessToken), listarSpaces(c.accessToken, c.username)]);
    const propio = `${yo.name}/${NOMBRE_INSTANCIA}`.toLowerCase();
    const conEstado = await Promise.all(
      spaces.map(async (s) => {
        if (s.id.toLowerCase() !== propio) return { id: s.id };
        try {
          return { id: s.id, estado: (await runtimeSpace(c.accessToken, s.id)).etapa };
        } catch {
          return { id: s.id };
        }
      }),
    );
    return { conectado: true, username: yo.name, avatar: yo.avatarUrl ?? c.avatar, spaces: conEstado };
  } catch (e) {
    if (esDesconexion(e)) {
      if (e.codigo === "token_expirado") await borrarCookie(COOKIE.hf);
      return { conectado: false, ...(e.codigo === "token_expirado" ? { motivo: "token_expirado" } : {}) };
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
    const [hf, supabase] = await Promise.all([cuentaHf(), cuentaSupabase()]);
    const cuerpo: CuentasResp = {
      ok: true,
      google: { email: usuario.email, nombre: usuario.nombre, imagen: usuario.imagen },
      hf,
      supabase,
    };
    return Response.json(cuerpo, { headers: { "Cache-Control": "no-store" } });
  });
}
