import type { Informe } from '@radiografia/dominio/contrato';
import { Link } from 'react-router-dom';
import { ErrorDeApi } from '../api/cliente';
import type { EstadoInforme } from '../api/use-informe';
import { EJEMPLOS, ENLACE_AL_INFORME } from '../ejemplos';
import { formatoNumero } from '../lib/formato';
import { coordenadasEnTexto } from '../lib/lugar-elegido';
import type { Seleccion } from '../lib/use-seleccion';
import type { Comercios } from '../lib/use-comercios';
import { ListaDeAdvertencias } from './Advertencia';
import { AlquileresEnLaZona } from './AlquileresEnLaZona';
import { EstadoCargando } from './EstadoCargando';
import { EstadoError } from './EstadoError';
import { QueHayAlrededor } from './QueHayAlrededor';
import { SelectorRadio } from './SelectorRadio';
import { anio, Tarjetas } from './TarjetasDelInforme';

export interface ContenidoDelInformeProps {
  seleccion: Seleccion;
  informe: EstadoInforme;
  /** El título que se muestra (la dirección en formato de título, o "Lugar elegido en el mapa"). */
  titulo: string;
  /** `undefined`: todavía no se sabe; `null`: ningún barrio. */
  barrio: string | null | undefined;
  comercios: Comercios;
  /**
   * En un teléfono con la hoja cerrada, lo que queda debajo del título y el resumen está tapado: se lo saca también del
   * orden de tabulación y de los lectores de pantalla (`invisible`), para que no se pueda enfocar algo que no se ve.
   * En pantalla ancha no hay hoja y siempre se ve.
   */
  cerrada: boolean;
}

/** Lo de adentro del informe, en el orden en que importa: qué pasó en la zona primero, y lo que hay alrededor después. */
export function ContenidoDelInforme({ seleccion, informe: estadoInforme, titulo, barrio, comercios, cerrada }: ContenidoDelInformeProps) {
  const { estado, informe, error, lento, reintentar } = estadoInforme;
  const { consulta, punto, enlaceInvalido, demasiadoLarga, radio, radioElegido } = seleccion;
  const tapado = cerrada ? 'max-lg:invisible' : '';
  const cargando = estado === 'cargando';
  const pendiente = cargando || radioElegido !== radio;

  return (
    <>
      {/* Región en vivo que ya existe cuando llega el informe: así el cambio se anuncia a lectores de pantalla. */}
      <p aria-live="polite" className="sr-only">
        {estado === 'listo' && informe && consulta ? `Informe listo para ${titulo}` : ''}
      </p>

      {enlaceInvalido && (
        <div role="alert" className="rounded-tarjeta border border-borde-ui bg-superficie p-4 text-base text-tinta">
          El enlace tiene un lugar que no es válido. Buscá una dirección o tocá el mapa.
        </div>
      )}

      {demasiadoLarga && <EstadoError error={new ErrorDeApi('PARAMETRO_INVALIDO')} onReintentar={() => undefined} />}

      {!consulta && !demasiadoLarga && !enlaceInvalido && <Introduccion tapado={tapado} />}

      {consulta && (
        <>
          <header className="flex flex-col gap-1">
            <p className="m-0 text-sm font-medium text-atenuado">{punto ? 'Informe de un lugar del mapa' : 'Informe de la dirección'}</p>
            <h1 className="m-0 text-2xl font-semibold tracking-tight text-tinta" title={informe?.direccion}>
              {titulo}
            </h1>
            <p className="m-0 text-base text-atenuado">
              {punto ? `${coordenadasEnTexto(punto)} · ` : ''}Radio de {radioElegido} metros
              {informe ? ` · hechos y reclamos de ${anio(informe.ventana.desde)}` : ''}
            </p>
            {informe && estado !== 'error' && <Resumen informe={informe} />}
          </header>

          <div className={`flex flex-col gap-5 ${tapado}`}>
            {barrio !== undefined && <AlquileresEnLaZona barrio={barrio} />}

            <SelectorRadio valor={radioElegido} onCambiar={seleccion.elegirRadio} />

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
              lugares={comercios.lugares}
              radioMetros={radioElegido}
              abierta={comercios.categoriaAbierta}
              onAbrir={comercios.abrirCategoria}
              enfocado={comercios.enfocado}
              onEnfocar={comercios.enfocar}
            />

            <Link to="/" className="self-start text-sm font-semibold">
              Volver a ver toda la Ciudad
            </Link>
          </div>
        </>
      )}
    </>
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

function Introduccion({ tapado }: { tapado: string }) {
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
      <section aria-labelledby="ejemplos" className={`flex flex-col gap-3 ${tapado}`}>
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
