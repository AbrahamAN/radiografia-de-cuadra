import { describe, expect, it, vi } from 'vitest';
import { CacheConVueloUnico } from '../src/comun/cache-con-vuelo-unico';
import { CacheLru } from '../src/comun/cache-lru';

const nueva = () => new CacheConVueloUnico<string>(new CacheLru<string>(10, 60_000));

describe('CacheConVueloUnico', () => {
  it('produce una sola vez para pedidos simultáneos de la misma clave y todos reciben el mismo resultado', async () => {
    const c = nueva();
    let resolver!: (v: string) => void;
    const producir = vi.fn(() => new Promise<string>((r) => (resolver = r)));
    const pedidos = [c.obtener('a', producir), c.obtener('a', producir), c.obtener('a', producir)];
    resolver('listo');
    expect(await Promise.all(pedidos)).toEqual(['listo', 'listo', 'listo']);
    expect(producir).toHaveBeenCalledOnce();
  });

  it('guarda el resultado: el pedido siguiente no vuelve a producir', async () => {
    const c = nueva();
    const producir = vi.fn(async () => 'x');
    await c.obtener('a', producir);
    await c.obtener('a', producir);
    expect(producir).toHaveBeenCalledOnce();
  });

  it('claves distintas no se mezclan', async () => {
    const c = nueva();
    expect(await Promise.all([c.obtener('a', async () => '1'), c.obtener('b', async () => '2')])).toEqual(['1', '2']);
  });

  it('un error no se guarda: todos los que esperaban lo reciben y el pedido siguiente vuelve a intentar', async () => {
    const c = nueva();
    let rechazar!: (e: Error) => void;
    const falla = vi.fn(() => new Promise<string>((_ok, no) => (rechazar = no)));
    const esperando = [c.obtener('a', falla), c.obtener('a', falla)].map((p) => p.catch((e: Error) => e.message));
    rechazar(new Error('USIG caído'));
    expect(await Promise.all(esperando)).toEqual(['USIG caído', 'USIG caído']);
    expect(falla).toHaveBeenCalledOnce();
    expect(await c.obtener('a', async () => 'ya anda')).toBe('ya anda');
  });

  it('si producir lanza de inmediato, también es un rechazo (no una excepción suelta) y no queda nada en vuelo', async () => {
    const c = nueva();
    await expect(c.obtener('a', () => { throw new Error('boom'); })).rejects.toThrow('boom');
    expect(await c.obtener('a', async () => 'ok')).toBe('ok');
  });
});
