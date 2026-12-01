import { errorApiKey, listarOwners, validarOwnerId } from "@/lib/servidor/render";
import { ErrorApi, leerCuerpo, manejar, respuestaOk } from "@/lib/servidor/respuestas";
import { COOKIE, guardarCookie, requireSesion, type CookieRender } from "@/lib/servidor/sesion";

/**
 * POST {apiKey, ownerId?} → valida la clave con GET /v1/owners y guarda la cookie cifrada `n4_render`.
 * Workspace: el `ownerId` pedido (si es de la clave), o el primero de tipo "user", o el primero.
 * Responde {ok, workspace:{id,nombre}, workspaces:[{id,nombre,tipo}]} (la UI puede ofrecer cambiar de workspace).
 */
export async function POST(req: Request) {
  return manejar(async () => {
    await requireSesion();
    const cuerpo = await leerCuerpo(req);
    const error = errorApiKey(cuerpo.apiKey);
    if (error) throw new ErrorApi(400, error);
    const apiKey = (cuerpo.apiKey as string).trim();
    if (cuerpo.ownerId !== undefined && cuerpo.ownerId !== null && cuerpo.ownerId !== "" && !validarOwnerId(cuerpo.ownerId)) {
      throw new ErrorApi(400, "El workspace elegido no es válido.");
    }
    const pedido = validarOwnerId(cuerpo.ownerId) ? cuerpo.ownerId : undefined;

    const owners = await listarOwners(apiKey);
    if (owners.length === 0) throw new ErrorApi(400, "Tu clave de Render no tiene acceso a ningún workspace.");
    const elegido = pedido ? owners.find((o) => o.id === pedido) : (owners.find((o) => o.tipo === "user") ?? owners[0]);
    if (!elegido) throw new ErrorApi(400, "Tu clave de Render no tiene acceso a ese workspace.");

    await guardarCookie(COOKIE.render, { apiKey, ownerId: elegido.id, nombre: elegido.nombre } satisfies CookieRender);
    return respuestaOk({
      workspace: { id: elegido.id, nombre: elegido.nombre },
      workspaces: owners.map((o) => ({ id: o.id, nombre: o.nombre, tipo: o.tipo })),
    });
  });
}
