import type { Punto } from '@radiografia/dominio/contrato';
import { useCallback, useEffect, useState } from 'react';
import { CATEGORIAS_POR_DEFECTO, type IdCategoria } from './categorias';
import { contarPorCategoria, type Lugar } from './lugares';

/** Los lugares que el mapa leyó, junto con para qué lugar y radio los leyó: si no coincide con el actual, no se usan. */
interface LugaresLeidos {
  para: string | null;
  lista: Lugar[] | null;
}

/**
 * Qué comercios y servicios se ven, cuáles hay alrededor y cuál se está mirando. El mapa avisa lo que leyó (`alLeer`) y este
 * hook decide si todavía vale: si cambió el lugar o el radio, la lectura quedó vieja y no se muestra.
 */
export function useComercios(claveDelLugar: string, lugar: Punto | null, radioMetros: number) {
  const [categoriasActivas, setCategoriasActivas] = useState<IdCategoria[]>([...CATEGORIAS_POR_DEFECTO]);
  const [leidos, setLeidos] = useState<LugaresLeidos>({ para: null, lista: null });
  const [enfocado, setEnfocado] = useState<Lugar | null>(null);
  const [categoriaAbierta, setCategoriaAbierta] = useState<IdCategoria | null>(null);

  // Otro lugar: se vuelve a empezar con lo que se había marcado de la zona anterior.
  useEffect(() => {
    setEnfocado(null);
    setCategoriaAbierta(null);
  }, [claveDelLugar]);

  const alLeer = useCallback((lista: Lugar[] | null, para: string | null) => setLeidos({ para, lista }), []);

  const claveLeidos = lugar ? `${lugar.lat},${lugar.lon},${radioMetros}` : null;
  const lugares = leidos.para !== null && leidos.para === claveLeidos ? leidos.lista : null;

  return {
    categoriasActivas,
    alternarCategoria: (id: IdCategoria) =>
      setCategoriasActivas((actuales) => (actuales.includes(id) ? actuales.filter((c) => c !== id) : [...actuales, id])),
    lugares,
    /** Cuántos hay de cada categoría, o `null` si todavía no se sabe. */
    cuenta: lugares ? contarPorCategoria(lugares) : null,
    alLeer,
    enfocado,
    enfocar: setEnfocado,
    categoriaAbierta,
    abrirCategoria: setCategoriaAbierta,
    /** Se tocó un pin del mapa: se lo marca y se abre su categoría en la lista. */
    verLugar(elegido: Lugar) {
      setEnfocado(elegido);
      setCategoriaAbierta(elegido.categoria);
    },
  };
}

export type Comercios = ReturnType<typeof useComercios>;
