/**
 * Fail-fast environment validation. Called from `bootstrap()` before Nest is
 * created so a missing secret never reaches runtime with a cryptic error.
 */

export type EnvLike = Record<string, string | undefined>;

export const ALWAYS_REQUIRED_ENV = ['DATABASE_URL', 'CLERK_SECRET_KEY'] as const;
export const PRODUCTION_REQUIRED_ENV = ['CORS_ORIGIN', 'CLERK_AUTHORIZED_PARTIES'] as const;

/** Returns the missing variable names; an empty array means the env is valid. */
export function missingEnvVars(env: EnvLike, nodeEnv: string | undefined): string[] {
  const required: readonly string[] =
    nodeEnv === 'production'
      ? [...ALWAYS_REQUIRED_ENV, ...PRODUCTION_REQUIRED_ENV]
      : [...ALWAYS_REQUIRED_ENV];

  return required.filter((name) => !env[name]?.trim());
}

/** Throws one actionable error listing every missing required variable. */
export function assertValidEnv(
  env: EnvLike = process.env,
  nodeEnv: string | undefined = env.NODE_ENV,
): void {
  const missing = missingEnvVars(env, nodeEnv);
  if (missing.length > 0) {
    throw new Error(
      `Faltan variables de entorno requeridas: ${missing.join(', ')}. ` +
        'Revisa apps/api/.env (o .env.example) y volve a iniciar la API.',
    );
  }
}
