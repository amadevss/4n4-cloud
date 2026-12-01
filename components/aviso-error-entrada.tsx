"use client";

import { useSearchParams } from "next/navigation";

const MENSAJES: Record<string, string> = {
  AccessDenied: "Esta cuenta de Google no tiene acceso a 4n4 Cloud. Entra con el correo que te registraron o pide acceso a tu instructor.",
  Configuration: "El inicio de sesión no está configurado correctamente. Avísale a tu instructor.",
  Verification: "El enlace para entrar ya venció. Inténtalo de nuevo.",
};

/** Muestra el motivo cuando Auth.js regresa a "/?error=…". Va dentro de <Suspense>. */
export function AvisoErrorEntrada() {
  const error = useSearchParams().get("error");
  if (!error) return null;
  return (
    <p role="alert" className="mb-6 rounded-lg border border-margen/40 bg-margen-claro px-4 py-3 font-semibold">
      {MENSAJES[error] ?? "No se pudo iniciar sesión con Google. Inténtalo de nuevo."}
    </p>
  );
}
