import { alfanumerico, hexAleatorio } from "@/lib/servidor/cripto";
import {
  guardarSecretosSiNoExisten,
  leerSecretos,
  prepararEsquema,
  sobrescribirSecretos,
} from "@/lib/servidor/estado-remoto";
import { ErrorApi, leerCuerpo, manejar, respuestaOk } from "@/lib/servidor/respuestas";
import { borrarCookie, COOKIE, leerCookie, requireSesion, type CookieTmp } from "@/lib/servidor/sesion";
import { cambiarPasswordBd, ejecutarSql, recordarRef, sesionSupabase, validarRef } from "@/lib/servidor/supabase";

/**
 * POST {ref} → crea esquemas n8n y n4, tabla n4.estado y la fila "secretos" (si no existe).
 * Idempotente. Si el proyecto se reutilizó y ya hay "secretos", se conservan.
 * Si no hay "secretos" ni contraseña en n4_tmp (p. ej. proyecto reutilizado de otra instalación o cookie vencida),
 * se asigna una contraseña nueva a la BD vía Management API y se guarda.
 */
export async function POST(req: Request) {
  return manejar(async () => {
    const usuario = await requireSesion();
    const cuerpo = await leerCuerpo(req);
    const ref = cuerpo.ref;
    if (!validarRef(ref)) throw new ErrorApi(400, "Falta el identificador del proyecto de Supabase (ref).");
    const sb = await sesionSupabase();

    await prepararEsquema(sb.accessToken, ref);

    const existentes = await leerSecretos(sb.accessToken, ref);
    let reutilizado = Boolean(existentes);
    if (!existentes) {
      const tmp = await leerCookie<CookieTmp>(COOKIE.tmp);
      const encryptionKey = hexAleatorio(32);
      if (tmp && tmp.ref === ref && tmp.dbPass) {
        await guardarSecretosSiNoExisten(sb.accessToken, ref, { dbPass: tmp.dbPass, encryptionKey });
      } else {
        const dbPass = alfanumerico(32);
        await cambiarPasswordBd(sb.accessToken, ref, dbPass);
        await sobrescribirSecretos(sb.accessToken, ref, { dbPass, encryptionKey });
        reutilizado = false;
      }
    }
    await borrarCookie(COOKIE.tmp);

    // Fila "bootstrap" informativa (no secreta); no sobrescribe si ya existe.
    await ejecutarSql(
      sb.accessToken,
      ref,
      `insert into n4.estado (clave, valor) values ($1, $2::jsonb) on conflict (clave) do nothing`,
      ["bootstrap", JSON.stringify({ creadoEn: new Date().toISOString(), por: usuario.email, version: 1, precargaCompleta: false })],
    );
    await recordarRef(sb, ref);
    return respuestaOk({ ref, secretosReutilizados: reutilizado });
  });
}
