import type { Punto } from '@radiografia/dominio/contrato';
import { useEffect, useMemo, useState } from 'react';
import { claveDeConsulta } from '../api/consulta';
import { useInforme } from '../api/use-informe';
import { BuscadorFlotante } from '../componentes/BuscadorFlotante';
import { ChipsDeCategorias } from '../componentes/ChipsDeCategorias';
import { ContenidoDelInforme } from '../componentes/ContenidoDelInforme';
import { HojaDelInforme } from '../componentes/HojaDelInforme';
import { MapaCargable } from '../componentes/MapaCargable';
import { tituloDeDireccion } from '../lib/formato';
import { NOMBRE_DEL_SITIO, usePantalla } from '../lib/use-pantalla';
import { useBarrio } from '../lib/use-barrio';
import { useComercios } from '../lib/use-comercios';
import { useSeleccion } from '../lib/use-seleccion';
import { useTemaEfectivo } from '../lib/use-tema';

/**
 * La pantalla: el mapa de la Ciudad a pantalla completa y, flotando encima, el buscador, los filtros de comercios y el informe.
 * Acá solo se junta todo; cada parte tiene su hook (qué eligió la persona, qué dice la API, qué hay alrededor, en qué barrio
 * cae) y su componente.
 */
export default function Explorador() {
  const seleccion = useSeleccion();
  const tema = useTemaEfectivo();
  const estadoInforme = useInforme(seleccion.consulta, seleccion.radio);
  const { estado, informe } = estadoInforme;

  const lugar: Punto | null = seleccion.punto ?? informe?.centro ?? null;
  const estacion = informe?.indicadores.subte.estaciones[0];
  const claveDelLugar = seleccion.consulta ? claveDeConsulta(seleccion.consulta) : '';
  const comercios = useComercios(claveDelLugar, lugar, seleccion.radioElegido);
  const barrio = useBarrio(lugar);

  const titulo = seleccion.punto ? 'Lugar elegido en el mapa' : informe ? tituloDeDireccion(informe.direccion) : seleccion.direccion;
  usePantalla(seleccion.consulta ? (seleccion.punto ? 'Informe de un lugar del mapa' : titulo) : NOMBRE_DEL_SITIO);

  // En un teléfono el informe es una hoja que se asoma desde abajo: cerrada, deja ver el título y el resumen.
  // `null` es "sin decidir": la hoja sigue sola a lo que pasa (un error, o un enlace que no sirve, trae un botón o un aviso que
  // no puede quedar tapado). Se calcula al dibujar, sin un efecto de por medio, para que no haya un instante con el error tapado.
  const [eleccionDeLaHoja, setEleccionDeLaHoja] = useState<boolean | null>(null);
  const hayAlgoQueAtender = estado === 'error' || seleccion.enlaceInvalido || seleccion.demasiadoLarga;
  const hojaAbierta = eleccionDeLaHoja ?? hayAlgoQueAtender;
  // Otro lugar: la hoja vuelve a asomarse sin tapar el mapa.
  useEffect(() => setEleccionDeLaHoja(null), [claveDelLugar]);

  // El mapa dice qué centro está mostrando; el botón "Elegir el centro del mapa" elige ese.
  const [centroDeLaVista, setCentroDeLaVista] = useState<Punto | null>(null);

  const descripcion = useMemo(
    () =>
      `Mapa de la Ciudad de Buenos Aires${
        lugar ? ` con el lugar elegido, un círculo de ${seleccion.radioElegido} metros${estacion ? ' y la estación de subte más cercana' : ''}` : ''
      }.`,
    [lugar, seleccion.radioElegido, estacion],
  );

  return (
    <main
      id="contenido"
      tabIndex={-1}
      className="relative h-svh overflow-hidden bg-hundido focus:outline-none [--margen-controles:10.5rem] lg:[--margen-controles:0px]"
    >
      <div className="absolute inset-0">
        <MapaCargable
          punto={lugar}
          radioMetros={seleccion.radioElegido}
          estacion={estacion}
          tema={tema}
          origen={seleccion.origen}
          onElegir={seleccion.elegirPunto}
          categoriasActivas={comercios.categoriasActivas}
          onLugares={comercios.alLeer}
          onVerLugar={(elegido) => {
            comercios.verLugar(elegido);
            setEleccionDeLaHoja(true);
          }}
          enfocado={comercios.enfocado}
          onMover={setCentroDeLaVista}
          descripcion={descripcion}
        />
      </div>

      {/* Todo lo que flota sobre el mapa. El contenedor no recibe clics (el mapa sí); cada pieza, sí. */}
      <div className="pointer-events-none absolute inset-0 z-10 grid grid-cols-1 content-start gap-2 p-3 lg:grid-cols-[26rem_minmax(0,1fr)] lg:grid-rows-[auto_minmax(0,1fr)]">
        <BuscadorFlotante
          hayInforme={seleccion.consulta !== null}
          direccion={seleccion.direccion}
          aviso={seleccion.aviso}
          puedeElegirElCentro={centroDeLaVista !== null}
          onBuscar={seleccion.buscarDireccion}
          onElegirElCentro={() => centroDeLaVista && seleccion.elegirPunto(centroDeLaVista)}
        />

        <div className="pointer-events-auto -mx-3 min-w-0 self-start lg:col-start-2 lg:row-start-1 lg:mx-0">
          <ChipsDeCategorias activas={comercios.categoriasActivas} onAlternar={comercios.alternarCategoria} cuenta={comercios.cuenta} />
        </div>

        <HojaDelInforme abierta={hojaAbierta} onAlternar={() => setEleccionDeLaHoja(!hojaAbierta)}>
          <ContenidoDelInforme
            seleccion={seleccion}
            informe={estadoInforme}
            titulo={titulo}
            barrio={barrio}
            comercios={comercios}
            cerrada={!hojaAbierta}
          />
        </HojaDelInforme>
      </div>
    </main>
  );
}
