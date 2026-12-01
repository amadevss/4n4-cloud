import type { Metadata } from "next";
import { Suspense } from "react";
import { RequiereSesion } from "@/components/requiere-sesion";
import { VisorN8n } from "@/components/n8n/visor";

export const metadata: Metadata = { title: "Mi n8n" };

export default function PaginaN8n() {
  return (
    <main id="contenido" className="flex h-dvh flex-col">
      <Suspense fallback={<div className="h-12 border-b border-renglon bg-hoja" aria-hidden="true" />}>
        <RequiereSesion>{() => <VisorN8n />}</RequiereSesion>
      </Suspense>
    </main>
  );
}
