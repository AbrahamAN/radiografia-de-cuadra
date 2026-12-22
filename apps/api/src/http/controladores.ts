import { Controller, Get, Inject, Query, Res } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ATRIBUCION, ErrorDominio, FUENTES, RADIOS_PERMITIDOS_M, type Informe } from '@radiografia/dominio';
import type { Response } from 'express';
import { CONFIGURACION, COMPROBAR_BASE, REPOSITORIO_FUENTES, type ComprobarBase, type RepositorioFuentes } from './tokens';
import type { Configuracion } from './config';
import { InformeService } from './informe.service';
import { SinLimiteDeUso } from './limite-de-uso';
import { ESQUEMA_ERROR, ESQUEMA_FUENTES, ESQUEMA_INFORME, ESQUEMA_SALUD } from './openapi';
import { leerDireccion, leerPunto, leerRadio } from './validacion';

// El tipo de los esquemas de Swagger es más estricto que el subconjunto que usamos; se entregan tal cual.
const esquema = (e: unknown): never => e as never;

const respuestaError = (status: number, descripcion: string) =>
  ApiResponse({ status, description: descripcion, schema: esquema(ESQUEMA_ERROR) });

@ApiTags('Informe')
@Controller('v1')
export class InformeController {
  constructor(
    @Inject(InformeService) private readonly informes: InformeService,
    @Inject(CONFIGURACION) private readonly config: Configuracion,
  ) {}

  @Get('informe')
  @ApiOperation({
    summary: 'Informe de una dirección de la Ciudad de Buenos Aires',
    description:
      'Delitos y reclamos de ruido 2025 dentro de un radio, zona del relevamiento de anegamiento 2019 y estación de subte más cercana, con su comparación con el resto de la Ciudad.',
  })
  @ApiQuery({ name: 'direccion', required: false, schema: { type: 'string', maxLength: 200 }, example: 'Av. Corrientes 1234', description: 'Una dirección. Se manda esta, o `lat` y `lon`, no las dos.' })
  @ApiQuery({ name: 'lat', required: false, schema: { type: 'number' }, example: -34.60371, description: 'Latitud de un punto del mapa (con `lon`).' })
  @ApiQuery({ name: 'lon', required: false, schema: { type: 'number' }, example: -58.38156, description: 'Longitud de un punto del mapa (con `lat`).' })
  @ApiQuery({ name: 'radio', required: false, schema: { type: 'integer', enum: [...RADIOS_PERMITIDOS_M], default: 300 }, description: 'Metros. Uno de 150, 200 … 500.' })
  @ApiOkResponse({ description: 'El informe.', schema: esquema(ESQUEMA_INFORME) })
  @respuestaError(400, 'PARAMETRO_INVALIDO o RADIO_INVALIDO.')
  @respuestaError(404, 'DIRECCION_NO_ENCONTRADA.')
  @respuestaError(422, 'DIRECCION_FUERA_DE_CABA.')
  @respuestaError(429, 'LIMITE_DE_USO_EXCEDIDO.')
  @respuestaError(503, 'GEOCODIFICADOR_NO_DISPONIBLE.')
  async informe(
    @Query('direccion') direccion: unknown,
    @Query('radio') radio: unknown,
    @Query('lat') lat: unknown,
    @Query('lon') lon: unknown,
    @Res({ passthrough: true }) respuesta: Response,
  ): Promise<Informe> {
    const porPunto = lat !== undefined || lon !== undefined;
    if (porPunto && direccion !== undefined) {
      throw new ErrorDominio('PARAMETRO_INVALIDO', 'Mandá "direccion" o "lat" y "lon", no las dos cosas.');
    }
    const informe = porPunto
      ? await this.informes.generarPorPunto(leerPunto(lat, lon), leerRadio(radio))
      : await this.informes.generar(leerDireccion(direccion, this.config.maximoDireccion), leerRadio(radio));
    // Solo las respuestas buenas se pueden guardar en una caché compartida (la CDN): se pone acá, después del éxito, y no
    // como cabecera fija, que también se mandaría con los errores. Los datos cambian una vez por año.
    respuesta.setHeader('Cache-Control', 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400');
    return informe;
  }
}

@ApiTags('Fuentes')
@Controller('v1')
export class FuentesController {
  constructor(@Inject(REPOSITORIO_FUENTES) private readonly repositorio: RepositorioFuentes) {}

  @Get('fuentes')
  @ApiOperation({ summary: 'Fuentes de datos, licencias y última carga' })
  @ApiOkResponse({ description: 'Las fuentes.', schema: esquema(ESQUEMA_FUENTES) })
  async fuentes(): Promise<unknown> {
    const cargas = await this.repositorio.ultimasCargas();
    return {
      fuentes: Object.entries(FUENTES).map(([clave, f]) => {
        const carga = cargas.find((c) => c.fuente === clave);
        return {
          clave,
          nombre: f.nombre,
          url: f.url,
          licencia: f.licencia,
          fechaDato: f.fechaDato,
          ultimaCarga: carga ? { filas: carga.filas, descartadas: carga.descartadas, cargadoEn: carga.cargadoEn } : null,
        };
      }),
      atribucion: ATRIBUCION,
    };
  }
}

@ApiTags('Salud')
@SinLimiteDeUso()
@Controller('v1')
export class SaludController {
  private ultimo: { en: number; ok: boolean } | null = null;
  private enCurso: Promise<boolean> | null = null;

  constructor(@Inject(COMPROBAR_BASE) private readonly comprobarBase: ComprobarBase) {}

  /** La salud no cuenta para el límite de uso, así que se recuerda 5 s y se comparte la consulta en curso: no se puede usar para saturar el pool. */
  private async baseOk(): Promise<boolean> {
    const ahora = Date.now();
    if (this.ultimo && ahora - this.ultimo.en < 5_000) return this.ultimo.ok;
    this.enCurso ??= Promise.race([
      this.comprobarBase().catch(() => false),
      new Promise<boolean>((resolver) => setTimeout(() => resolver(false), 3_000)),
    ]).finally(() => {
      this.enCurso = null;
    });
    const ok = await this.enCurso;
    this.ultimo = { en: Date.now(), ok };
    return ok;
  }

  @Get('salud')
  @ApiOperation({ summary: 'Estado del servicio y de la base de datos' })
  @ApiOkResponse({ description: 'Todo en orden.', schema: esquema(ESQUEMA_SALUD) })
  @ApiResponse({ status: 503, description: 'La base no responde.', schema: esquema(ESQUEMA_SALUD) })
  async salud(@Res({ passthrough: true }) respuesta: Response): Promise<{ estado: 'ok' | 'caido'; base: 'ok' | 'caida' }> {
    const baseOk = await this.baseOk();
    if (!baseOk) respuesta.status(503);
    return { estado: baseOk ? 'ok' : 'caido', base: baseOk ? 'ok' : 'caida' };
  }
}
