import { RADIO_POR_DEFECTO_M, RADIOS_PERMITIDOS_M, type Informe as TipoInforme } from '@radiografia/dominio/contrato';
import { useEffect, useState } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { ErrorDeApi } from '../api/cliente';
import { useInforme } from '../api/use-informe';
import { ListaDeAdvertencias } from '../componentes/Advertencia';
import { BarraComparacion } from '../componentes/BarraComparacion';
import { EstadoCargando } from '../componentes/EstadoCargando';
import { EstadoError } from '../componentes/EstadoError';
import { MapaCargable } from '../componentes/MapaCargable';
import { NumeroPrincipal } from '../componentes/NumeroPrincipal';
import { SelectorRadio } from '../componentes/SelectorRadio';
import { TarjetaIndicador } from '../componentes/TarjetaIndicador';
import { formatoNumero, tituloDeDireccion } from '../lib/formato';
import { usePantalla } from '../lib/use-pantalla';
import { useTemaEfectivo } from '../lib/use-tema';

export const ESPERA_RADIO_MS = 300;

const ROTULO_TIPO: Record<string, string> = {
  Homicidios: 'Homicidios',
  Robo: 'Robos',
  Hurto: 'Hurtos',
  Lesiones: 'Lesiones',
  Amenazas: 'Amenazas',
  Vialidad: 'Vialidad',
};

const ROTULO_CATEGORIA: Record<string, string> = {
  fuentes_fijas_comerciales: 'Establecimientos con actividad económica',
  fuentes_fijas_no_comerciales_y_moviles: 'Fuentes fijas sin actividad económica y fuentes móviles',
  vibraciones: 'Vibraciones',
  ruido_general_historico: 'Ruido y vibraciones (categoría histórica)',
};

/**
 * Rótulo para una clave que viene de la API. Se mira solo con propiedades propias: una clave como "__proto__" o
 * "constructor" devolvería un objeto del prototipo y React no puede dibujarlo.
 */
export const rotulo = (tabla: Record<string, string>, clave: string): string => (Object.hasOwn(tabla, clave) ? tabla[clave]! : clave);

const anio = (iso: string): string => iso.slice(0, 4);

export const MAXIMO_DIRECCION_URL = 200;

/** Un radio de la URL que no sea uno de los permitidos (abc, 275) cae en el de por defecto. */
export function radioDeUrl(valor: string | null): { radio: number; valido: boolean } {
  if (valor === null) return { radio: RADIO_POR_DEFECTO_M, valido: true };
  const n = /^\d{1,5}$/.test(valor) ? Number(valor) : NaN;
  return RADIOS_PERMITIDOS_M.includes(n) ? { radio: n, valido: true } : { radio: RADIO_POR_DEFECTO_M, valido: false };
}

export default function Informe() {
  const [params, setParams] = useSearchParams();
  const escrita = (params.get('direccion') ?? '').trim().replace(/\s+/g, ' ');
  // Más de 200 caracteres no se recorta (se mostraría el informe de otra dirección): se avisa y no se pide nada.
  const demasiadoLarga = escrita.length > MAXIMO_DIRECCION_URL;
  const direccion = demasiadoLarga ? '' : escrita;
  const { radio, valido } = radioDeUrl(params.get('radio'));
  const [radioElegido, setRadioElegido] = useState(radio);
  const tema = useTemaEfectivo();

  // La URL manda: si cambia (atrás, adelante, enlace), el selector la sigue.
  useEffect(() => setRadioElegido(radio), [radio]);

  // Un radio inválido en la URL se corrige con `replace`, para que "atrás" no vuelva a una URL inválida.
  useEffect(() => {
    if (!valido && direccion) setParams({ direccion, radio: String(radio) }, { replace: true });
  }, [valido, direccion, radio, setParams]);

  // Cada cambio de radio espera 300 ms antes de pedir: cuenta contra el límite de uso aunque la API responda desde caché.
  useEffect(() => {
    if (radioElegido === radio || !direccion) return;
    const espera = setTimeout(() => setParams({ direccion, radio: String(radioElegido) }), ESPERA_RADIO_MS);
    return () => clearTimeout(espera);
  }, [radioElegido, radio, direccion, setParams]);

  const { estado, informe, error, lento, reintentar } = useInforme(direccion, radio);
  const titulo = informe ? tituloDeDireccion(informe.direccion) : direccion;
  usePantalla(informe ? titulo : 'Informe');

  if (escrita === '') return <Navigate to="/" replace />;
  if (demasiadoLarga) {
    return (
      <main id="contenido" tabIndex={-1} className="mx-auto flex max-w-5xl flex-col gap-6 px-4 py-8 focus:outline-none">
        <EstadoError error={new ErrorDeApi('PARAMETRO_INVALIDO')} onReintentar={() => undefined} />
      </main>
    );
  }
  const cargando = estado === 'cargando';
  const pendiente = cargando || radioElegido !== radio;

  return (
    <main id="contenido" tabIndex={-1} className="mx-auto flex max-w-5xl flex-col gap-6 px-4 py-8 focus:outline-none">
      {/* Región en vivo que ya existe cuando llega el informe: así el cambio se anuncia a lectores de pantalla. */}
      <p aria-live="polite" className="sr-only">
        {estado === 'listo' && informe ? `Informe listo para ${titulo}` : ''}
      </p>
      <header className="flex flex-col gap-1">
        <p className="m-0 text-sm font-medium text-atenuado">Informe de la dirección</p>
        <h1 className="m-0 text-3xl font-semibold tracking-tight text-tinta" title={informe?.direccion}>
          {titulo}
        </h1>
        <p className="m-0 text-base text-atenuado">
          Radio de {radioElegido} metros{informe ? ` · hechos y reclamos de ${anio(informe.ventana.desde)}` : ''}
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
          <MapaCargable
            centro={informe.centro}
            radioMetros={informe.radioMetros}
            estacion={informe.indicadores.subte.estaciones[0]}
            tema={tema}
            descripcion={`Mapa con la dirección, un círculo de ${informe.radioMetros} metros${
              informe.indicadores.subte.estaciones[0] ? ' y la estación de subte más cercana' : ''
            }.`}
          />
          <Tarjetas informe={informe} />
          <p className="m-0 text-xs text-atenuado">{informe.atribucion}</p>
        </div>
      )}
    </main>
  );
}

export function Tarjetas({ informe }: { informe: TipoInforme }) {
  const { delitos, ruido, inundaciones, subte } = informe.indicadores;
  const radio = informe.radioMetros;
  const estacion = subte.estaciones[0];
  const anioDeLaVentana = anio(informe.ventana.desde);
  const filas = (obj: Partial<Record<string, number>>) =>
    Object.entries(obj)
      .filter(([, n]) => n !== undefined)
      .sort(([, a], [, b]) => (b ?? 0) - (a ?? 0));

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <TarjetaIndicador
        titulo="Delitos registrados"
        destacado={<NumeroPrincipal etiqueta="hechos registrados" valor={delitos.conteo.total} contexto={`dentro de ${radio} m`} />}
        textos={delitos.texto}
        advertencias={delitos.advertencias}
        fuente={delitos.fuente}
      >
        <BarraComparacion conteo={delitos.conteo.total} comparacion={delitos.comparacion} unidad="hechos" />
        {delitos.conteo.total > 0 && (
          <dl className="m-0 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-sm">
            {filas(delitos.conteo.porTipo).map(([tipo, n]) => (
              <div key={tipo} className="contents">
                <dt className="text-atenuado">{rotulo(ROTULO_TIPO, tipo)}</dt>
                <dd className="m-0 text-right font-semibold tabular-nums text-tinta">{formatoNumero(n ?? 0)}</dd>
              </div>
            ))}
          </dl>
        )}
      </TarjetaIndicador>

      <TarjetaIndicador
        titulo="Reclamos por ruido"
        destacado={<NumeroPrincipal etiqueta={`reclamos en ${anioDeLaVentana}`} valor={ruido.conteo.total} contexto={`dentro de ${radio} m`} />}
        textos={ruido.texto}
        advertencias={ruido.advertencias}
        fuente={ruido.fuente}
      >
        <BarraComparacion conteo={ruido.conteo.total} comparacion={ruido.comparacion} unidad="reclamos" />
        {ruido.conteo.total > 0 && (
          <dl className="m-0 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-sm">
            {filas(ruido.conteo.porCategoria).map(([cat, n]) => (
              <div key={cat} className="contents">
                <dt className="text-atenuado">{rotulo(ROTULO_CATEGORIA, cat)}</dt>
                <dd className="m-0 text-right font-semibold tabular-nums text-tinta">{formatoNumero(n ?? 0)}</dd>
              </div>
            ))}
          </dl>
        )}
      </TarjetaIndicador>

      <TarjetaIndicador
        titulo={`Anegamiento (relevamiento de ${anio(inundaciones.fuente.fechaDato)})`}
        destacado={
          <p className="m-0 text-2xl font-semibold leading-tight text-tinta">
            {inundaciones.resultado.dentroDeSector ? 'Dentro de una zona identificada' : 'Fuera de las zonas del relevamiento'}
          </p>
        }
        textos={inundaciones.texto}
        advertencias={inundaciones.advertencias}
        fuente={inundaciones.fuente}
      />

      <TarjetaIndicador
        titulo="Subte más cercano"
        destacado={
          estacion ? (
            <NumeroPrincipal
              etiqueta={`hasta ${estacion.nombre} (línea ${estacion.linea}), en línea recta`}
              valor={Math.round(estacion.distanciaMetros)}
              unidad="m"
            />
          ) : undefined
        }
        textos={subte.texto}
        advertencias={subte.advertencias}
        fuente={subte.fuente}
      />
    </div>
  );
}
