import type { CacheLru } from './cache-lru';

/**
 * Una caché con "vuelo único": si ya hay un cálculo en curso para una clave, los demás pedidos esperan ese mismo resultado
 * en lugar de repetir la consulta (a USIG o a la base). Un error no se guarda: el próximo pedido vuelve a intentar.
 * Es la parte que no cambia cuando aparece un tipo nuevo de consulta: quien la usa solo dice cómo producir el valor.
 */
export class CacheConVueloUnico<V> {
  private readonly enVuelo = new Map<string, Promise<V>>();

  constructor(private readonly cache: CacheLru<V>) {}

  async obtener(clave: string, producir: () => Promise<V>): Promise<V> {
    const guardado = this.cache.get(clave);
    if (guardado !== undefined) return guardado;
    const enCurso = this.enVuelo.get(clave);
    if (enCurso) return enCurso;

    const promesa = (async (): Promise<V> => {
      const valor = await producir();
      this.cache.set(clave, valor);
      return valor;
    })();
    this.enVuelo.set(clave, promesa);
    try {
      return await promesa;
    } finally {
      this.enVuelo.delete(clave);
    }
  }
}
