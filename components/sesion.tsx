import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { auth } from "@/auth";
import { entrarConGoogle, salir } from "./acciones-sesion";

function LogoGoogle() {
  return (
    <svg aria-hidden="true" viewBox="0 0 48 48" className="size-5 shrink-0">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

export function BotonEntrar({ grande = false }: { grande?: boolean }) {
  return (
    <form action={entrarConGoogle}>
      <button type="submit" className={`boton boton-primario ${grande ? "px-6 text-lg" : ""}`}>
        <span className="flex size-7 items-center justify-center rounded-full bg-white">
          <LogoGoogle />
        </span>
        Entrar con Google
      </button>
    </form>
  );
}

export function BotonSalir() {
  return (
    <form action={salir}>
      <button type="submit" className="boton boton-texto text-sm">
        Salir
      </button>
    </form>
  );
}

/** Lee la sesión: va SIEMPRE dentro de <Suspense>. */
export async function EstadoSesion() {
  // Auth.js usa crypto antes de leer cookies: marca el render como de petición.
  await connection();
  const sesion = await auth();
  const usuario = sesion?.user;
  if (!usuario) return <BotonEntrar />;
  return (
    <div className="flex items-center gap-2">
      <Link href="/panel" className="flex items-center gap-2 rounded-md px-1 text-sm font-semibold hover:underline">
        {usuario.image ? (
          <Image src={usuario.image} alt="" width={28} height={28} className="size-7 rounded-full" unoptimized />
        ) : null}
        <span className="hidden sm:inline">Mi panel</span>
      </Link>
      <BotonSalir />
    </div>
  );
}

/** CTA principal de la portada según la sesión. */
export async function CtaPortada() {
  // Auth.js usa crypto antes de leer cookies: marca el render como de petición.
  await connection();
  const sesion = await auth();
  if (!sesion?.user) return <BotonEntrar grande />;
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Link href="/panel" className="boton boton-primario px-6 text-lg">
        Ir a mi panel
      </Link>
      <span className="text-sm text-tinta-suave">Entraste como {sesion.user.email}</span>
    </div>
  );
}
