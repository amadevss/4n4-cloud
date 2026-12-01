import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Encabezado } from "@/components/encabezado";
import { Pie } from "@/components/pie";
import { RequiereSesion } from "@/components/requiere-sesion";
import { Asistente } from "@/components/instalar/asistente";
import { Cargando } from "@/components/ui";

export const metadata: Metadata = { title: "Instalar mi n8n" };

export default function PaginaInstalar() {
  return (
    <>
      <Encabezado />
      <main id="contenido" className="mx-auto w-full max-w-6xl flex-1 px-5 py-10">
        <Link href="/panel" className="text-sm font-semibold text-libro-oscuro underline underline-offset-2">
          Volver a mi panel
        </Link>
        <h1 className="mt-3 text-4xl font-extrabold">Instalar mi n8n</h1>
        <p className="mt-2 mb-8 max-w-2xl text-lg text-tinta-suave">
          Elige tu contraseña y 4n4 hará el resto en tus cuentas. Te explicamos cada paso mientras sucede.
        </p>
        <Suspense fallback={<Cargando />}>
          <RequiereSesion>{(u) => <Asistente email={u.email} />}</RequiereSesion>
        </Suspense>
      </main>
      <Pie />
    </>
  );
}
