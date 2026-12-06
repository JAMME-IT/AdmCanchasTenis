import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { assertValidEnv, missingEnvVars } from './env';

const VALID_DEV_ENV = {
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
  CLERK_SECRET_KEY: 'sk_test_xxxxxxxx',
};

const VALID_PROD_ENV = {
  ...VALID_DEV_ENV,
  CORS_ORIGIN: 'https://app.admcanchastenis.com',
  CLERK_AUTHORIZED_PARTIES: 'https://app.admcanchastenis.com',
};

describe('env config helpers', () => {
  describe('missingEnvVars', () => {
    it('no reporta faltantes con el minimo requerido en dev', () => {
      assert.deepStrictEqual(missingEnvVars(VALID_DEV_ENV, 'development'), []);
      assert.deepStrictEqual(missingEnvVars(VALID_DEV_ENV, undefined), []);
    });

    it('reporta las dos variables siempre requeridas cuando el env esta vacio', () => {
      assert.deepStrictEqual(missingEnvVars({}, 'development'), [
        'DATABASE_URL',
        'CLERK_SECRET_KEY',
      ]);
    });

    it('en produccion exige CORS_ORIGIN y CLERK_AUTHORIZED_PARTIES', () => {
      assert.deepStrictEqual(missingEnvVars(VALID_DEV_ENV, 'production'), [
        'CORS_ORIGIN',
        'CLERK_AUTHORIZED_PARTIES',
      ]);
      assert.deepStrictEqual(missingEnvVars(VALID_PROD_ENV, 'production'), []);
    });

    it('cuenta valores en blanco como faltantes', () => {
      assert.deepStrictEqual(
        missingEnvVars(
          { DATABASE_URL: '   ', CLERK_SECRET_KEY: '\t', CORS_ORIGIN: ' ', CLERK_AUTHORIZED_PARTIES: '' },
          'production',
        ),
        ['DATABASE_URL', 'CLERK_SECRET_KEY', 'CORS_ORIGIN', 'CLERK_AUTHORIZED_PARTIES'],
      );
    });
  });

  describe('assertValidEnv', () => {
    it('no lanza con un env valido', () => {
      assert.doesNotThrow(() => assertValidEnv(VALID_DEV_ENV, 'development'));
      assert.doesNotThrow(() => assertValidEnv(VALID_PROD_ENV, 'production'));
    });

    it('lanza un error con los nombres de las variables faltantes', () => {
      assert.throws(
        () => assertValidEnv({}, 'development'),
        (error: unknown) => {
          assert.ok(error instanceof Error);
          assert.match(error.message, /DATABASE_URL/);
          assert.match(error.message, /CLERK_SECRET_KEY/);
          assert.match(error.message, /Faltan variables de entorno requeridas/);
          return true;
        },
      );
      assert.throws(
        () => assertValidEnv(VALID_DEV_ENV, 'production'),
        /CORS_ORIGIN, CLERK_AUTHORIZED_PARTIES/,
      );
    });
  });
});
