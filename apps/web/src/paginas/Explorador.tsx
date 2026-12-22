import type { Punto } from '@radiografia/dominio/contrato';
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ErrorDeApi } from '../api/cliente';
import { useInforme } from '../api/use-informe';
import { ListaDeAdvertencias } from '../componentes/Advertencia';
import { CampoDireccion } from '../componentes/CampoDireccion';
import { EstadoCargando } from '../componentes/EstadoCargando';
import { EstadoError } from '../componentes/EstadoError';
import { MapaCargable } from '../componentes/MapaCargable';
import { SelectorRadio } from '../componentes/SelectorRadio';
import { anio, Tarjetas } from '../componentes/TarjetasDelInforme';
import contorno from '../contorno/caba.json';
import { EJEMPLOS, ENLACE_AL_INFORME } from '../ejemplos';
import { tituloDeDireccion } from '../lib/formato';
import { puntoEnPoligonos } from '../lib/geo';
import { MAXIMO_DIRECCION_URL, radioDeUrl } from '../lib/url';
import { NOMBRE_DEL_SITIO, usePantalla } from '../lib/use-pantalla';
import { useTemaEfectivo } from '../lib/use-tema';

export const ESPERA_RADIO_MS = 300;
export const DECIMALES_DEL_PUNTO = 5;

const COORDENADA = /^-?\d{1,3}(\.\d{1,12})?$/;
const POLIGONOS = contorno.geometry.coordinates as unknown as number[][][][];

const redondear = (n: number): number => Number(n.toFixed(DECIMALES_DEL_PUNTO));

/** Un punto de la URL: los dos números tienen que ser decimales simples. Si no, se ignora (no se muestra el informe de otro lado). */
export function puntoDeUrl(lat: string | null, lon: string | null): Punto | null {
  if (lat === null || lon === null || !COORDENADA.test(lat) || !COORDENADA.test(lon)) return null;
  return { lat: Number(lat), lon: Number(lon) };
}

/** Los clics se redondean a 5 decimales (~1 m): la URL es corta y dos clics casi iguales comparten el informe en la caché. */
export const redondearPunto = (p: Punto): Punto => ({ lat: redondear(p.lat), lon: redondear(p.lon) });

export const estaEnLaCiudad = (p: Punto): boolean => puntoEnPoligonos(p, POLIGONOS);

const coordenadasEnTexto = (p: Punto): string => `${p.lat.toFixed(5)}, ${p.lon.toFixed(5)}`;

export default function Explorador() {
  const [params, setParams] = useSearchParams();
  const escrita = (params.get('direccion') ?? '').trim().replace(/\s+/g, ' ');
  const puntoUrl = puntoDeUrl(params.get('lat'), params.get('lon'));
  const [aviso, setAviso] = useState<string | null>(null);
  // Cómo se eligió el lugar: una búsqueda encuadra el círculo; un clic no mueve el mapa más de lo necesario.
  const [origen, setOrigen] = useState<'busqueda' | 'mapa'>('busqueda');

  // Más de 200 caracteres no se recorta (se mostraría el informe de otra dirección): se avisa y no se pide nada.
  const demasiadoLarga = puntoUrl === null && escrita.length > MAXIMO_DIRECCION_URL;
  const direccion = puntoUrl !== null || demasiadoLarga ? '' : escrita;
  const hayLugarEnLaUrl = params.has('lat') || params.has('lon');
  const enlaceInvalido = hayLugarEnLaUrl && puntoUrl === null && direccion === '';
  const { radio, valido } = radioDeUrl(params.get('radio'));
  const [radioElegido, setRadioElegido] = useState(radio);
  const tema = useTemaEfectivo();
  const consulta: string | Punto = puntoUrl ?? direccion;
  const hayConsulta = puntoUrl !== null || direccion !== '';

  /** Los parámetros del lugar actual con otro radio (o el mismo): la URL manda y se puede compartir. */
  const paramsDe = (r: number): Record<string, string> =>
    puntoUrl ? { lat: String(puntoUrl.lat), lon: String(puntoUrl.lon), radio: String(r) } : { direccion, radio: String(r) };

  // La URL manda: si cambia (atrás, adelante, enlace), el selector la sigue.
  useEffect(() => setRadioElegido(radio), [radio]);

  // Un radio inválido en la URL se corrige con `replace`, para que "atrás" no vuelva a una URL inválida.
  useEffect(() => {
    if (!valido && hayConsulta) setParams(paramsDe(radio), { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valido, hayConsulta, direccion, puntoUrl?.lat, puntoUrl?.lon, radio, setParams]);

  // Cada cambio de radio espera 300 ms antes de pedir: cuenta contra el límite de uso aunque la API responda desde caché.
  useEffect(() => {
    if (radioElegido === radio || !hayConsulta) return;
    const espera = setTimeout(() => setParams(paramsDe(radioElegido)), ESPERA_RADIO_MS);
    return () => clearTimeout(espera);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [radioElegido, radio, hayConsulta, direccion, puntoUrl?.lat, puntoUrl?.lon, setParams]);

  const { estado, informe, error, lento, reintentar } = useInforme(consulta, radio);
  const titulo = puntoUrl ? 'Lugar elegido en el mapa' : informe ? tituloDeDireccion(informe.direccion) : direccion;
  usePantalla(hayConsulta ? (puntoUrl ? 'Informe de un lugar del mapa' : titulo) : NOMBRE_DEL_SITIO);

  function buscarDireccion(texto: string): void {
    setAviso(null);
    setOrigen('busqueda');
    setParams({ direccion: texto, radio: String(radioElegido) });
  }

  function elegirPunto(crudo: Punto): void {
    const p = redondearPunto(crudo);
    if (!estaEnLaCiudad(p)) {
      // No se le pregunta a la API: el contorno ya lo dice y así no se gasta uno de los 20 pedidos por minuto.
      setAviso('Ese lugar está fuera de la Ciudad de Buenos Aires. Elegí uno adentro del contorno.');
      return;
    }
    setAviso(null);
    setOrigen('mapa');
    setParams({ lat: String(p.lat), lon: String(p.lon), radio: String(radioElegido) });
  }

  const estacion = informe?.indicadores.subte.estaciones[0];
  const lugar: Punto | null = puntoUrl ?? informe?.centro ?? null;
  const descripcion = useMemo(
    () =>
      `Mapa de la Ciudad de Buenos Aires${
        lugar ? ` con el lugar elegido, un círculo de ${radioElegido} metros${estacion ? ' y la estación de subte más cercana' : ''}` : ''
      }.`,
    [lugar, radioElegido, estacion],
  );

  const cargando = estado === 'cargando';
  const pendiente = cargando || radioElegido !== radio;

  return (
    <main
      id="contenido"
      tabIndex={-1}
      className="grid focus:outline-none lg:h-[calc(100svh-4.3rem)] lg:grid-cols-[minmax(24rem,30rem)_minmax(0,1fr)] lg:grid-rows-[auto_minmax(0,1fr)]"
    >
      <section aria-labelledby="buscar" className="flex flex-col gap-3 border-b border-borde bg-superficie p-4 lg:col-start-1 lg:row-start-1">
        {hayConsulta ? (
          <p id="buscar" className="m-0 text-sm font-semibold text-atenuado">
            {NOMBRE_DEL_SITIO}
          </p>
        ) : (
          <h1 id="buscar" className="m-0 text-2xl font-semibold tracking-tight text-tinta sm:text-3xl">
            {NOMBRE_DEL_SITIO}
          </h1>
        )}
        <CampoDireccion valorInicial={direccion} onEnviar={buscarDireccion} />
        {aviso && (
          <p role="status" className="m-0 rounded-control border border-borde-ui bg-hundido px-3 py-2 text-sm text-tinta">
            {aviso}
          </p>
        )}
        {hayConsulta && (
          <a href="#informe" className="text-sm font-semibold lg:hidden">
            Ir al informe ↓
          </a>
        )}
      </section>

      <div className="relative h-[60svh] min-h-80 border-b border-borde lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:h-auto lg:border-b-0 lg:border-l">
        <MapaCargable
          punto={lugar}
          radioMetros={radioElegido}
          estacion={estacion}
          tema={tema}
          origen={origen}
          onElegir={elegirPunto}
          descripcion={descripcion}
        />
      </div>

      <section id="informe" aria-label="Informe" className="flex flex-col gap-6 p-4 lg:col-start-1 lg:row-start-2 lg:overflow-y-auto">
        {/* Región en vivo que ya existe cuando llega el informe: así el cambio se anuncia a lectores de pantalla. */}
        <p aria-live="polite" className="sr-only">
          {estado === 'listo' && informe && hayConsulta ? `Informe listo para ${titulo}` : ''}
        </p>

        {enlaceInvalido && (
          <div role="alert" className="rounded-tarjeta border border-borde-ui bg-superficie p-4 text-base text-tinta">
            El enlace tiene un lugar que no es válido. Buscá una dirección o tocá el mapa.
          </div>
        )}

        {demasiadoLarga && <EstadoError error={new ErrorDeApi('PARAMETRO_INVALIDO')} onReintentar={() => undefined} />}

        {!hayConsulta && !demasiadoLarga && <Introduccion />}

        {hayConsulta && (
          <>
            <header className="flex flex-col gap-1">
              <p className="m-0 text-sm font-medium text-atenuado">{puntoUrl ? 'Informe de un lugar del mapa' : 'Informe de la dirección'}</p>
              <h1 className="m-0 text-2xl font-semibold tracking-tight text-tinta" title={informe?.direccion}>
                {titulo}
              </h1>
              <p className="m-0 text-base text-atenuado">
                {puntoUrl ? `${coordenadasEnTexto(puntoUrl)} · ` : ''}Radio de {radioElegido} metros
                {informe ? ` · hechos y reclamos de ${anio(informe.ventana.desde)}` : ''}
              </p>
            </header>

            <SelectorRadio valor={radioElegido} onCambiar={setRadioElegido} />

            {estado === 'error' && error && <EstadoError error={error} onReintentar={reintentar} />}
            {cargando && !informe && <EstadoCargando lento={lento} />}
            {cargando && informe && lento && (
              <p role="status" className="m-0 text-sm text-atenuado">
                El servidor está despertando, puede tardar un poco más…
              </p>
            )}

            {informe && estado !== 'error' && (
              <div aria-busy={pendiente} className={`flex flex-col gap-6 transition-opacity ${pendiente ? 'opacity-60' : ''}`}>
                <ListaDeAdvertencias codigos={informe.advertencias} />
                <Tarjetas informe={informe} />
                <p className="m-0 text-xs text-atenuado">{informe.atribucion}</p>
              </div>
            )}

            <Link to="/" className="self-start text-sm font-semibold">
              Volver a ver toda la Ciudad
            </Link>
          </>
        )}
      </section>
    </main>
  );
}

function Introduccion() {
  return (
    <>
      <section className="flex flex-col gap-3">
        <p className="m-0 text-lg text-atenuado">
          Antes de alquilar o comprar en la Ciudad de Buenos Aires, tocá el mapa o buscá una dirección y mirá en un solo informe los
          delitos registrados, los reclamos por ruido, las zonas de anegamiento y el subte más cercano. Cada número trae su fuente y sus
          límites.
        </p>
        <p className="m-0 text-base text-tinta">
          Son <strong>conteos de datos abiertos</strong>. No son una calificación de seguridad ni de la calidad de una zona.
        </p>
      </section>
      <section aria-labelledby="ejemplos" className="flex flex-col gap-3">
        <h2 id="ejemplos" className="m-0 text-lg font-semibold text-tinta">
          O probá con un ejemplo
        </h2>
        <ul className="m-0 grid list-none gap-2 p-0">
          {EJEMPLOS.map((e) => (
            <li key={e.direccion}>
              <Link
                to={ENLACE_AL_INFORME(e.direccion)}
                className="flex min-h-11 flex-col gap-0.5 rounded-tarjeta border border-borde-ui bg-superficie p-3 text-tinta no-underline hover:bg-hundido"
              >
                <span className="font-semibold text-acento">{e.direccion}</span>
                <span className="text-sm text-atenuado">{e.muestra}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
