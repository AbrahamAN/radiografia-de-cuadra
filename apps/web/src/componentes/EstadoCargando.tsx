function Esqueleto({ alto = 'h-4', ancho = 'w-full' }: { alto?: string; ancho?: string }) {
  return <span aria-hidden="true" className={`block ${alto} ${ancho} animate-[pulso_1.4s_ease-in-out_infinite] rounded-[4px] bg-hundido`} />;
}

/** Esqueleto de las cuatro tarjetas. El aviso para lectores de pantalla va en una región `aria-live`. */
export function EstadoCargando({ lento = false }: { lento?: boolean }) {
  return (
    <div className="flex flex-col gap-4">
      <p role="status" aria-live="polite" className="m-0 font-medium text-tinta">
        {lento ? 'El servidor está despertando, puede tardar un poco más…' : 'Buscando el informe…'}
      </p>
      <div className="grid gap-4 @2xl:grid-cols-2" aria-hidden="true">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex flex-col gap-3 rounded-tarjeta border border-borde bg-superficie p-5">
            <Esqueleto ancho="w-1/2" />
            <Esqueleto alto="h-12" ancho="w-24" />
            <Esqueleto />
            <Esqueleto ancho="w-4/5" />
          </div>
        ))}
      </div>
    </div>
  );
}
