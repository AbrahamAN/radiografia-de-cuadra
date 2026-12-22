import { describe, expect, it } from 'vitest';
import { conSslEstricto } from '../src/persistencia/pg';

describe('conSslEstricto', () => {
  it.each([
    ['postgres://u:p@host/db?sslmode=require', 'postgres://u:p@host/db?sslmode=verify-full'],
    ['postgres://u:p@host/db?sslmode=prefer', 'postgres://u:p@host/db?sslmode=verify-full'],
    ['postgres://u:p@host/db?sslmode=verify-ca', 'postgres://u:p@host/db?sslmode=verify-full'],
    ['postgres://u:p@host/db?channel_binding=require&sslmode=require', 'postgres://u:p@host/db?channel_binding=require&sslmode=verify-full'],
    ['postgres://u:p@host/db?sslmode=require&application_name=x', 'postgres://u:p@host/db?sslmode=verify-full&application_name=x'],
  ])('%s -> %s', (entrada, salida) => {
    expect(conSslEstricto(entrada)).toBe(salida);
  });

  it.each([
    'postgres://u:p@host/db',
    'postgres://u:p@host/db?sslmode=verify-full',
    'postgres://u:p@host/db?sslmode=disable',
    'postgres://u:p@host/db?sslmode=requirex',
    'postgres://u:sslmode=require@host/db',
  ])('%s no se toca', (url) => {
    expect(conSslEstricto(url)).toBe(url);
  });
});
