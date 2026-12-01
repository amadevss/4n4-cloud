import type { Metadata } from "next";
import { Suspense } from "react";
import { Encabezado } from "@/components/encabezado";
import { Pie } from "@/components/pie";
import { RequiereSesion } from "@/components/requiere-sesion";
import { Panel } from "@/components/panel/panel";
import { Cargando } from "@/components/ui";

export const metadata: Metadata = { title: "Mi panel" };

export default function PaginaPanel() {
  return (
    <>
      <Encabezado />
      <main id="contenido" className="flex-1">
        <Suspense
          fallback={
            <div className="mx-auto max-w-6xl px-5 py-10">
              <Cargando texto="Abriendo tu panel…" />
            </div>
          }
        >
          <RequiereSesion>{(usuario) => <Panel usuario={usuario} />}</RequiereSesion>
        </Suspense>
      </main>
      <Pie />
    </>
  );
}
