# AGENTS.md

Prompt Reasoning Engine — pnpm workspace (Node 24, TypeScript 5.9). Frontend:
`artifacts/prompt-engine` (React + Vite + wouter + TanStack Query). API:
`artifacts/api-server` (Express 5). Schema + DB access: `lib/db` (Drizzle ORM + Postgres).
AI calls go through `lib/integrations-openrouter-ai` (OpenRouter, OpenAI-compatible — one
key for every model vendor).

## Running it here (Base44 sandbox)

```
docker compose -f docker-compose.base44.yml up -d --build
```

- Preview entry point: host port **3000** → Vite dev server (inside the container it
  listens on `22503` because `vite.config.ts` requires `PORT`/`BASE_PATH`).
- API: host port **8080** → Express (`tsx watch`).
- `deps` performs the single `pnpm install --frozen-lockfile` for the whole workspace.
  Both app services wait for it: pnpm keeps `node_modules` inside each package, so two
  concurrent installers would fight over the same directories.
- `migrate` runs `drizzle-kit push` once, before the API starts. After editing
  `lib/db/src/schema/*`, re-run it:
  `docker compose -f docker-compose.base44.yml run --rm migrate`
- Postgres data lives in the `pgdata` volume. Never delete it to refresh dependencies.
- **pnpm must be 10.x.** The repo relies on `onlyBuiltDependencies` in
  `pnpm-workspace.yaml`, which pnpm 11+ no longer honours — under a newer pnpm the
  esbuild postinstall is skipped and the API build fails. Pinned in `package.json`
  (`packageManager`) and `Dockerfile.base44`.

## Sandbox-only overrides (gated on `BASE44_PREVIEW_MODE === "1"`)

- `artifacts/prompt-engine/vite.config.ts` registers `server.proxy['/api']` pointing at
  `$API_PROXY_TARGET` (compose passes `http://api:8080`). Single-origin wiring: both the
  generated API client and the SSE `POST /api/sessions/:id/iterate` call use relative
  `/api/...` URLs, so the browser has to reach the API through port 3000. With the flag
  unset no proxy is registered and Replit's own application router keeps working.
- Vite already sets `host: '0.0.0.0'` and `allowedHosts: true`, so the proxied preview
  hostname is accepted without further changes.

## Environment variables

- `DATABASE_URL` — local Postgres, set inline in compose (not a secret).
- `OPENROUTER_API_KEY` — the single AI credential. Every model (GPT, Claude, Gemini,
  Llama, DeepSeek, ...) is reached through OpenRouter's OpenAI-compatible API, so one key
  covers all vendors. It is an app secret delivered to `/run/base44/app.env` (the last
  `env_file:` entry, so dashboard values always win). The API boots without it: the
  Settings page then reports "No API key" and generation fails with a provider 401.
- `OPENROUTER_BASE_URL` — public endpoint (`https://openrouter.ai/api/v1`), set in the api
  service's `environment:`; `lib/integrations-openrouter-ai/src/client.ts` falls back to it
  when unset.
- Model slugs are OpenRouter namespaced ids (`google/gemini-2.5-flash`,
  `anthropic/claude-sonnet-4.5`, `openai/gpt-5`, ...). `normalizeModel()` in
  `artifacts/api-server/src/lib/ai.ts` falls back to the default for legacy values that
  carry no `vendor/` prefix.

## Verification

- Whole-chain check: `curl -s localhost:3000/api/healthz` → `{"status":"ok"}`
  (preview port → Vite proxy → Express).
- `docker compose -f docker-compose.base44.yml ps` for health; `... logs -f web|api` for logs.
- Healthchecks use `node -e fetch(...)`: the Node base image has no curl/wget, and neither
  service reads any file on disk without querying the DB.
- Live reload: `web` uses Vite HMR, `api` uses `tsx watch`. `tsx` is a dev dependency of
  `@workspace/scripts`, which is why compose invokes it via
  `pnpm --filter @workspace/scripts exec tsx watch`; api-server's own `dev` script only
  builds once (`esbuild`) and then starts, with no watcher.
- Prompt generation needs a real `OPENROUTER_API_KEY` — without one the API still boots,
  but the provider answers 401 and the UI shows "Generation failed".

## Build gotchas

- `pnpm run build` = `pnpm run typecheck` (root `tsc --build` over the project references in
  `tsconfig.json`, then the per-artifact typechecks) followed by each package's build.
- `lib/integrations-openai-ai-react` imports `react` at runtime, so it must declare `react` and
  `@types/react` in `devDependencies`. The root `.npmrc` sets `autoInstallPeers=false`, so a bare
  `peerDependencies` entry is never linked and `typecheck:libs` fails with `Cannot find module
  'react'` plus a cascade of "implicitly has an 'any' type" errors in the audio hooks. Adding
  either entry also means regenerating `pnpm-lock.yaml`: the `deps` service installs with
  `--frozen-lockfile` (`pnpm install --lockfile-only` inside a service container regenerates it).
- Vite's dev server does not typecheck, so a type error only shows up in `pnpm run build` /
  `pnpm run typecheck` — run one of them after touching shared types.
