import { CanActivate, ExecutionContext, Inject, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ErrorDominio } from '@radiografia/dominio';
import type { Request, Response } from 'express';
import { CONFIGURACION, RELOJ } from './tokens';
import type { Configuracion } from './config';

const SIN_LIMITE = 'sin-limite-de-uso';
/** Marca un controlador o ruta que no cuenta para el límite (por ejemplo la salud del servicio). */
export const SinLimiteDeUso = (): MethodDecorator & ClassDecorator => SetMetadata(SIN_LIMITE, true);

/**
 * Clave de límite para una IP. Un cliente IPv6 recibe un /64 entero (2^64 direcciones): si se contara cada
 * dirección por separado, rotándolas evadiría el límite. Se agrupa por los primeros 64 bits.
 * IPv4 y direcciones IPv4 mapeadas (::ffff:1.2.3.4) cuentan por la dirección IPv4.
 */
export function claveDeIp(ip: string | undefined): string {
  if (!ip) return 'desconocida';
  const mapeada = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(ip);
  if (mapeada) return mapeada[1]!;
  if (!ip.includes(':')) return ip;
  const sinZona = ip.split('%')[0]!.toLowerCase();
  const [antes = '', despues = ''] = sinZona.split('::');
  const izquierda = antes === '' ? [] : antes.split(':');
  const derecha = despues === '' ? [] : despues.split(':');
  const grupos = sinZona.includes('::')
    ? [...izquierda, ...Array.from({ length: Math.max(0, 8 - izquierda.length - derecha.length) }, () => '0'), ...derecha]
    : izquierda;
  return `v6:${grupos.slice(0, 4).map((g) => g.padStart(4, '0')).join(':')}`;
}

/**
 * Ventana deslizante por clave (la IP): como mucho `pedidos` en `ventanaMs`.
 * La memoria está acotada: se purgan las claves vencidas y hay un tope de claves.
 */
export class LimiteDeUso {
  private readonly pedidosPorClave = new Map<string, number[]>();

  constructor(
    private readonly pedidos: number,
    private readonly ventanaMs: number,
    private readonly ahora: () => number = Date.now,
    private readonly maximoClaves = 10_000,
  ) {}

  /** Registra un pedido. Si ya se pasó del límite, no lo cuenta y dice en cuántos segundos se libera un lugar. */
  permitir(clave: string): { permitido: true } | { permitido: false; reintentarEnSegundos: number } {
    const ahora = this.ahora();
    const desde = ahora - this.ventanaMs;
    const marcas = (this.pedidosPorClave.get(clave) ?? []).filter((t) => t > desde);
    if (marcas.length >= this.pedidos) {
      this.pedidosPorClave.set(clave, marcas);
      return { permitido: false, reintentarEnSegundos: Math.max(1, Math.ceil((marcas[0]! + this.ventanaMs - ahora) / 1000)) };
    }
    marcas.push(ahora);
    this.pedidosPorClave.delete(clave); // se reinserta al final: las más viejas quedan primero
    this.pedidosPorClave.set(clave, marcas);
    if (this.pedidosPorClave.size > this.maximoClaves) this.purgar(desde);
    return { permitido: true };
  }

  get claves(): number {
    return this.pedidosPorClave.size;
  }

  private purgar(desde: number): void {
    for (const [clave, marcas] of this.pedidosPorClave) {
      if (marcas.every((t) => t <= desde)) this.pedidosPorClave.delete(clave);
    }
    // Si todas siguen vigentes, se descartan las más viejas hasta volver al tope.
    for (const clave of this.pedidosPorClave.keys()) {
      if (this.pedidosPorClave.size <= this.maximoClaves) break;
      this.pedidosPorClave.delete(clave);
    }
  }
}

@Injectable()
export class GuardiaLimiteDeUso implements CanActivate {
  private readonly limite: LimiteDeUso;

  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(CONFIGURACION) config: Configuracion,
    @Inject(RELOJ) reloj: () => number,
  ) {
    this.limite = new LimiteDeUso(config.limiteDeUso.pedidos, config.limiteDeUso.ventanaMs, reloj);
  }

  canActivate(contexto: ExecutionContext): boolean {
    if (this.reflector.getAllAndOverride<boolean | undefined>(SIN_LIMITE, [contexto.getHandler(), contexto.getClass()])) return true;
    const http = contexto.switchToHttp();
    const resultado = this.limite.permitir(claveDeIp(http.getRequest<Request>().ip));
    if (resultado.permitido) return true;
    http.getResponse<Response>().setHeader('Retry-After', String(resultado.reintentarEnSegundos));
    throw new ErrorDominio('LIMITE_DE_USO_EXCEDIDO', 'Hiciste demasiados pedidos. Esperá un minuto y probá de nuevo.');
  }
}
