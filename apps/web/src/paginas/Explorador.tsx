import type { Informe, Punto } from '@radiografia/dominio/contrato';
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ErrorDeApi } from '../api/cliente';
import { useInforme } from '../api/use-informe';
import { ListaDeAdvertencias } from '../componentes/Advertencia';
import { AlquileresEnLaZona } from '../componentes/AlquileresEnLaZona';
import { CampoDireccion } from '../componentes/CampoDireccion';
import { ChipsDeCategorias } from '../componentes/ChipsDeCategorias';
import { EstadoCargando } from '../componentes/EstadoCargando';
import { EstadoError } from '../componentes/EstadoError';
import { IconoMira } from '../componentes/Iconos';
import { MapaCargable } from '../componentes/MapaCargable';
import { QueHayAlrededor } from '../componentes/QueHayAlrededor';
import { SelectorDeTema } from '../componentes/SelectorDeTema';
import { SelectorRadio } from '../componentes/SelectorRadio';
import { anio, Tarjetas } from '../componentes/TarjetasDelInforme';
import contorno from '../contorno/caba.json';
import { EJEMPLOS, ENLACE_AL_INFORME } from '../ejemplos';
import { barrioDe, type Barrio } from '../lib/barrios';
import { CATEGORIAS_POR_DEFECTO, type IdCategoria } from '../lib/categorias';
import { formatoNumero, tituloDeDireccion } from '../lib/formato';
import { puntoEnPoligonos } from '../lib/geo';
import { contarPorCategoria, type Lugar } from '../lib/lugares';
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

/** Los lugares que el mapa leyó, junto con para qué lugar y radio los leyó: si no coincide con el actual, no se usan. */
interface LugaresLeidos {
  para: string | null;
  lista: Lugar[] | null;
}

export default function Explorador() {
  const [params, setParams] = useSearchParams();
  const escrita = (params.get('direccion') ?? '').trim().replace(/\s+/g, ' ');
  const puntoUrl = puntoDeUrl(params.get('lat'), params.get('lon'));
  const [aviso, setAviso] = useState<string | null>(null);
  // Cómo se eligió el lugar: una búsqueda encuadra el círculo; un clic no mueve el mapa más de lo necesario.
  const [origen, setOrigen] = useState<'busqueda' | 'mapa'>('busqueda');
  const [categoriasActivas, setCategoriasActivas] = useState<IdCategoria[]>([...CATEGORIAS_POR_DEFECTO]);
  const [leidos, setLeidos] = useState<LugaresLeidos>({ para: null, lista: null });
  const [enfocado, setEnfocado] = useState<Lugar | null>(null);
  const [categoriaAbierta, setCategoriaAbierta] = useState<IdCategoria | null>(null);
  const [centroDeLaVista, setCentroDeLaVista] = useState<Punto | null>(null);
  // En un teléfono el informe es una hoja que se asoma desde abajo: cerrada deja ver el título y el resumen.
  const [hojaAbierta, setHojaAbierta] = useState(false);
  // Los barrios se bajan recién cuando hay un lugar elegido (36 kB): sin ellos los botones de alquiler van a toda la Ciudad.
  const [barrios, setBarrios] = useState<Barrio[] | null>(null);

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

  // Otro lugar: se vuelve a empezar con lo que se había marcado de la zona anterior y la hoja vuelve a asomarse.
  const claveDelLugar = puntoUrl ? `${puntoUrl.lat},${puntoUrl.lon}` : direccion;
  useEffect(() => {
    setEnfocado(null);
    setCategoriaAbierta(null);
    setHojaAbierta(false);
  }, [claveDelLugar]);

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

  function alternarCategoria(id: IdCategoria): void {
    setCategoriasActivas((actuales) => (actuales.includes(id) ? actuales.filter((c) => c !== id) : [...actuales, id]));
  }

  function verLugar(elegido: Lugar): void {
    setEnfocado(elegido);
    setCategoriaAbierta(elegido.categoria);
    setHojaAbierta(true);
  }

  const estacion = informe?.indicadores.subte.estaciones[0];
  const lugar: Punto | null = puntoUrl ?? informe?.centro ?? null;
  const claveLeidos = lugar ? `${lugar.lat},${lugar.lon},${radioElegido}` : null;
  const hayLugar = lugar !== null;
  useEffect(() => {
    if (!hayLugar || barrios !== null) return;
    let cancelado = false;
    import('../contorno/barrios.json').then(
      (m) => !cancelado && setBarrios(m.default as unknown as Barrio[]),
      () => !cancelado && setBarrios([]),
    );
    return () => {
      cancelado = true;
    };
  }, [hayLugar, barrios]);
  // undefined: todavía no se sabe; null: no cae en ningún barrio.
  const barrio = lugar && barrios ? (barrioDe(lugar, barrios)?.nombre ?? null) : undefined;
  const lugares = leidos.para !== null && leidos.para === claveLeidos ? leidos.lista : null;
  const cuenta = lugares ? contarPorCategoria(lugares) : null;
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
      className="relative h-svh overflow-hidden bg-hundido focus:outline-none [--margen-controles:10.5rem] lg:[--margen-controles:0px]"
    >
      <div className="absolute inset-0">
        <MapaCargable
          punto={lugar}
          radioMetros={radioElegido}
          estacion={estacion}
          tema={tema}
          origen={origen}
          onElegir={elegirPunto}
          categoriasActivas={categoriasActivas}
          onLugares={(lista, para) => setLeidos({ para, lista })}
          onVerLugar={verLugar}
          enfocado={enfocado}
          onMover={setCentroDeLaVista}
          descripcion={descripcion}
        />
      </div>

      {/* Todo lo que flota sobre el mapa. El contenedor no recibe clics (el mapa sí); cada pieza, sí. */}
      <div className="pointer-events-none absolute inset-0 z-10 grid grid-cols-1 content-start gap-2 p-3 lg:grid-cols-[26rem_minmax(0,1fr)] lg:grid-rows-[auto_minmax(0,1fr)]">
        <section
          aria-labelledby="buscar"
          className="pointer-events-auto flex flex-col gap-2 rounded-panel bg-superficie p-3 shadow-flotante lg:col-start-1 lg:row-start-1"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2">
              <img src="/favicon.svg" alt="" width="28" height="28" className="shrink-0" />
              {hayConsulta ? (
                <p id="buscar" className="m-0 truncate text-base font-semibold text-tinta">
                  {NOMBRE_DEL_SITIO}
                </p>
              ) : (
                <h1 id="buscar" className="m-0 truncate text-lg font-semibold tracking-tight text-tinta">
                  {NOMBRE_DEL_SITIO}
                </h1>
              )}
            </div>
            <SelectorDeTema compacto />
          </div>
          <CampoDireccion valorInicial={direccion} onEnviar={buscarDireccion} />
          {aviso && (
            <p role="status" className="m-0 rounded-control border border-borde-ui bg-hundido px-3 py-2 text-sm text-tinta">
              {aviso}
            </p>
          )}
          <button
            type="button"
            disabled={centroDeLaVista === null}
            onClick={() => centroDeLaVista && elegirPunto(centroDeLaVista)}
            className="inline-flex min-h-11 items-center gap-2 self-start rounded-full px-3 text-sm font-semibold text-acento hover:bg-acento-suave disabled:opacity-60"
          >
            <IconoMira />
            Elegir el centro del mapa
          </button>
        </section>

        <div className="pointer-events-auto -mx-3 min-w-0 self-start lg:col-start-2 lg:row-start-1 lg:mx-0">
          <ChipsDeCategorias activas={categoriasActivas} onAlternar={alternarCategoria} cuenta={cuenta} />
        </div>

        <section
          id="informe"
          aria-label="Informe"
          className={`pointer-events-auto absolute inset-x-0 bottom-0 z-20 flex flex-col overflow-hidden rounded-t-panel bg-superficie shadow-flotante @container lg:static lg:col-start-1 lg:row-start-2 lg:h-auto lg:max-h-full lg:self-start lg:overflow-y-auto lg:rounded-panel ${
            hojaAbierta ? 'max-h-[82svh] overflow-y-auto' : 'h-[10.5rem]'
          }`}
        >
          <button
            type="button"
            aria-expanded={hojaAbierta}
            aria-controls="contenido-del-informe"
            onClick={() => setHojaAbierta((a) => !a)}
            className="sticky top-0 z-10 flex min-h-11 w-full shrink-0 items-center justify-center bg-superficie lg:hidden"
          >
            <span aria-hidden="true" className="h-1.5 w-10 rounded-full bg-borde-ui" />
            <span className="sr-only">{hojaAbierta ? 'Achicar el informe' : 'Ampliar el informe'}</span>
          </button>

          <div id="contenido-del-informe" className="flex flex-col gap-5 px-4 pb-5 pt-1 lg:p-4">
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

            {!hayConsulta && !demasiadoLarga && !enlaceInvalido && <Introduccion />}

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
                  {informe && estado !== 'error' && <Resumen informe={informe} />}
                </header>

                {barrio !== undefined && <AlquileresEnLaZona barrio={barrio} />}

                <SelectorRadio valor={radioElegido} onCambiar={setRadioElegido} />

                {estado === 'error' && error && <EstadoError error={error} onReintentar={reintentar} />}
                {cargando && !informe && <EstadoCargando lento={lento} />}
                {cargando && informe && lento && (
                  <p role="status" className="m-0 text-sm text-atenuado">
                    El servidor está despertando, puede tardar un poco más…
                  </p>
                )}

                {informe && estado !== 'error' && (
                  <div aria-busy={pendiente} className={`flex flex-col gap-5 transition-opacity ${pendiente ? 'opacity-60' : ''}`}>
                    <ListaDeAdvertencias codigos={informe.advertencias} />
                    <Tarjetas informe={informe} />
                    <p className="m-0 text-xs text-atenuado">{informe.atribucion}</p>
                  </div>
                )}

                <QueHayAlrededor
                  lugares={lugares}
                  radioMetros={radioElegido}
                  abierta={categoriaAbierta}
                  onAbrir={setCategoriaAbierta}
                  enfocado={enfocado}
                  onEnfocar={setEnfocado}
                />

                <Link to="/" className="self-start text-sm font-semibold">
                  Volver a ver toda la Ciudad
                </Link>
              </>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}

/** Tres cifras para ver de un vistazo, también con la hoja cerrada en el teléfono. Son los mismos números de las tarjetas. */
function Resumen({ informe }: { informe: Informe }) {
  const { delitos, ruido, subte } = informe.indicadores;
  const estacion = subte.estaciones[0];
  const datos = [
    `${formatoNumero(delitos.conteo.total)} hechos`,
    `${formatoNumero(ruido.conteo.total)} reclamos por ruido`,
    estacion ? `Subte a ${formatoNumero(Math.round(estacion.distanciaMetros))} m` : null,
  ].filter((d): d is string => d !== null);
  return (
    <ul aria-label="Resumen" className="m-0 mt-1 flex list-none flex-wrap gap-1.5 p-0">
      {datos.map((d) => (
        <li key={d} className="rounded-full bg-acento-suave px-2.5 py-1 text-sm font-semibold text-tinta">
          {d}
        </li>
      ))}
    </ul>
  );
}

function Introduccion() {
  return (
    <>
      <section className="flex flex-col gap-3">
        <p className="m-0 text-base text-atenuado">
          Antes de alquilar o comprar en la Ciudad de Buenos Aires, tocá el mapa o buscá una dirección y mirá en un solo informe los
          delitos registrados, los reclamos por ruido, las zonas de anegamiento y el subte más cercano, y qué comercios hay alrededor.
          Cada número trae su fuente y sus límites.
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
