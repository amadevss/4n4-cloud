import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { connection } from "next/server";
import { auth } from "@/auth";

export interface UsuarioSesion {
  email: string;
  nombre?: string;
  imagen?: string;
}

/**
 * Lee la sesión (va dentro de <Suspense>) y, si no hay, regresa a la portada.
 * Entrega al hijo los datos mínimos del usuario.
 */
export async function RequiereSesion({ children }: { children: (usuario: UsuarioSesion) => ReactNode }) {
  // Auth.js usa crypto antes de leer cookies: marca el render como de petición.
  await connection();
  const sesion = await auth();
  const u = sesion?.user;
  if (!u?.email) redirect("/");
  return <>{children({ email: u.email, nombre: u.name ?? undefined, imagen: u.image ?? undefined })}</>;
}
