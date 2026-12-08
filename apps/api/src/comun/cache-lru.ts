/** Caché LRU acotada con vencimiento: no crece sin límite aunque lleguen direcciones aleatorias. */
export class CacheLru<V> {
  private readonly entradas = new Map<string, { valor: V; vence: number }>();

  constructor(
    private readonly maximo: number,
    private readonly ttlMs: number,
    private readonly ahora: () => number = Date.now,
  ) {}

  get(clave: string): V | undefined {
    const e = this.entradas.get(clave);
    if (!e) return undefined;
    if (e.vence <= this.ahora()) {
      this.entradas.delete(clave);
      return undefined;
    }
    // Se vuelve a insertar para marcarla como la más reciente.
    this.entradas.delete(clave);
    this.entradas.set(clave, e);
    return e.valor;
  }

  set(clave: string, valor: V): void {
    this.entradas.delete(clave);
    this.entradas.set(clave, { valor, vence: this.ahora() + this.ttlMs });
    while (this.entradas.size > this.maximo) {
      const masVieja = this.entradas.keys().next().value as string;
      this.entradas.delete(masVieja);
    }
  }

  get tamano(): number {
    return this.entradas.size;
  }
}
