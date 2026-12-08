import { describe, expect, it } from 'vitest';
import { distanciaMetros, lonLatAPlano, planoALonLat } from '../src';

/** x,y de USIG con srid=97433 y lon,lat de USIG en WGS84 (ver docs/dominio.md). */
const CASOS = [
  { direccion: 'Artigas 5139', x: 96542.9988, y: 105493.7152, lon: -58.500976, lat: -34.579742 },
  { direccion: 'Bulnes 1309', x: 104255.3732, y: 103632.7562, lon: -58.416914, lat: -34.596514 },
  { direccion: 'Olavarría 1574', x: 108300.2379, y: 98860.417, lon: -58.372776, lat: -34.639508 },
  { direccion: 'Rivadavia 4894', x: 102710.892, y: 101340.3936, lon: -58.433742, lat: -34.617183 },
];

describe('planoALonLat', () => {
  it.each(CASOS)('$direccion cae a menos de 5 m de lo que devuelve USIG', ({ x, y, lon, lat }) => {
    expect(distanciaMetros(planoALonLat(x, y), { lat, lon })).toBeLessThan(5);
  });

  it('ida y vuelta conserva el punto', () => {
    const original = { lat: -34.6, lon: -58.4 };
    const { x, y } = lonLatAPlano(original);
    const vuelta = planoALonLat(x, y);
    expect(distanciaMetros(original, vuelta)).toBeLessThan(0.01);
  });

  it('el origen del plano es el centro de la proyección', () => {
    const p = planoALonLat(100000, 100000);
    expect(p.lat).toBeCloseTo(-34.6292666666667, 6);
    expect(p.lon).toBeCloseTo(-58.4633083333333, 6);
  });
});
