# testing-ci-vitest — Tests de API en CI + Vitest en el front — Feature document

> Branch: `chore/testing-ci`, basada en `main` (1c95e50).
> Convención: commits en español con jerga técnica en inglés, Conventional Commits, sin `Co-Authored-By`.
> Delivery: single-pr. No toca `main`; el PR queda abierto para revisión del equipo.

## Objective

Cerrar la brecha de calidad del repo:

1. Correr los specs existentes de la API en el workflow de CI (hoy el CI solo buildea).
2. Incorporar **Vitest + Testing Library** en `apps/web` con tests unitarios y de componentes sobre la lógica
   pura y los primitives de feedback.
3. Dejar documentado cómo correr los tests en local (para la prueba manual del equipo).

## Problem / Why

- El CI (`ci.yml`) hace `npm ci → prisma generate → build` y **no ejecuta tests**. Un bug de lógica pasa el
  pipeline porque solo compila.
- `apps/web` no tiene runner unitario. Solo existe Playwright (`e2e/auth.spec.ts`), sin script npm y fuera del CI.
- Los specs de la API dependen de la zona horaria del club (ART). En Ubuntu/UTC fallan tests de fechas, por eso
  el workflow debe fijar `TZ=America/Argentina/Buenos_Aires` para que el verde sea reproducible.

## Scope autorizado

- `.github/workflows/ci.yml`
- `apps/web/package.json`
- `package-lock.json` (vía `npm install -D -w web ...`)
- `apps/web/vitest.config.ts` (nuevo)
- `apps/web/tests/setup.ts` (nuevo)
- `apps/web/tests/lib-fecha.test.ts` (nuevo)
- `apps/web/tests/lib-whatsapp.test.ts` (nuevo)
- `apps/web/tests/lib-api.test.ts` (nuevo)
- `apps/web/tests/feedback.test.tsx` (nuevo)
- `README.md` (sección Tests)
- `odd/tasks/testing-ci-vitest.md` (este documento)

Fuera de alcance: código de `apps/api`, cambios de comportamiento del front, Playwright en CI (requiere Clerk +
API viva), hardening de seguridad (va en una rama siguiente).

## Constraints / decisiones

- **Versiones compatibles con Vite 5**: `vitest@^3.2.7` (Vitest 4/5 exige Vite 6+), `jsdom@^26.1.0`,
  `@testing-library/react@^16.3.3`, `@testing-library/dom@^10.4.2`, `@testing-library/jest-dom@^6.10.0`
  (jest-dom 8 exige Vitest 5). Instalar con `npm install -D -w web ...` para actualizar el lockfile raíz.
- **Tests fuera de `src`**: viven en `apps/web/tests/`, así `tsc` (include: `src`) no los typechequea en el build
  de producción y el bundle no los toca.
- **`globals: false`**: imports explícitos desde `vitest`; el setup hace `cleanup` manual de Testing Library.
- **TZ del CI**: `env: TZ: America/Argentina/Buenos_Aires` a nivel job; sin eso, los specs de fechas de la API
  fallan en UTC (verificado: en local con ART pasan 100%).
- **Orden del CI**: `npm ci → prisma generate → npm test -w api → npm run build → npm test -w web`.
- **Playwright**: se agrega script `test:e2e` para uso manual, pero **no** entra al CI todavía (necesita stack
  vivo y Clerk). Se documenta como prueba manual.

## Tasks

| ID | Tarea | Ruta | Trigger |
|---|---|---|---|
| T1 | Feature doc + rama | inline | mecánico |
| T2 | Deps + `vitest.config.ts` + `setup.ts` en `apps/web` | delegate writer | 2+ archivos no triviales |
| T3 | Tests de `lib/fecha.ts` y `lib/whatsapp.ts` | delegate writer | mismo writer |
| T4 | Test de `lib/api.ts` (headers, query, envelope de error) | delegate writer | mismo writer |
| T5 | Test de `Feedback.tsx` (StatusPill, CuotaProgress, ErrorCard) | delegate writer | mismo writer |
| T6 | CI: `TZ` + `npm test -w api` + `npm test -w web` | delegate writer | mismo writer |
| T7 | README sección Tests | delegate writer | mismo writer |
| T8 | Verificación: `npm test -w web`, `npm run build`, `npm test -w api` | parent | verificación |

## Acceptance criteria

- `npm test --workspace=web` corre Vitest en verde con al menos 4 archivos de test.
- `npm run build --workspace=web` sigue pasando y no incluye tests en el bundle.
- `npm test --workspace=api` sigue en verde (con `TZ=America/Argentina/Buenos_Aires`).
- El workflow de CI ejecuta ambos tests y fija la TZ.
- El PR no toca código de `apps/api` ni el comportamiento del front.

## Applicable checks

- Test-first: los tests nuevos son la unidad de trabajo; se escriben antes de tocar el CI y se observa rojo/verde
  cuando aplique (lógica pura). Runner web: `npm test --workspace=web` (Vitest).
- API: `npm test --workspace=api` con `TZ=America/Argentina/Buenos_Aires`.
- Build: `npm run build --workspace=web`.
- Estructural: `git diff --stat` limitado a las superficies autorizadas.

## Route declaration

- Route: delegated direct (un bounded writer para 2+ archivos no triviales).
- Trigger evidence: writer trigger (8 archivos nuevos/editados) + preparation trigger (leer `api.ts`,
  `Feedback.tsx` y el workflow antes de escribir).
- Delivery strategy: single-pr (forecast < 400 líneas autoradas).

## Progress

- 2026-12-05: baseline verificado. `npm test --workspace=api` con `TZ=ART` → exit 0. Rama `chore/testing-ci`
  creada desde `main` (1c95e50). `ProximosPasos.txt` restaurado (era una prueba).
- 2026-12-05: T2–T7 implementados. Instaladas devDeps en `web` (`vitest@3.2.7`, `jsdom@26.1.0`,
  `@testing-library/react@16.3.3`, `@testing-library/dom@10.4.2`, `@testing-library/jest-dom@6.10.0`);
  scripts `test`, `test:watch`, `test:e2e`; `vitest.config.ts` + `tests/setup.ts`; 4 archivos de test
  (fecha, whatsapp, api, Feedback). CI con `TZ` a nivel job, `npm test -w api` antes del build y
  `npm test -w web` al final. README con sección `## Tests` (TZ en Linux/macOS y PowerShell).
- Verificación observada: `npm test --workspace=web` → 4 archivos, 24 tests, todos en verde;
  `npm run build --workspace=web` → `tsc && vite build` OK (solo warning preexistente de chunk >500 kB);
  `npm test --workspace=api` con `TZ=America/Argentina/Buenos_Aires` → exit 0.
  `git status`/`git diff --stat` limitados a las superficies autorizadas (sin cambios en `apps/api`).
- 2026-12-05: entrega. Commit `3d7af0e` (`test(ci): suma los specs de la API al CI y agrega Vitest en el front`)
  y PR **#25** (https://github.com/JAMME-IT/AdmCanchasTenis/pull/25), abierto contra `main` para revisión del
  equipo. `main` local intacta.
- 2026-12-05: verificación manual del PO: API en verde, web 24/24 y **E2E en verde** tras `npx playwright install`.
  Se documentó en el README que los browsers de Playwright son **test-only** (no los baja `npm install` y no los
  necesita dev/build/runtime); el install queda como paso manual previo al E2E. CI del PR #25 en verde.
