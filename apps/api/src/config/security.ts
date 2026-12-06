/**
 * Pure security configuration helpers. They run in `bootstrap()` and are unit
 * tested without booting Nest or touching the database.
 */

const DEV_ORIGIN = 'http://localhost:5173';

/** Splits CORS_ORIGIN into a normalized allowlist. Fails closed on "*". */
export function resolveCorsOrigins(
  raw: string | undefined,
  nodeEnv: string | undefined,
): string[] {
  const origins = (raw ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);

  if (origins.includes('*')) {
    throw new Error('CORS_ORIGIN no puede ser *: usa una lista explicita de origenes');
  }

  if (nodeEnv === 'production' && origins.length === 0) {
    throw new Error('CORS_ORIGIN es obligatorio en produccion');
  }

  return origins.length > 0 ? origins : [DEV_ORIGIN];
}

/** API docs are dev-only unless explicitly enabled (ENABLE_API_DOCS=true). */
export function docsEnabled(
  rawFlag: string | undefined,
  nodeEnv: string | undefined,
): boolean {
  if (nodeEnv !== 'production') {
    return true;
  }
  return rawFlag?.trim().toLowerCase() === 'true';
}

/** Express `trust proxy` value from TRUST_PROXY. */
export function parseTrustProxy(
  raw: string | undefined,
): boolean | number | string | undefined {
  const value = raw?.trim();
  if (!value) {
    return undefined;
  }
  if (value === 'true') {
    return true;
  }
  if (value === 'false') {
    return false;
  }
  if (/^\d+$/.test(value)) {
    return Number(value);
  }
  return value;
}
