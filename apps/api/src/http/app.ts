import 'reflect-metadata';
import { Module, type DynamicModule, type INestApplication } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { ConsultasCiudad, Geocodificador } from '@radiografia/dominio';
import { CONFIGURACION_POR_DEFECTO, type Configuracion } from './config';
import { FuentesController, InformeController, SaludController } from './controladores';
import { FiltroErrores } from './filtro-errores';
import { GuardiaLimiteDeUso } from './limite-de-uso';
import { InformeService } from './informe.service';
import { COMPROBAR_BASE, CONFIGURACION, CONSULTAS, GEOCODIFICADOR, RELOJ, REPOSITORIO_FUENTES, type ComprobarBase, type RepositorioFuentes } from './tokens';

export interface Dependencias {
  consultas: ConsultasCiudad;
  geocodificador: Geocodificador;
  repositorioFuentes: RepositorioFuentes;
  comprobarBase: ComprobarBase;
  configuracion?: Partial<Configuracion>;
  /** Reloj inyectable para el límite de uso (milisegundos). */
  reloj?: () => number;
}

@Module({})
export class AppModule {
  static registrar(deps: Dependencias, configuracion: Configuracion): DynamicModule {
    return {
      module: AppModule,
      controllers: [InformeController, FuentesController, SaludController],
      providers: [
        InformeService,
        { provide: CONFIGURACION, useValue: configuracion },
        { provide: CONSULTAS, useValue: deps.consultas },
        { provide: GEOCODIFICADOR, useValue: deps.geocodificador },
        { provide: REPOSITORIO_FUENTES, useValue: deps.repositorioFuentes },
        { provide: COMPROBAR_BASE, useValue: deps.comprobarBase },
        { provide: RELOJ, useValue: deps.reloj ?? Date.now },
        { provide: APP_GUARD, useClass: GuardiaLimiteDeUso },
        { provide: APP_FILTER, useClass: FiltroErrores },
      ],
    };
  }
}

/** Crea la aplicación con sus dependencias inyectadas: en producción son reales; en los tests, falsas o en memoria. */
export async function crearApp(deps: Dependencias): Promise<INestApplication> {
  const configuracion: Configuracion = { ...CONFIGURACION_POR_DEFECTO, ...deps.configuracion };
  const app = await NestFactory.create<NestExpressApplication>(AppModule.registrar(deps, configuracion), { logger: ['error', 'warn'] });

  app.disable('x-powered-by');
  app.use((_req: unknown, res: { setHeader(nombre: string, valor: string): void }, siguiente: () => void) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    siguiente();
  });
  app.enableShutdownHooks();
  if (configuracion.confiarEnProxy !== false) app.set('trust proxy', configuracion.confiarEnProxy);

  // CORS: sin orígenes configurados se deniega todo; nunca se abre a "*".
  app.enableCors({
    origin: configuracion.origenesPermitidos.length > 0 ? configuracion.origenesPermitidos : false,
    methods: ['GET'],
    // Sin esto el navegador no deja leer Retry-After y la web no puede mostrar la cuenta regresiva.
    exposedHeaders: ['Retry-After'],
  });

  const documento = SwaggerModule.createDocument(
    app,
    new DocumentBuilder()
      .setTitle('Radiografía de la cuadra')
      .setDescription('Informe de una dirección de CABA con datos abiertos de BA Data: delitos, ruido, anegamiento y subte.')
      .setVersion('1.0')
      .setLicense('Datos: CC-BY (ver /v1/fuentes)', 'https://data.buenosaires.gob.ar')
      .build(),
  );
  SwaggerModule.setup('docs', app, documento);
  return app;
}
