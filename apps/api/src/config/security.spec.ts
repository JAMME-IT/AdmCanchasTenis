import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { docsEnabled, parseTrustProxy, resolveCorsOrigins } from './security';

/**
 * Pure config helpers: no Nest bootstrap, no database, no env mutation.
 */
describe('security config helpers', () => {
  describe('resolveCorsOrigins', () => {
    it('cae al origen de dev cuando no hay CORS_ORIGIN', () => {
      assert.deepStrictEqual(resolveCorsOrigins(undefined, 'development'), [
        'http://localhost:5173',
      ]);
      assert.deepStrictEqual(resolveCorsOrigins('', 'development'), ['http://localhost:5173']);
      assert.deepStrictEqual(resolveCorsOrigins('   ', undefined), ['http://localhost:5173']);
    });

    it('separa por coma y recorta espacios, descartando entradas vacias', () => {
      assert.deepStrictEqual(
        resolveCorsOrigins(' https://a.com , https://b.com ,, ', 'production'),
        ['https://a.com', 'https://b.com'],
      );
    });

    it('falla en produccion cuando no hay origenes configurados', () => {
      assert.throws(() => resolveCorsOrigins(undefined, 'production'), /obligatorio en produccion/);
      assert.throws(() => resolveCorsOrigins(' , ', 'production'), /obligatorio en produccion/);
    });

    it('rechaza el comodin * siempre, en produccion y en dev', () => {
      assert.throws(() => resolveCorsOrigins('*', 'production'), /no puede ser \*/);
      assert.throws(() => resolveCorsOrigins('https://a.com,*', 'development'), /no puede ser \*/);
      assert.throws(() => resolveCorsOrigins(' * ', undefined), /no puede ser \*/);
    });
  });

  describe('docsEnabled', () => {
    it('habilita los docs fuera de produccion', () => {
      assert.strictEqual(docsEnabled(undefined, 'development'), true);
      assert.strictEqual(docsEnabled('false', 'test'), true);
      assert.strictEqual(docsEnabled(undefined, undefined), true);
    });

    it('los deshabilita en produccion sin el flag', () => {
      assert.strictEqual(docsEnabled(undefined, 'production'), false);
      assert.strictEqual(docsEnabled('', 'production'), false);
      assert.strictEqual(docsEnabled('false', 'production'), false);
      assert.strictEqual(docsEnabled('1', 'production'), false);
    });

    it('los habilita en produccion con ENABLE_API_DOCS=true (case-insensitive, con espacios)', () => {
      assert.strictEqual(docsEnabled('true', 'production'), true);
      assert.strictEqual(docsEnabled('  TRUE  ', 'production'), true);
      assert.strictEqual(docsEnabled('True', 'production'), true);
    });
  });

  describe('parseTrustProxy', () => {
    it('devuelve undefined cuando esta vacio o ausente', () => {
      assert.strictEqual(parseTrustProxy(undefined), undefined);
      assert.strictEqual(parseTrustProxy(''), undefined);
      assert.strictEqual(parseTrustProxy('   '), undefined);
    });

    it('parsea los booleanos explicitos', () => {
      assert.strictEqual(parseTrustProxy('true'), true);
      assert.strictEqual(parseTrustProxy(' false '), false);
    });

    it('parsea un numero de saltos', () => {
      assert.strictEqual(parseTrustProxy('1'), 1);
      assert.strictEqual(parseTrustProxy(' 2 '), 2);
      assert.strictEqual(parseTrustProxy('0'), 0);
    });

    it('deja pasar un string de Express tal cual', () => {
      assert.strictEqual(parseTrustProxy('loopback'), 'loopback');
      assert.strictEqual(parseTrustProxy(' 10.0.0.0/8 '), '10.0.0.0/8');
    });
  });
});
