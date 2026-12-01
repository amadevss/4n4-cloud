import { Suspense } from "react";
import { Marca } from "./marca";
import { EstadoSesion } from "./sesion";

export function Encabezado({ conSesion = true }: { conSesion?: boolean }) {
  return (
    <header className="border-b border-renglon bg-hoja/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-5">
        <Marca />
        {conSesion ? (
          <Suspense fallback={<span className="h-9 w-24 rounded-md bg-renglon/60" aria-hidden="true" />}>
            <EstadoSesion />
          </Suspense>
        ) : null}
      </div>
    </header>
  );
}
