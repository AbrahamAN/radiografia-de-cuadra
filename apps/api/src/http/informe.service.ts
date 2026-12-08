import { Inject, Injectable } from '@nestjs/common';
import {
  consultaParaUsig,
  informeDesdeConsultas,
  validarRadio,
  type ConsultasCiudad,
  type Geocodificador,
  type Informe,
} from '@radiografia/dominio';
import { CacheLru } from '../comun/cache-lru';
import { CONSULTAS, GEOCODIFICADOR } from './tokens';

const UNA_HORA_MS = 60 * 60 * 1000;

@Injectable()
export class InformeService {
  private readonly cache = new CacheLru<Informe>(1_000, UNA_HORA_MS);

  constructor(
    @Inject(GEOCODIFICADOR) private readonly geocodificador: Geocodificador,
    @Inject(CONSULTAS) private readonly consultas: ConsultasCiudad,
  ) {}

  async generar(direccion: string, radioMetros: number): Promise<Informe> {
    // Se valida el radio antes de gastar una consulta a USIG.
    validarRadio(radioMetros);
    const clave = `${consultaParaUsig(direccion).toLowerCase()}|${radioMetros}`;
    const guardado = this.cache.get(clave);
    if (guardado) return guardado;

    const resuelta = await this.geocodificador.geocodificar(direccion);
    const informe = await informeDesdeConsultas(this.consultas, {
      direccion: resuelta.direccion || direccion,
      centro: resuelta.punto,
      radioMetros,
    });
    this.cache.set(clave, informe);
    return informe;
  }
}
