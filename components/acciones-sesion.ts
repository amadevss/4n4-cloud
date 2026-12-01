"use server";

import { signIn, signOut } from "@/auth";
import { borrarCookie, COOKIE } from "@/lib/servidor/sesion";

export async function entrarConGoogle() {
  await signIn("google", { redirectTo: "/panel" });
}

export async function salir() {
  // Las conexiones (Render, Supabase, claves) viven en cookies del navegador: se borran al salir
  // para que otra persona que entre con Google en la misma computadora no las herede.
  await Promise.all(Object.values(COOKIE).map((nombre) => borrarCookie(nombre)));
  await signOut({ redirectTo: "/" });
}
