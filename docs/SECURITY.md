# Seguridad — hardening P0 + P1

> Rama: `chore/security-hardening` (stacked sobre `chore/testing-ci`, PR #25).
> Alcance: **P0 (hardening del API)** + **P1 (rate limiting, dependencias y CI)**.
> Fuera de este trabajo: P2 (CSP del front, DB least privilege/RLS, logging estructurado) y P3 (migración
> mayor Nest 11/12 + Swagger 12). Quedan solo como **sugerencias a futuro**, sujetas a que el equipo las
> apruebe. Ver §8.

Este documento explica **qué se cambió, por qué, cómo se verificó y qué riesgos quedan aceptados**.
Está pensado para que un compañero pueda revisar el PR sin reconstruir el contexto.

---

## 1. Resumen ejecutivo

| Bloque | Qué hace | Riesgo para el proyecto |
|---|---|---|
| **P0** | Headers HTTP, validación estricta, CORS fail-closed, docs fuera de prod, env fail-fast, `trust proxy` | Bajo: no cambia endpoints exitosos ni la UI |
| **P1** | Rate limiting global + endpoints sensibles, `npm audit fix`, gate de auditoría, Dependabot | Bajo–medio: 429 bajo abuso y parches de dependencias |

**No se tocó** `apps/web`, el schema de la base, migraciones ni lógica de negocio.

---

## 2. P0 — Hardening del API

### 2.1 Archivos

| Archivo | Cambio |
|---|---|
| `apps/api/src/config/security.ts` (nuevo) | Helpers puros: `resolveCorsOrigins`, `docsEnabled`, `parseTrustProxy` |
| `apps/api/src/config/env.ts` (nuevo) | `missingEnvVars`, `assertValidEnv` (fail-fast) |
| `apps/api/src/config/security.spec.ts` (nuevo) | 11 tests de los helpers |
| `apps/api/src/config/env.spec.ts` (nuevo) | 6 tests de validación de env |
| `apps/api/src/main.ts` | `helmet`, `x-powered-by` off, `ValidationPipe` estricto, CORS, docs gating, `trust proxy`, `PORT` |
| `apps/api/package.json` + `package-lock.json` | `helmet@^8.3.0`; specs nuevos en el script `test` |
| `apps/api/.env.example` | `ENABLE_API_DOCS`, `TRUST_PROXY`, `PORT`, requeridos de producción |

### 2.2 Comportamiento nuevo

1. **Headers de seguridad (Helmet)**: `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`,
   `Referrer-Policy: no-referrer`, `Strict-Transport-Security`, `Cross-Origin-Opener-Policy`,
   `X-DNS-Prefetch-Control`, etc. Se eliminó `X-Powered-By`.
   - La **CSP de Helmet queda deshabilitada a propósito**: el API sirve JSON; el único HTML es Scalar
     (dev-only) y la CSP del front se define en el host (sugerencia P2, ver §8).
2. **Validación estricta**: `ValidationPipe` ahora usa `whitelist: true` +
   `forbidNonWhitelisted: true` + `transform: true`. Un body con campos desconocidos responde **400**
   en vez de descartarlos en silencio.
3. **CORS fail-closed**: `CORS_ORIGIN` se separa por coma y se recorta; `*` se rechaza **siempre**;
   en producción, si no hay orígenes, el boot falla. En dev, sin la variable, cae a
   `http://localhost:5173`.
4. **Docs fuera de producción**: `/api/docs` y `/api/docs.json` se montan solo si
   `docsEnabled(ENABLE_API_DOCS, NODE_ENV)` → en producción requieren `ENABLE_API_DOCS=true`.
   Sin el flag, responden **404** (verificado).
5. **Env fail-fast**: antes de crear Nest se valida el entorno. Requeridos siempre:
   `DATABASE_URL`, `CLERK_SECRET_KEY`. Requeridos en producción: `CORS_ORIGIN`,
   `CLERK_AUTHORIZED_PARTIES`. Si falta alguno, el proceso no arranca y muestra una lista accionable.
6. **`trust proxy`**: `TRUST_PROXY` acepta `true`, `false`, un número o un string de Express
   (`loopback`, `10.0.0.0/8`). Sin valor, no se setea (comportamiento anterior).
7. **`PORT`**: el API escucha en `PORT` (default `3000`). Útil para correr una segunda instancia
   (por ejemplo, para smoke tests) sin pisar el server de desarrollo.

### 2.3 Variables de entorno

| Variable | Requerida | Default | Notas |
|---|---|---|---|
| `DATABASE_URL` | Siempre | — | Pooler de Supabase (runtime) |
| `CLERK_SECRET_KEY` | Siempre | — | Verificación de tokens |
| `CORS_ORIGIN` | **Producción** | `http://localhost:5173` | Lista separada por coma; `*` se rechaza |
| `CLERK_AUTHORIZED_PARTIES` | **Producción** | `http://localhost:5173` | Orígenes del session token |
| `CLERK_JWT_KEY` | No | — | PEM para verificación networkless (recomendado) |
| `CLERK_WEBHOOK_SECRET` | No | — | Si falta, `/api/webhooks/clerk` responde **503** |
| `ENABLE_API_DOCS` | No | `false` en prod | `true` habilita Scalar/spec en producción |
| `TRUST_PROXY` | No | sin setear | Saltos de proxy confiables; **importante detrás de Nginx/Render** |
| `PORT` | No | `3000` | Puerto HTTP del API |

---

## 3. P1 — Rate limiting, dependencias y CI

### 3.1 Rate limiting (`@nestjs/throttler@6.8.0`)

- `ThrottlerModule.forRoot([{ ttl: 60_000, limit: 100 }])` en `app.module.ts`.
- `ThrottlerGuard` registrado como **primer `APP_GUARD`**, antes de `ClerkAuthGuard` y `RolesGuard`.
  Así también se limitan requests **sin token**.
- Límites específicos:
  - `POST /api/usuarios/completar-perfil`: **20/min**.
  - `POST /api/webhooks/clerk`: **60/min** (la verificación svix no se tocó).
- Respuesta: `429 Too Many Requests` con headers `X-RateLimit-Limit`, `X-RateLimit-Remaining`,
  `X-RateLimit-Reset`.

> **Deploy detrás de un proxy**: setear `TRUST_PROXY` con la cantidad de saltos confiables para que el
> throttler use la IP real y no la del proxy.

### 3.2 Dependencias (`npm audit`)

Estado inicial (`npm audit --omit=dev`): **22 vulnerabilidades (7 moderate, 14 high, 1 critical)**.
Estado final: **15 (6 moderate, 9 high, 0 critical)**.

Se aplicó `npm audit fix` **sin `--force`**. Detalle importante para el revisor:

- El resolver de npm **oscila** entre dos estados de `@nestjs/common` dentro de la línea 10.4:
  - `10.4.15` tiene un advisory **moderate de RCE** por `Content-Type`.
  - `10.4.16`–`10.4.22` dependen de `file-type@20.4.1`, con advisories **moderate de DoS**.
  - `npm audit fix` alterna entre ambos y re-agrega/quita los mismos paquetes.
- Se fijó el estado más seguro con `npm install -w api @nestjs/common@^10.4.22` (dentro del rango
  existente `^10.4.0`, **sin `--force`**): se elimina el RCE y queda el DoS de `file-type` en un path
  de uploads que este API **no usa**.
- La vulnerabilidad **critical** (`cross-spawn`, command injection en Windows vía el CLI de Prisma)
  quedó resuelta; el gate de CI exige **0 critical**.

### 3.3 CI y cadena de suministro

- `.github/workflows/ci.yml`:
  - `permissions: contents: read` a nivel workflow (mínimo privilegio).
  - Step `npm audit --omit=dev --audit-level=critical` inmediatamente después de `npm ci`.
  - Se mantienen `TZ=America/Argentina/Buenos_Aires`, `prisma generate`, tests de API, build y tests web.
- `.github/dependabot.yml` (nuevo): actualizaciones semanales de **npm** (grupo minor/patch, máximo 5 PRs)
  y de **github-actions**.

---

## 4. Cambios de comportamiento para el equipo

| Antes | Ahora |
|---|---|
| Campos extra en un body se ignoraban | **400** |
| `/api/docs` público también en prod | **404** en prod salvo `ENABLE_API_DOCS=true` |
| Env faltante explotaba en runtime | El boot falla con la lista de variables faltantes |
| Sin límite de requests | 100/min global; 20/min alta de perfil; 60/min webhook |
| `X-Powered-By` presente | Eliminado |
| Sin headers de seguridad | Helmet (nosniff, frame-options, referrer-policy, HSTS, etc.) |

**Nada de esto cambia la UI ni los flujos exitosos.** El único impacto para un developer es que el
`.env` local debe tener `DATABASE_URL` y `CLERK_SECRET_KEY` (ya los tiene) y, en producción, también
`CORS_ORIGIN` y `CLERK_AUTHORIZED_PARTIES`.

---

## 5. Verificación (evidencia observada)

### 5.1 Automatizada

| Comando | Resultado |
|---|---|
| `TZ=America/Argentina/Buenos_Aires npm test --workspace=api` | **exit 0** (incluye 11 + 6 specs nuevos) |
| `npm test --workspace=web` | **4 archivos / 24 tests** en verde |
| `npm run build` (root) | **exit 0** (`api` tsc, `web` vite, `shared` tsc) |
| `npm audit --omit=dev --audit-level=critical` | **exit 0** (0 critical) |
| `npm ci --dry-run` | **exit 0** (lockfile en sync con `package.json`) |

### 5.2 Smoke manual en vivo

Se levantó una instancia en `PORT=3100` (sin tocar el server de desarrollo que ya estaba en `3000`):

- **Headers**: se observaron `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`,
  `Referrer-Policy: no-referrer`, `Strict-Transport-Security`, `Cross-Origin-Opener-Policy`,
  `X-DNS-Prefetch-Control: off`, etc. **No** apareció `X-Powered-By`.
- **Rate limiting**: 105 requests a `/health` → **98 × 200 + 7 × 429** (las primeras 100 de la ventana
  pasan; las siguientes reciben 429). Headers `X-RateLimit-Limit: 100`, `X-RateLimit-Remaining`,
  `X-RateLimit-Reset: 60`.
- **Docs en dev**: `GET /api/docs` → **200**.
- **Docs en producción** (`NODE_ENV=production`, `PORT=3101`): `GET /api/docs` → **404** y
  `GET /api/docs.json` → **404**.
- **Fail-fast de env** (`NODE_ENV=production` sin `CORS_ORIGIN` ni `CLERK_AUTHORIZED_PARTIES`):
  el proceso no arranca y muestra
  `Faltan variables de entorno requeridas: CORS_ORIGIN, CLERK_AUTHORIZED_PARTIES...`.

### 5.3 Cómo reproducirlo

```powershell
# Tests
$env:TZ='America/Argentina/Buenos_Aires'; npm test --workspace=api
npm test --workspace=web
npm run build
npm audit --omit=dev --audit-level=critical

# Smoke de headers + rate limiting en una instancia aparte
$env:PORT=3100; npm run start:dev --workspace=api
# en otra terminal:
curl.exe -I http://localhost:3100/health
1..105 | % { curl.exe -s -o NUL -w "%{http_code}`n" http://localhost:3100/health } | Group-Object

# Docs gating en producción
$env:NODE_ENV='production'; $env:PORT=3101
$env:CORS_ORIGIN='http://localhost:5173'; $env:CLERK_AUTHORIZED_PARTIES='http://localhost:5173'
npm run start:dev --workspace=api
curl.exe -o NUL -w "%{http_code}`n" http://localhost:3101/api/docs   # 404
```

---

## 6. Riesgos aceptados (audit restante)

`npm audit --omit=dev` → **15 vulnerabilidades (6 moderate, 9 high, 0 critical)**.
Ninguna es explotable directamente en los flujos actuales, pero quedan documentadas:

| Paquete | Severidad | Por qué queda | Mitigación actual |
|---|---|---|---|
| `@nestjs/platform-express`, `@nestjs/core` | high/moderate | Fix requiere Nest 12 (major) | Sugerencia P3 (no aprobada) |
| `body-parser` | high | Vía `@nestjs/platform-express`; DoS con bodies comprimidos/límites inválidos | Rate limiting 100/min + límite default 100 kb de Express |
| `multer` | high | Vía `@nestjs/platform-express`; el API **no tiene uploads** | Path no usado |
| `@nestjs/swagger`, `js-yaml`, `lodash` | high | Fix requiere Swagger 12 (major) | Los docs están **apagados en producción**; el código de generación no corre |
| `prisma`, `@prisma/config`, `effect` | high | Toolchain de Prisma; el fix propuesto es Prisma 6 (downgrade major) | Solo CLI/dev; monitorear patch 7.x |
| `@nestjs/schedule`, `uuid` | moderate | Fix requiere `@nestjs/schedule@12` (major) | `uuid` no está en el path de requests |
| `file-type` | moderate | Vía `@nestjs/common@10.4.22`; path de uploads no usado | Path no usado |
| `qs` | moderate | Parser de query de Express | Sin entrada directa controlada por el usuario en el API |

**Decisión**: no usar `npm audit fix --force` (rompería Nest/Swagger/schedule). La migración mayor
queda como **sugerencia P3** (no aprobada); si el equipo la encara, se valida con la suite completa.

---

## 7. Operación / deploy

1. Definir en producción: `DATABASE_URL`, `CLERK_SECRET_KEY`, `CORS_ORIGIN`,
   `CLERK_AUTHORIZED_PARTIES`.
2. Detrás de un proxy (Nginx, Render, etc.): setear `TRUST_PROXY` con los saltos correctos.
3. No habilitar `ENABLE_API_DOCS` en producción salvo para una revisión puntual.
4. Revisar semanalmente los PRs de Dependabot.
5. Correr `npm audit --omit=dev` antes de cada release y actualizar §6 si cambia.

---

## 8. Sugerencias a futuro (no forman parte de este trabajo)

> Estos puntos **no están aprobados ni agendados**. Se listan solo como ideas por si el equipo decide
> encararlos más adelante. No hay compromiso de implementación en esta rama ni en el corto plazo.

### Sugerencia P2
- **CSP y headers del front en el host** (Vercel/Netlify/`_headers`): `default-src 'self'`,
  `connect-src` API + Clerk, `script-src` Clerk, `style-src` compatible con el `<style>` inline de
  `Skeleton`, `frame-ancestors 'none'`. Requiere definir el host de deploy.
- Documentar que `VITE_*` es público y nunca lleva secretos.
- DB: usuario de aplicación con least privilege (hoy es el owner `postgres`) y evaluar RLS en Supabase.
- Logging estructurado con redacción de `Authorization`/tokens y correlation ID (se solapa con ACT-52).

### Sugerencia P3
- **Nest 10 → 11/12 + Swagger 12** (y evaluar `@nestjs/schedule@12` y un patch de Prisma 7) para cerrar
  los highs que no tienen fix no-breaking. Plan separado, con QA completo.

---

## 9. Referencias

- Feature doc ODD: `odd/tasks/security-hardening.md`.
- Cambios P0: `apps/api/src/main.ts`, `apps/api/src/config/{security,env}.ts`, specs.
- Cambios P1: `apps/api/src/app.module.ts`, `apps/api/src/usuarios/usuarios.controller.ts`,
  `apps/api/src/webhooks/clerk-webhook.controller.ts`, `.github/workflows/ci.yml`, `.github/dependabot.yml`.
- PR: se completa al abrirlo (stacked sobre #25).
