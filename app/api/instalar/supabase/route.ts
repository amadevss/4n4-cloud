import { regionSupabase } from "@/lib/servidor/config";
import { alfanumerico } from "@/lib/servidor/cripto";
import { ErrorApi, leerCuerpo, manejar, respuestaOk, textoOpcional } from "@/lib/servidor/respuestas";
import { COOKIE, guardarCookie, requireSesion, type CookieTmp } from "@/lib/servidor/sesion";
import {
  buscarProyectoInstancia,
  crearProyecto,
  listarOrganizaciones,
  listarProyectos,
  obtenerProyecto,
  planOrganizacion,
  proyectoActivo,
  recordarRef,
  restaurarProyecto,
  sesionSupabase,
  validarRef,
} from "@/lib/servidor/supabase";

/**
 * POST {orgSlug?} → reutiliza el proyecto "4n4-n8n" si existe; si no, lo crea.
 * Idempotente: llamarlo dos veces no crea dos proyectos.
 */
export async function POST(req: Request) {
  return manejar(async () => {
    await requireSesion();
    const cuerpo = await leerCuerpo(req);
    const orgPedida = textoOpcional(cuerpo.orgSlug, 100);
    const sb = await sesionSupabase();

    const [orgs, proyectos] = await Promise.all([listarOrganizaciones(sb.accessToken), listarProyectos(sb.accessToken)]);

    const existente = buscarProyectoInstancia(proyectos, orgPedida);
    if (existente) {
      await recordarRef(sb, existente.ref);
      let estado = existente.status;
      if (estado === "INACTIVE") {
        // Proyecto pausado por inactividad: lo reactivamos para que el asistente pueda esperar ACTIVE_HEALTHY.
        await restaurarProyecto(sb.accessToken, existente.ref);
        estado = "RESTORING";
      }
      return respuestaOk({ ref: existente.ref, reutilizado: true, estado });
    }

    if (orgs.length === 0) {
      throw new ErrorApi(400, "Tu cuenta de Supabase no tiene organizaciones. Crea una en supabase.com y vuelve a intentarlo.");
    }
    const org = orgPedida ? orgs.find((o) => o.slug === orgPedida) : orgs[0];
    if (!org) throw new ErrorApi(400, "No encontramos esa organización en tu cuenta de Supabase.");

    // Límite del plan gratuito: 2 proyectos activos sumando las organizaciones gratuitas.
    const planes = new Map(await Promise.all(orgs.map(async (o) => [o.slug, await planOrganizacion(sb.accessToken, o.slug)] as const)));
    const planDestino = planes.get(org.slug);
    if (!planDestino || planDestino === "free") {
      const activosGratis = proyectos.filter((p) => proyectoActivo(p) && (planes.get(p.organization_slug) ?? "free") === "free").length;
      if (activosGratis >= 2) {
        throw new ErrorApi(
          409,
          "Ya tienes 2 proyectos activos en el plan gratuito de Supabase. Pausa o borra uno desde supabase.com y vuelve a intentarlo.",
          "limite_proyectos",
        );
      }
    }

    const dbPass = alfanumerico(32);
    const proyecto = await crearProyecto(sb.accessToken, org.slug, dbPass, regionSupabase());
    // La contraseña vive en n4_tmp (1 h) hasta que preparar-bd la guarde en la fila "secretos" de SU base.
    await guardarCookie(COOKIE.tmp, { ref: proyecto.ref, dbPass } satisfies CookieTmp);
    await recordarRef(sb, proyecto.ref);
    return respuestaOk({ ref: proyecto.ref, reutilizado: false, estado: proyecto.status });
  });
}

/** GET ?ref= → {ok, estado} (ACTIVE_HEALTHY = listo). */
export async function GET(req: Request) {
  return manejar(async () => {
    await requireSesion();
    const ref = new URL(req.url).searchParams.get("ref");
    if (!validarRef(ref)) throw new ErrorApi(400, "Falta el identificador del proyecto de Supabase (ref).");
    const sb = await sesionSupabase();
    const proyecto = await obtenerProyecto(sb.accessToken, ref);
    return respuestaOk({ estado: proyecto.status });
  });
}
