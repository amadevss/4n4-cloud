import type { ProveedorClave } from "@/lib/tipos";
import { SECRETO_HF_POR_PROVEEDOR } from "@/lib/tipos";
import { agregarSecreto, borrarSecreto, existeSpace, sesionHf } from "@/lib/servidor/hf";
import { resolverSpaceId } from "@/lib/servidor/instancia";
import { ErrorApi, leerCuerpo, manejar, respuestaOk } from "@/lib/servidor/respuestas";
import { COOKIE, guardarCookie, leerCookie, requireSesion, type CookieClaves } from "@/lib/servidor/sesion";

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
 * POST {openai?, anthropic?, gemini?} → valor no vacío: guarda en cookie y como secreto del Space;
 * cadena vacía: elimina. Si aún no hay Space (o HF no está conectado) solo se guarda en la cookie
 * y se aplicará al instalar. Responde {ok, configuradas, aplicadasEnSpace}.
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
    if (cambios.length === 0) return respuestaOk({ configuradas: configuradas(actuales), aplicadasEnSpace: false });

    for (const [p, v] of cambios) {
      if (v) actuales[p] = v;
      else delete actuales[p];
    }

    let aplicadasEnSpace = false;
    let hf: Awaited<ReturnType<typeof sesionHf>> | null = null;
    try {
      hf = await sesionHf();
    } catch (e) {
      if (!(e instanceof ErrorApi) || e.codigo !== "hf_no_conectado") throw e;
    }
    if (hf) {
      const spaceId = resolverSpaceId(hf);
      if (await existeSpace(hf.accessToken, spaceId)) {
        await Promise.all(
          cambios.map(([p, v]) =>
            v
              ? agregarSecreto(hf.accessToken, spaceId, SECRETO_HF_POR_PROVEEDOR[p], v)
              : borrarSecreto(hf.accessToken, spaceId, SECRETO_HF_POR_PROVEEDOR[p]),
          ),
        );
        aplicadasEnSpace = true;
      }
    }
    await guardarCookie(COOKIE.claves, actuales);
    return respuestaOk({ configuradas: configuradas(actuales), aplicadasEnSpace });
  });
}
