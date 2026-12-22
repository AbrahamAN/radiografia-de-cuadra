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
import { CacheLru } from '../comun/cache-lru';
import { CONSULTAS, GEOCODIFICADOR } from './tokens';

const UNA_HORA_MS = 60 * 60 * 1000;

@Injectable()
export class InformeService {
  private readonly cache = new CacheLru<Informe>(1_000, UNA_HORA_MS);
  private readonly enVuelo = new Map<string, Promise<Informe>>();

  constructor(
    @Inject(GEOCODIFICADOR) private readonly geocodificador: Geocodificador,
    @Inject(CONSULTAS) private readonly consultas: ConsultasCiudad,
  ) {}

  /**
   * Informe de un punto elegido en el mapa. No hay geocodificación: el centro es el punto, ya redondeado.
   * Un punto fuera del límite real de la Ciudad (una orilla de Vicente López, el río) se rechaza: con radio 0,
   * `circuloCompleto` solo es verdadero si el punto está estrictamente adentro.
   */
  async generarPorPunto(punto: Punto, radioMetros: number): Promise<Informe> {
    validarRadio(radioMetros);
    const clave = `punto:${punto.lat},${punto.lon}|${radioMetros}`;
    const guardado = this.cache.get(clave);
    if (guardado) return guardado;
    const enCurso = this.enVuelo.get(clave);
    if (enCurso) return enCurso;

    const promesa = (async (): Promise<Informe> => {
      if (!(await this.consultas.circuloCompleto(punto, 0))) {
        throw new ErrorDominio('DIRECCION_FUERA_DE_CABA', 'El punto no está en la Ciudad Autónoma de Buenos Aires.');
      }
      const informe = await informeDesdeConsultas(this.consultas, {
        direccion: `Punto elegido en el mapa (${punto.lat.toFixed(5)}, ${punto.lon.toFixed(5)})`,
        centro: punto,
        radioMetros,
      });
      this.cache.set(clave, informe);
      return informe;
    })();
    this.enVuelo.set(clave, promesa);
    try {
      return await promesa;
    } finally {
      this.enVuelo.delete(clave);
    }
  }

  async generar(direccion: string, radioMetros: number): Promise<Informe> {
    // Se valida el radio antes de gastar una consulta a USIG.
    validarRadio(radioMetros);
    // "Av. Corrientes 1234" y "av corrientes 1234" son la misma dirección: comparten caché y consulta en curso.
    const clave = `${consultaParaUsig(direccion).toLowerCase().replace(/[.,]/g, '').replace(/\s+/g, ' ')}|${radioMetros}`;
    const guardado = this.cache.get(clave);
    if (guardado) return guardado;
    const enCurso = this.enVuelo.get(clave);
    if (enCurso) return enCurso;

    const promesa = (async (): Promise<Informe> => {
      const resuelta = await this.geocodificador.geocodificar(direccion);
      const informe = await informeDesdeConsultas(this.consultas, {
        direccion: resuelta.direccion || direccion,
        centro: resuelta.punto,
        radioMetros,
      });
      this.cache.set(clave, informe);
      return informe;
    })();
    this.enVuelo.set(clave, promesa);
    try {
      return await promesa;
    } finally {
      this.enVuelo.delete(clave);
    }
  }
}
