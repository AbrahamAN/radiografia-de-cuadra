import type { Informe as TipoInforme } from '@radiografia/dominio/contrato';
import { formatoNumero } from '../lib/formato';
import { BarraComparacion } from './BarraComparacion';
import { NumeroPrincipal } from './NumeroPrincipal';
import { TarjetaIndicador } from './TarjetaIndicador';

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

export const anio = (iso: string): string => iso.slice(0, 4);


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
    <div className="grid gap-4 @2xl:grid-cols-2">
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
