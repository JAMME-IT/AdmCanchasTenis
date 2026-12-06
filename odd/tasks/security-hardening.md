# security-hardening — P0 + P1 — Feature document

> Branch: `chore/security-hardening`, basada en `chore/testing-ci` (PR #25, todavía abierto).
> Cuando mergeen #25, esta rama se rebasa sobre `main` y el PR de seguridad apunta a `main`.
> Delivery: single-pr (stacked sobre #25 hasta que se mergee).
> Convención: commits en español con jerga técnica en inglés, Conventional Commits, sin `Co-Authored-By`.

## Objective

Implementar dos bloques de seguridad acordados con el PO:

- **P0 — Hardening del API**: headers HTTP, validación estricta, CORS a prueba de config,
  docs fuera de producción, validación de env al boot y `trust proxy`.
- **P1 — Rate limiting, dependencias y CI**: throttling global y en endpoints sensibles,
  `npm audit fix`, gate de auditoría crítica en CI y Dependabot.

Fuera de este trabajo (P2/P3): CSP del front, DB least privilege/RLS, logging estructurado y migración
mayor Nest 11/12 + Swagger 12. Quedan solo como **sugerencias a futuro**, sujetas a aprobación del equipo;
no hay compromiso de implementarlas.

## Problem / Why

El proyecto ya tiene una base sólida (Clerk + guard que relee rol/estado, webhook con firma svix,
CORS allowlist, DTOs con `whitelist`), pero faltan controles de defensa en profundidad:

- Sin `helmet`: faltan headers como `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy` y HSTS.
- Swagger/Scalar (`/api/docs`, `/api/docs.json`) queda público en producción (info disclosure).
- `whitelist: true` descarta campos desconocidos en silencio; conviene rechazarlos.
- Sin validación de env al boot: un faltante explota en runtime con un error críptico.
- Sin `trust proxy`: detrás de un proxy, las IPs reales se resuelven mal.
- Sin rate limiting: fuerza bruta/DoS sobre endpoints autenticados y el webhook.
- `npm audit --omit=dev`: 22 vulnerabilidades (7 moderate, 14 high, 1 critical) al momento del análisis.
  Varias se arreglan con `npm audit fix`; las que piden major (Nest/Swagger 12) quedan documentadas.

## Scope autorizado

### P0
- `apps/api/src/config/security.ts` (nuevo): helpers puros `resolveCorsOrigins`, `docsEnabled`, `parseTrustProxy`.
- `apps/api/src/config/env.ts` (nuevo): `missingEnvVars`, `assertValidEnv`.
- `apps/api/src/config/security.spec.ts` (nuevo).
- `apps/api/src/config/env.spec.ts` (nuevo).
- `apps/api/src/main.ts`: `helmet`, `x-powered-by` off, `ValidationPipe` con `forbidNonWhitelisted`,
  CORS por helper, docs gating, `trust proxy`, `assertValidEnv` al inicio.
- `apps/api/package.json` + `package-lock.json`: `helmet@^8.3.0`; specs nuevos en el script `test`.
- `apps/api/.env.example`: documentar `ENABLE_API_DOCS`, `TRUST_PROXY`, `PORT` y requeridos de producción.

### P1
- `apps/api/package.json` + `package-lock.json`: `@nestjs/throttler@^6.8.0`.
- `apps/api/src/app.module.ts`: `ThrottlerModule.forRoot([{ ttl: 60_000, limit: 100 }])` +
  `ThrottlerGuard` como primer `APP_GUARD`.
- `apps/api/src/usuarios/usuarios.controller.ts`: `@Throttle` 20/min en `POST completar-perfil`.
- `apps/api/src/webhooks/clerk-webhook.controller.ts`: `@Throttle` 60/min en `POST clerk`.
- `.github/workflows/ci.yml`: `permissions: contents: read` + `npm audit --omit=dev --audit-level=critical`.
- `.github/dependabot.yml` (nuevo): npm + github-actions semanal.
- `npm audit fix` (sin `--force`) sobre el lockfile.

### Documentación
- `docs/SECURITY.md` (nuevo): qué se hizo, variables, cambios de comportamiento, riesgos aceptados,
  verificación manual y sugerencias P2/P3 (no aprobadas).
- `README.md`: sección corta de seguridad con link a `docs/SECURITY.md`.
- `odd/tasks/security-hardening.md`: este documento.

## Constraints / decisiones

- **Helmet con CSP deshabilitada**: el API sirve JSON; el único HTML es Scalar (dev-only). La CSP del front
  va en el host (sugerencia P2). Igual se aplican el resto de headers.
- **Env validation hand-rolled**: sin dependencia nueva; `assertValidEnv()` se llama en `bootstrap()`, no al
  importar, para no romper los specs unitarios.
- **Requeridos**: `DATABASE_URL` y `CLERK_SECRET_KEY` siempre; `CORS_ORIGIN` y `CLERK_AUTHORIZED_PARTIES`
  en producción. `CLERK_WEBHOOK_SECRET` queda opcional (el webhook responde 503 si falta, sin vulnerabilidad).
- **CORS**: orígenes explícitos separados por coma; `*` se rechaza siempre; en prod sin `CORS_ORIGIN` falla el boot.
- **Docs**: visibles fuera de producción; en producción solo con `ENABLE_API_DOCS=true`.
- **Trust proxy**: `TRUST_PROXY` acepta `true`, `false`, número o string de Express (`loopback`). Sin valor, no se setea.
- **Rate limiting**: global 100 req/min por IP; `completar-perfil` 20/min; webhook Clerk 60/min.
  `ThrottlerGuard` va antes de auth para limitar también requests sin token.
- **Audit gate**: CI falla solo con severidad `critical` (después del fix no queda ninguna). Los `high`
  restantes son de Nest/Swagger 12 y se documentan como riesgo aceptado hasta que el equipo apruebe P3 (sugerencia, no aprobada).
- **`PORT` configurable**: `PORT` (default `3000`) permite levantar una segunda instancia para smoke
  tests sin pisar el server de desarrollo. No cambia el default.
- **Sin cambios funcionales**: no se toca ningún endpoint exitoso, pantalla ni schema de DB.

## Tasks

| ID | Tarea | Ruta | Trigger |
|---|---|---|---|
| T1 | Feature doc + rama | inline | mecánico |
| T2 | `config/security.ts` + `config/env.ts` + specs | delegate writer A | 2+ archivos no triviales |
| T3 | `main.ts` (helmet, validation, CORS, docs, trust proxy, env) | delegate writer A | mismo writer |
| T4 | `helmet` + specs al test script + `.env.example` | delegate writer A | mismo writer |
| T5 | Verificación P0: `npm test -w api` + `npm run build` | parent | verificación |
| T6 | `@nestjs/throttler` + `app.module.ts` + 2 controllers | delegate writer B | 2+ archivos no triviales |
| T7 | `npm audit fix` + re-audit | delegate writer B | lockfile |
| T8 | CI (`permissions`, audit gate) + Dependabot | delegate writer B | mismo writer |
| T9 | Verificación P1: tests, build, audit, smoke manual | parent | verificación |
| T10 | `docs/SECURITY.md` + README + progress | parent | documentación |
| T11 | Commits work-unit + push + PR nuevo | parent | entrega |

## Acceptance criteria

- `npm test --workspace=api` en verde (incluye `security.spec` y `env.spec`), con `TZ=America/Argentina/Buenos_Aires`.
- `npm test --workspace=web` en verde y `npm run build` OK.
- `npm audit --omit=dev --audit-level=critical` → exit 0.
- `/api/docs` y `/api/docs.json` no se montan en producción (cubierto por `docsEnabled` + spec).
- CORS: `*` rechazado; prod sin `CORS_ORIGIN` falla el boot (specs).
- Respuestas con headers de Helmet y sin `X-Powered-By`.
- Rate limiting: 101 requests/min a `/health` devuelven 429 en la request 101 (verificación manual).
- Sin cambios en `apps/web` ni en el schema/migraciones.
- Documentación completa en `docs/SECURITY.md` + PR.

## Applicable checks

- TDD: specs node:test para los helpers puros (RED → GREEN antes de tocar `main.ts`).
- API: `TZ=America/Argentina/Buenos_Aires npm test --workspace=api`.
- Build: `npm run build` (root, todos los workspaces).
- Seguridad: `npm audit --omit=dev --audit-level=critical`; `npm audit --omit=dev` informativo.
- Smoke manual: headers con `curl -I`, 429 con loop, docs gating con `NODE_ENV=production`.

## Route declaration

- Route: delegated direct, dos writers secuenciales (P0 y P1) por writer trigger (2+ archivos no triviales
  cada uno) y preparation trigger (leer `main.ts`, `app.module.ts` y controllers antes de escribir).
- Delivery strategy: single-pr (stacked over #25).

## Progress

- 2026-12-06: rama `chore/security-hardening` creada desde `chore/testing-ci`. Auditoría inicial:
  `npm audit --omit=dev` → 22 vulns (1 critical, 14 high). Baseline de tests de #25 en verde.
- 2026-12-06 (P0, writer A):
  - `helmet@^8.3.0` instalado con `npm install -w api helmet@^8.3.0` (sin `--force`); toca
    `apps/api/package.json` y `package-lock.json` (solo agrega el paquete).
  - Nuevos helpers puros: `apps/api/src/config/security.ts` (`resolveCorsOrigins`, `docsEnabled`,
    `parseTrustProxy`) y `apps/api/src/config/env.ts` (`missingEnvVars`, `assertValidEnv`).
  - Specs nuevos (node:test + node:assert/strict): `security.spec.ts` (11 tests) y `env.spec.ts`
    (6 tests), ambos en verde; agregados al final del script `test` de `apps/api/package.json`.
  - `apps/api/src/main.ts`: `assertValidEnv()` antes de crear Nest, `x-powered-by` off, `helmet`
    con CSP deshabilitada, `trust proxy` desde `TRUST_PROXY`, CORS por helper, `ValidationPipe`
    con `forbidNonWhitelisted: true`, docs/Scalar montados solo si `docsEnabled()`.
  - `apps/api/.env.example`: documentados `ENABLE_API_DOCS`, `TRUST_PROXY`, requeridos de
    producción y `CLERK_WEBHOOK_SECRET` como opcional (503 sin secreto).
  - Verificación: `TZ=America/Argentina/Buenos_Aires npm test --workspace=api` → exit 0;
    `npm run build --workspace=api` → `tsc` sin errores.
- 2026-12-06 (P1, writer B):
  - `@nestjs/throttler@6.8.0` instalado con `npm install -w api @nestjs/throttler@^6.8.0`
    (`apps/api/package.json` + `package-lock.json`).
  - `apps/api/src/app.module.ts`: `ThrottlerModule.forRoot([{ ttl: 60_000, limit: 100 }])` como
    primer import y `ThrottlerGuard` como primer `APP_GUARD` (antes de `ClerkAuthGuard` y
    `RolesGuard`), para limitar también requests sin token.
  - `usuarios.controller.ts`: `@Throttle({ default: { limit: 20, ttl: 60_000 } })` en
    `POST completar-perfil`. `clerk-webhook.controller.ts`: 60/min en `POST clerk` (sin tocar svix).
  - `npm audit fix` (sin `--force`): el resolver entra en un ciclo entre dos estados irreconciliables
    de `@nestjs/common` (10.4.15 tiene el advisory moderate de RCE por `Content-Type`; 10.4.16–10.4.22
    depende de `file-type@20.4.1`, con advisories moderate de DoS). Se fijó el estado seguro con
    `npm install -w api @nestjs/common@^10.4.22`, eliminando el advisory de RCE. Los `high` restantes
    (Nest 12/Swagger 12/prisma/effect/body-parser/multer/js-yaml/lodash) solo se resuelven con major
    (`--force`) y quedan como riesgo aceptado hasta que el equipo apruebe P3 (sugerencia).
  - `.github/workflows/ci.yml`: `permissions: contents: read` a nivel workflow y
    `npm audit --omit=dev --audit-level=critical` inmediatamente después de `npm ci`.
  - `.github/dependabot.yml` (nuevo): npm semanal (grupo minor/patch, límite 5 PRs) + github-actions semanal.
  - Verificación P1: `TZ=America/Argentina/Buenos_Aires npm test --workspace=api` → exit 0;
    `npm test --workspace=web` → 4 archivos / 24 tests en verde; `npm run build` (root) → exit 0;
    `npm audit --omit=dev --audit-level=critical` → exit 0 (sin `critical`);
    `npm audit --omit=dev` → 15 vulnerabilidades (6 moderate, 9 high, 0 critical).
- 2026-12-06 (verificación parent, P0+P1):
  - `npm ci --dry-run` → exit 0 (lockfile en sync con `package.json`).
  - En vivo `PORT=3100`: headers de Helmet OK y sin `X-Powered-By`; 105 requests a `/health` →
    98×200 + 7×429 con `X-RateLimit-*`; `/api/docs` → 200 en dev.
  - En vivo `NODE_ENV=production` `PORT=3101`: `/api/docs` y `/api/docs.json` → 404.
  - Boot prod sin `CORS_ORIGIN`/`CLERK_AUTHORIZED_PARTIES` → error accionable y exit 1.
  - Se agregó `PORT` configurable (default 3000) a `main.ts` y `.env.example` para correr instancias de
    smoke sin pisar el server de desarrollo del puerto 3000.
  - Documentación final en `docs/SECURITY.md` + sección `## Security` del README.
- 2026-12-06 (entrega): commits `5ccc48f` (P0/P1 API), `1c1e9ac` (CI/Dependabot) y `8d632a8` (docs).
  PR **#26** (https://github.com/JAMME-IT/AdmCanchasTenis/pull/26), stacked sobre `chore/testing-ci` (#25);
  se rebasa y retargetea a `main` cuando #25 se mergee. CI de #26 en verde con el audit gate incluido.
  `main` intacta.
