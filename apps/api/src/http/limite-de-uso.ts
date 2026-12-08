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
    const resultado = this.limite.permitir(http.getRequest<Request>().ip ?? 'desconocida');
    if (resultado.permitido) return true;
    http.getResponse<Response>().setHeader('Retry-After', String(resultado.reintentarEnSegundos));
    throw new ErrorDominio('LIMITE_DE_USO_EXCEDIDO', 'Hiciste demasiados pedidos. Esperá un minuto y probá de nuevo.');
  }
}
