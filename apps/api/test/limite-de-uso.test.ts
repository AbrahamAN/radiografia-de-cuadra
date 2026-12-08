import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { LimiteDeUso } from '../src/http/limite-de-uso';
import { crearAppDePrueba } from './ayudas/app';

describe('LimiteDeUso', () => {
  it('permite hasta el máximo y rechaza el siguiente con el tiempo de espera', () => {
    let ahora = 1_000_000;
    const l = new LimiteDeUso(3, 60_000, () => ahora);
    expect([1, 2, 3].map(() => l.permitir('ip').permitido)).toEqual([true, true, true]);
    ahora += 20_000;
    expect(l.permitir('ip')).toEqual({ permitido: false, reintentarEnSegundos: 40 });
  });

  it('es una ventana deslizante: se libera de a un lugar a medida que vencen los pedidos', () => {
    let ahora = 0;
    const l = new LimiteDeUso(2, 60_000, () => ahora);
    l.permitir('ip'); // t=0
    ahora = 30_000;
    l.permitir('ip'); // t=30 s
    ahora = 59_999;
    expect(l.permitir('ip').permitido).toBe(false);
    ahora = 60_001; // venció el primero, no el segundo
    expect(l.permitir('ip').permitido).toBe(true);
    expect(l.permitir('ip').permitido).toBe(false);
  });

  it('cada clave tiene su propio contador', () => {
    const l = new LimiteDeUso(1, 60_000, () => 0);
    expect(l.permitir('a').permitido).toBe(true);
    expect(l.permitir('b').permitido).toBe(true);
    expect(l.permitir('a').permitido).toBe(false);
  });

  it('un pedido rechazado no extiende el castigo', () => {
    let ahora = 0;
    const l = new LimiteDeUso(1, 60_000, () => ahora);
    l.permitir('ip');
    for (let i = 0; i < 50; i++) l.permitir('ip'); // insistencia rechazada
    ahora = 60_001;
    expect(l.permitir('ip').permitido).toBe(true);
  });

  it('la memoria está acotada aunque lleguen miles de IP distintas', () => {
    const l = new LimiteDeUso(5, 60_000, () => 0, 100);
    for (let i = 0; i < 5_000; i++) l.permitir(`ip-${i}`);
    expect(l.claves).toBeLessThanOrEqual(100);
  });

  it('las claves vencidas se purgan', () => {
    let ahora = 0;
    const l = new LimiteDeUso(5, 1_000, () => ahora, 10);
    for (let i = 0; i < 10; i++) l.permitir(`ip-${i}`);
    ahora = 5_000;
    l.permitir('nueva');
    l.permitir('otra');
    expect(l.claves).toBeLessThanOrEqual(10);
  });
});

describe('límite de uso por HTTP', () => {
  it('responde con Retry-After y vuelve a aceptar cuando pasa la ventana', async () => {
    let ahora = 0;
    const c = await crearAppDePrueba({
      configuracion: { limiteDeUso: { pedidos: 2, ventanaMs: 60_000 } },
      reloj: () => ahora,
    });
    try {
      const pedir = () => request(c.app.getHttpServer()).get('/v1/informe').query({ direccion: 'Santa Fe 1234' });
      expect((await pedir()).status).toBe(200);
      expect((await pedir()).status).toBe(200);
      const bloqueado = await pedir();
      expect(bloqueado.status).toBe(429);
      expect(bloqueado.headers['retry-after']).toBe('60');
      ahora = 61_000;
      expect((await pedir()).status).toBe(200);
    } finally {
      await c.cerrar();
    }
  });
});
