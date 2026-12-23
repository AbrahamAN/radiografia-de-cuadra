import { Inject, Injectable } from '@nestjs/common';
import {
  consultaParaUsig,
  ErrorDominio,
  informeDesdeConsultas,
  validarRadio,
  type ConsultasCiudad,
  type Geocodificador,
  type Informe,
  type Punto,
} from '@radiografia/dominio';
import { CacheConVueloUnico } from '../comun/cache-con-vuelo-unico';
import { CacheLru } from '../comun/cache-lru';
import type { ConsultaDeInforme } from './consulta-de-informe';
import { CONSULTAS, GEOCODIFICADOR } from './tokens';

const UNA_HORA_MS = 60 * 60 * 1000;

/** "Av. Corrientes 1234" y "av corrientes 1234" son la misma dirección: comparten caché y consulta en curso. */
const claveDeDireccion = (direccion: string): string =>
  `${consultaParaUsig(direccion).toLowerCase().replace(/[.,]/g, '').replace(/\s+/g, ' ')}`;

@Injectable()
export class InformeService {
  private readonly informes = new CacheConVueloUnico<Informe>(new CacheLru<Informe>(1_000, UNA_HORA_MS));

  constructor(
    @Inject(GEOCODIFICADOR) private readonly geocodificador: Geocodificador,
    @Inject(CONSULTAS) private readonly consultas: ConsultasCiudad,
  ) {}

  /** El informe de una consulta. Cada tipo de consulta dice cómo se ubica y cómo se la reconoce como repetida; el resto es común. */
  async generar(consulta: ConsultaDeInforme, radioMetros: number): Promise<Informe> {
    // Se valida el radio antes de gastar una consulta a USIG o a la base.
    validarRadio(radioMetros);
    switch (consulta.tipo) {
      case 'direccion':
        return this.informes.obtener(`direccion:${claveDeDireccion(consulta.direccion)}|${radioMetros}`, () =>
          this.deUnaDireccion(consulta.direccion, radioMetros),
        );
      case 'punto':
        return this.informes.obtener(`punto:${consulta.punto.lat},${consulta.punto.lon}|${radioMetros}`, () =>
          this.deUnPunto(consulta.punto, radioMetros),
        );
    }
  }

  private async deUnaDireccion(direccion: string, radioMetros: number): Promise<Informe> {
    const resuelta = await this.geocodificador.geocodificar(direccion);
    return informeDesdeConsultas(this.consultas, { direccion: resuelta.direccion || direccion, centro: resuelta.punto, radioMetros });
  }

  /**
   * Un punto elegido en el mapa: no hay geocodificación, el centro es el punto (ya redondeado). Uno fuera del límite real de la
   * Ciudad (una orilla de Vicente López, el río) se rechaza: con radio 0, `circuloCompleto` solo es verdadero si el punto está
   * estrictamente adentro.
   */
  private async deUnPunto(punto: Punto, radioMetros: number): Promise<Informe> {
    if (!(await this.consultas.circuloCompleto(punto, 0))) {
      throw new ErrorDominio('DIRECCION_FUERA_DE_CABA', 'El punto no está en la Ciudad Autónoma de Buenos Aires.');
    }
    return informeDesdeConsultas(this.consultas, {
      direccion: `Punto elegido en el mapa (${punto.lat.toFixed(5)}, ${punto.lon.toFixed(5)})`,
      centro: punto,
      radioMetros,
    });
  }
}
