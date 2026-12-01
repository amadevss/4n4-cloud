import NextAuth from "next-auth";
import Google from "next-auth/providers/google";

/**
 * Auth.js v5 — login con Google, sesión en cookie JWT (sin base de datos).
 * Variables: AUTH_SECRET, AUTH_GOOGLE_ID, AUTH_GOOGLE_SECRET (Auth.js las lee solas).
 * Lista blanca opcional: N4_CORREOS_PERMITIDOS = "ana@x.com, @empresa.com" (vacío = cualquiera).
 */

function correoPermitido(email: string): boolean {
  const lista = (process.env.N4_CORREOS_PERMITIDOS ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  if (lista.length === 0) return true;
  const correo = email.trim().toLowerCase();
  const dominio = correo.slice(correo.lastIndexOf("@"));
  return lista.some((regla) => (regla.startsWith("@") ? regla === dominio : regla === correo));
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [Google],
  session: { strategy: "jwt" },
  // Errores (p. ej. AccessDenied por la lista blanca) regresan a "/?error=AccessDenied".
  pages: { signIn: "/", error: "/" },
  trustHost: true,
  callbacks: {
    signIn({ account, profile, user }) {
      if (account?.provider !== "google") return false;
      const email = profile?.email ?? user?.email;
      if (!email) return false;
      if (profile && profile.email_verified === false) return false;
      return correoPermitido(email);
    },
  },
});
