# Bookmarkly project documentation

Bookmarkly is a bookmark manager with an Expo/React Native mobile app and an Express/TypeScript API in one Nx monorepo. The API and mobile app share contracts from `libs/shared/types`; the API runs as a multi-container App Service deployment with Nginx in front.

This document is the entry point for understanding the project. For the Azure design rationale, see [azure-infrastructure-proposal.md](azure-infrastructure-proposal.md). For the production cutover procedure, see [production-cutover.md](production-cutover.md). The standalone infrastructure graphic is [diagrams/azure-infrastructure.svg](diagrams/azure-infrastructure.svg).

## System context

![Bookmarkly Azure production infrastructure](diagrams/azure-infrastructure.svg)

```mermaid
flowchart LR
  Mobile[Expo mobile app] -->|HTTPS /api| App[App Service: Nginx + API]
  App -->|Cosmos DB SQL API| Cosmos[(Cosmos DB)]
  App -->|SMS OTP| Twilio[Twilio]
  App -->|logs and metrics| Monitor[Log Analytics and Application Insights]
  GH[GitHub Actions] -->|OIDC| Entra[Microsoft Entra ID]
  Entra -->|AcrPush| ACR[Azure Container Registry]
  Entra -->|Website Contributor| App
  GH -->|deploy compose| App
  App -->|AcrPull via managed identity| ACR
  App -->|secrets via managed identity| KV[Key Vault]
```

## Repository map

| Path                  | Responsibility                                                                               |
| --------------------- | -------------------------------------------------------------------------------------------- |
| `apps/mobile`         | Expo app, Expo Router routes, app-local screens, assets, locales, and Expo configuration.    |
| `apps/api`            | Express/TypeScript API, Cosmos DB models, Twilio OTP, Swagger, Dockerfile, and Nginx config. |
| `libs/shared/types`   | Runtime-agnostic domain and API contracts used by both apps.                                 |
| `libs/shared/utils`   | Pure helpers, constants, and theme tokens.                                                   |
| `libs/data-access`    | API clients, Redux slices/store, and persistence.                                            |
| `libs/ui`             | Presentational components and primitives.                                                    |
| `libs/features/auth`  | Sign-in, sign-up, verification, auth providers, and auth guard.                              |
| `libs/features/links` | Dashboard/details screens, link forms, and link hooks.                                       |
| `infra/bicep`         | Bicep templates and modules for the Azure baseline.                                          |
| `infra/azure`         | Bash provisioning options, shared defaults, and usage notes.                                 |
| `docs`                | Project, migration, cutover, and infrastructure documentation.                               |
| `.github/workflows`   | API CI and manual production deployment workflows.                                           |

## Applications

### Mobile app

- Expo SDK 57, React Native 0.86, React 19.2, Expo Router.
- Redux Toolkit with redux-persist for auth, links, and user settings.
- NativeWind/Tailwind CSS for styling.
- iOS and Android only; web support is not part of the SDK 57 target.
- API URL comes from `EXPO_PUBLIC_API_URL` in `apps/mobile/.env.development` and `apps/mobile/.env.production`.

```bash
npx nx run mobile:start
npx nx run mobile:ios
npx nx run mobile:android
```

### API

- Express 5, TypeScript, Node 24.
- Cosmos DB SQL API for users, OTPs, and links.
- Twilio for SMS OTP delivery.
- JWT bearer authentication with a server-side token version for revocation.
- Zod validation for write request bodies and path params, with unknown keys stripped and server-owned fields rejected.
- Swagger UI at `/api-docs/`; the generated spec is `apps/api/dist/swagger.json`.
- Helmet security headers and an optional CORS allowlist; Nginx adds edge headers, body-size limits, and proxy timeouts.
- Liveness checks at `/api` and `/api/health`; readiness at `/api/health/ready` verifies Cosmos DB.

```bash
npm run api:dev
npm run api:build
npm run api:test
npm run api:test:coverage
```

The API parses and validates the environment once in `apps/api/src/config/env.ts` and exits at startup if a required value is missing or invalid. Cosmos DB startup creates the database and containers when they do not exist.

## API routes

All routes are mounted under `/api`.

| Method   | Route                    | Auth   | Purpose                                                    |
| -------- | ------------------------ | ------ | ---------------------------------------------------------- |
| `GET`    | `/api`                   | No     | Health check.                                              |
| `GET`    | `/api/health`            | No     | Liveness check for App Service and deployment smoke tests. |
| `GET`    | `/api/health/ready`      | No     | Readiness check that verifies Cosmos DB connectivity.      |
| `POST`   | `/api/sign-up`           | No     | Create a user or resend an OTP for an existing phone.      |
| `POST`   | `/api/sign-in`           | No     | Request an OTP; response is generic for unknown phones.    |
| `POST`   | `/api/verify-code`       | No     | Verify the OTP and return a JWT and user.                  |
| `GET`    | `/api/verify-session`    | Bearer | Validate the current JWT and return the user.              |
| `PATCH`  | `/api/user-settings`     | Bearer | Merge user settings.                                       |
| `POST`   | `/api/generate-metadata` | Bearer | Fetch preview metadata for a URL.                          |
| `GET`    | `/api/links`             | Bearer | List one page of the current user's links.                 |
| `POST`   | `/api/links`             | Bearer | Create a link for the current user.                        |
| `PATCH`  | `/api/links/:id`         | Bearer | Update one of the current user's links.                    |
| `DELETE` | `/api/links/:id`         | Bearer | Delete one of the current user's links.                    |

The authenticated routes derive the user's phone from the JWT; clients do not send `userPhone` for create or update operations.

`GET /api/links` is cursor-paginated: it returns links newest first, accepts `limit` (1-100, default 20) and `continuationToken`, and answers with `{ count, links, continuationToken }` where `count` is the size of this page and a `null` token marks the last page. Pass the token back unchanged; it is opaque and URL-encoded on the wire.

Link updates and settings updates use Cosmos ETags. The API reads the document, then replaces it with `IfMatch` on the ETag it just read. If another writer changed the document in between, Cosmos answers `412` and the API returns `409 Conflict` so the client can reload and retry instead of silently overwriting the other change.

New users use their phone number as the Cosmos document `id`, so a second create for the same phone fails atomically. Sign-up reads first, creates if absent, and resolves a concurrent `409` by returning the winner. It is idempotent for an existing phone: the profile is unchanged and a new OTP is sent instead of a `409`. If OTP creation or SMS delivery fails, sign-up deletes the OTP and deletes the user only when this request created it. Existing UUID-based users remain compatible. See [phone-uniqueness-migration.md](phone-uniqueness-migration.md) for the duplicate audit and cleanup procedure.

JWTs carry a `version` claim that must match the current `User.tokenVersion`. Protected routes and `/api/verify-session` read the user on each request and reject stale versions, so `revokeTokens()` invalidates existing tokens immediately on their next use rather than waiting for the 24-hour expiry. This adds one Cosmos read per authenticated request. Tokens issued before the claim was introduced are rejected and require a fresh sign-in.

The API drains gracefully. On `SIGTERM` or `SIGINT` it stops accepting connections, closes idle keep-alive sockets, disposes the Cosmos client, and exits; a 10 second deadline forces a non-zero exit if a connection refuses to close. See `apps/api/src/shutdown.ts`.

API tests come in two layers. Unit tests mock the models and middleware. Integration tests in `apps/api/src/__test__` build the app with `create_app()` and run real routes, validation, rate limits, and error handling against `InMemoryContainer` (`apps/api/src/__test__/support/in-memory-cosmos.ts`), a deterministic Cosmos stand-in that enforces partition scoping, ETag preconditions, and continuation tokens; only Twilio and url-metadata are stubbed. `apps/api/src/__test__/api-contract.test.ts` checks that Swagger documents every registered route and that its schemas match `@bookmarkly/shared/types`. CI runs all of them through `npm run api:test:coverage`.

Write endpoints validate body and path params with Zod before their controllers run. Unknown fields are stripped, client attempts to set server-owned fields such as `id`, `userPhone`, `createdAt`, `updatedAt`, or `tokenVersion` are rejected, and validation failures return a stable `ValidationError` response with `details`. Link updates are validated again in the model. `TUpdateLink` excludes `id`, `userPhone`, `createdAt`, and `updatedAt`, and the mobile link service strips those fields before sending an update.

## API error responses

All API errors use one JSON shape:

```json
{
  "error": "NotFound",
  "message": "Route not found",
  "requestId": "8f7c1e0a-2b4d-4a6e-9c3f-1d2e3f4a5b6c"
}
```

`error` is a stable code, `message` is safe to show to the user, and `requestId` matches the `X-Request-Id` header and server logs. Validation errors add `details` with `path` and `message`. Rate-limited responses add `retryAfter` seconds.

| Code                  | Status | Meaning                                               |
| --------------------- | ------ | ----------------------------------------------------- |
| `BadRequest`          | 400    | Invalid input or malformed JSON.                      |
| `Unauthorized`        | 401    | Missing, invalid, expired, or revoked authentication. |
| `NotFound`            | 404    | Unknown route or missing record.                      |
| `PayloadTooLarge`     | 413    | Request body exceeds the limit.                       |
| `UnprocessableEntity` | 422    | Syntactically valid but unprocessable input.          |
| `TooManyRequests`     | 429    | Rate limit exceeded; see `retryAfter`.                |
| `ValidationError`     | 400    | Zod validation failure with `details`.                |
| `InternalServerError` | 500    | Unexpected failure; details stay in server logs.      |
| `BadGateway`          | 502    | Upstream metadata fetch failed.                       |
| `ServiceUnavailable`  | 503    | Temporary dependency or authentication outage.        |
| `GatewayTimeout`      | 504    | Upstream metadata fetch timed out.                    |

In production, 500 responses always return `Internal Server Error`; the full error and request ID are logged server-side. Unknown routes return JSON 404. Missing records return 404, while missing payloads return 400. `GET /api/verify-session` returns 200 with `valid: false` for invalid, expired, revoked, or malformed tokens, 401 when the `Authorization` header is missing or not Bearer, and 404 when a valid token belongs to a deleted user.

## Rate limits and abuse controls

Auth and metadata routes use an in-memory fixed-window limiter in `apps/api/src/middleware/rate-limit.ts`, configured by `apps/api/src/config/rate-limit.ts` and the `*_RATE_LIMIT_*`, `OTP_*`, and `VERIFY_CODE_*` variables in `apps/api/.env.example`.

- Sign-up and sign-in share a per-IP request budget. The per-phone OTP cooldown and daily cap apply only when an OTP is actually sent, so unknown sign-in phones do not consume a real user's quota.
- Verify-code counts failed attempts per phone and per IP, so repeated failures cause a temporary lockout. Successful verification does not consume the failure budget.
- Metadata requests are limited per IP.
- Limited requests return `429` with `Retry-After` and rate-limit headers.
- Sign-in returns `200` whether or not the phone exists, and sign-up uses the same message for new and existing phones, so neither endpoint reveals account existence.
- Limits are per API process. A multi-instance deployment needs a shared store such as Redis.
- `TRUST_PROXY=1` lets Express use the client address forwarded by Nginx. Set `TRUST_PROXY=false` only when the API is directly exposed.

## Security headers and CORS

Helmet in `apps/api/src/app.ts` sets HSTS, a content security policy, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, and a cross-origin resource policy, and removes `X-Powered-By`. The CSP permits the inline assets used by Swagger UI. The Nginx front container repeats the edge headers, sets `server_tokens off`, limits request bodies to `100k`, and bounds proxy timeouts.

CORS is off by default. Set `CORS_ALLOWED_ORIGINS` to a comma-separated list of exact origins to allow browser clients from another origin; allowed preflights return `204`, and other origins receive no CORS headers. `SWAGGER_SERVER_URL` optionally overrides the Swagger server URL; the default `/` uses the current host.

## Data model

Cosmos DB database: `bookmarkly-db`.

| Container | Partition key | Contents                                                                                                        |
| --------- | ------------- | --------------------------------------------------------------------------------------------------------------- |
| `users`   | `/phone`      | User profile, settings, token version, timestamps. New documents use the phone as their `id`.                   |
| `otps`    | `/phone`      | HMAC-SHA256 OTP hash, expiry, used flag, attempt count. TTL is set to one hour in the infrastructure templates. |
| `links`   | `/userPhone`  | URL, title, description, image, logo, author, source, tags, read state, comments, timestamps.                   |

The API creates the database and containers on startup. The Bicep and CLI provisioning options also declare them so a new environment is deterministic.

## Shared contracts and boundaries

- `@bookmarkly/shared/types` is the only shared package consumed by both apps.
- `@bookmarkly/data-access` owns API calls and Redux state for the mobile app.
- `@bookmarkly/ui` is presentational; it must not own feature screens or API calls.
- Feature code lives in `@bookmarkly/features/auth` and `@bookmarkly/features/links`.
- Nx tags enforce dependency direction through `@nx/enforce-module-boundaries`. Do not deep-import another project's `src`.

## Local development

Requirements:

- Node 24 (`nvm use`).
- npm.
- Docker for the container workflow.
- Cosmos DB and Twilio credentials for live API calls.

```bash
nvm use
npm ci
npm start
```

For the API:

```bash
cp apps/api/.env.example apps/api/.env
# Fill COSMOS_ENDPOINT, COSMOS_KEY, JWT_SECRET, and Twilio values.
npm run api:dev
```

The API listens on `http://localhost:3000` by default. Nginx proxies `/api` and `/api-docs` to the API in the container stack.

Local container stack:

```bash
cp apps/api/.env.example apps/api/.env
# Fill the values in apps/api/.env.
docker compose -f apps/api/docker-compose.yml -f apps/api/docker-compose.override.yml up --build
```

The base compose file resolves without a local `.env`:

```bash
docker compose -f apps/api/docker-compose.yml config
```

## Testing and quality gates

| Scope                 | Command                                                | Gate                                                                                                               |
| --------------------- | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| Mobile and libraries  | `npm run test:coverage`                                | Merged coverage ratchet in `coverage.config.json`; program target 95% statements/lines/functions and 90% branches. |
| API                   | `npm run api:test:coverage`                            | Separate 95/90/95/95 gate in `apps/api/jest.config.js`.                                                            |
| All affected projects | `npm run verify`                                       | `nx affected -t lint test typecheck`; also the pre-push hook.                                                      |
| Build                 | `npm run api:build`                                    | TypeScript build plus Swagger generation.                                                                          |
| Docker                | `docker compose -f apps/api/docker-compose.yml config` | Compose validation.                                                                                                |

Current baseline: the mobile/library suite has 286 tests across 7 projects; the API has 327 tests across 29 suites with 98.57% statement, 91.1% branch, 99.42% function, and 98.72% line coverage. The pre-push hook runs the affected gate.

## CI/CD

### API CI

`.github/workflows/api-ci.yml` runs on pull requests and `main` pushes that touch the API, shared types, or workspace manifests. It:

1. installs with `npm ci` on Node 24;
2. runs API and shared-type lint and typecheck;
3. builds the API and Swagger spec;
4. runs the API coverage gate;
5. runs shared-type tests;
6. uploads `api-coverage` and `api-swagger` artifacts;
7. validates the compose file and builds both Docker images.

### API Deploy

`.github/workflows/api-deploy.yml` is manual (`workflow_dispatch`) and requires `confirmation=deploy`. It validates the API, logs in to Azure, builds and pushes immutable `bookmarkly-service:<tag>` and `bookmarkly-nginx:<tag>` images, renders the production compose file, deploys to the App Service, and smoke-tests:

- `/api/health/ready` returns `{"status":"ok"}`;
- `/api/health` returns 200 (liveness);
- `/api` returns 200;
- `/api-docs/` returns 200;
- `/api/links` returns 401 without a token.

The `rollback_tag` input deploys an existing tag without rebuilding. Keep the previous tag in the deployment summary before promoting a new release.

## Azure production infrastructure

The target baseline is a Linux App Service running two containers:

- `bookmarkly-nginx` exposes port 80 and proxies to the API;
- `bookmarkly-service` runs the Express API on port 3000.

| Resource             | Default name             | Notes                                                                           |
| -------------------- | ------------------------ | ------------------------------------------------------------------------------- |
| Resource group       | `rg-bookmarkly-prod`     | Production scope.                                                               |
| ACR                  | `bookmarklyregistry`     | Admin disabled; images tagged with the commit SHA.                              |
| App Service plan     | `asp-bookmarkly-prod`    | Linux `P0v3` for a single instance; `P1v3` plus a slot for higher availability. |
| App Service          | `bookmarkly-service`     | Keeps the existing mobile API hostname.                                         |
| Cosmos DB            | `cosmos-bookmarkly-prod` | Database `bookmarkly-db`; autoscale 400–4000 RU/s by default.                   |
| Key Vault            | `kv-bookmarkly-prod`     | `COSMOS-KEY`, `JWT-SECRET`, `TWILIO-AUTH-TOKEN`.                                |
| Log Analytics        | `log-bookmarkly-prod`    | 30-day retention.                                                               |
| Application Insights | `appi-bookmarkly-prod`   | Workspace-based telemetry.                                                      |

The App Service uses a system-assigned managed identity:

- `AcrPull` on the ACR;
- `Key Vault Secrets User` on the Key Vault.

GitHub Actions should use OIDC with an Entra federated credential. The legacy `AZURE_CREDENTIALS` service-principal JSON is supported by the current workflow but must include `clientId`, `clientSecret`, `subscriptionId`, and `tenantId`.

## Provisioning options

Both options create the same baseline. See [infra/azure/README.md](../infra/azure/README.md) for prerequisites, permissions, and environment variables.

### Bicep

```bash
export JWT_SECRET='...'
export TWILIO_AUTH_TOKEN='...'
export TWILIO_ACCOUNT_SID='...'
export TWILIO_PHONE_NUMBER='+...'
./infra/azure/provision-bicep.sh
```

Files: `infra/bicep/main.bicep`, `infra/bicep/prod.bicepparam`, and `infra/bicep/modules/`.

### Azure CLI

```bash
export JWT_SECRET='...'
export TWILIO_AUTH_TOKEN='...'
export TWILIO_ACCOUNT_SID='...'
export TWILIO_PHONE_NUMBER='+...'
./infra/azure/provision-cli.sh
```

The CLI script reuses existing resources where possible and creates missing ones. Do not run it blindly against an existing production resource group; review the target names first.

## Operations

- Liveness: `GET https://<app-hostname>/api/health`.
- Readiness: `GET https://<app-hostname>/api/health/ready` (checks Cosmos DB).
- Swagger: `GET https://<app-hostname>/api-docs/`.
- Logs: JSON lines on stdout, collected by App Service and queryable in Log Analytics.
- Metrics: App Insights requests, dependencies, failures, and response times.
- Tracing: `requestId` on every response header, log line, and error body. See [observability.md](observability.md) for log fields, KQL queries, and the alert commands.
- Recommended alerts: health-check failure, 5xx rate above 5%, CPU above 80%, Cosmos DB 429 responses, and deployment failures.
- Rollback: deploy the previous immutable image tag through the API Deploy workflow, or swap the previous App Service slot once slots are introduced.

## Security

- Never commit `.env` files or Azure/Twilio secrets. Use `.env.example` for templates.
- Keep ACR admin disabled and pull through managed identity.
- Store runtime secrets in Key Vault and reference them from App Service settings.
- Use HTTPS only, minimum TLS 1.2, disabled FTP, and `alwaysOn`.
- Use OIDC or a least-privilege service principal for GitHub Actions.
- Do not archive `MIBuczek/bookmarly-service` until production mobile flows pass.

## Current production status

The repository-side cutover is merged:

- PR #57: deploy workflow, health checks, production compose template, and runbook;
- PR #58: infrastructure proposal, Bicep, and Azure CLI provisioning options.

The actual production deployment is still blocked:

- Azure credentials or OIDC are not configured;
- `bookmarklyregistry.azurecr.io` is not confirmed from the workspace;
- the existing production API returns 503;
- mobile smoke tests and legacy-repository archival are pending.

Issue #47 remains open until the deployment, smoke tests, and archival are complete. Umbrella issue #40 stays `in_progress` until then.

## Documentation index

- [Azure infrastructure proposal](azure-infrastructure-proposal.md) — target design, identity, networking, cost, and decisions.
- [Production cutover](production-cutover.md) — deploy, smoke, rollback, and archive procedure.
- [Nx migration baseline](nx-migration-baseline.md) — Phase 0 baseline and CI timing.
- [Phone uniqueness migration](phone-uniqueness-migration.md) — duplicate-phone audit, cleanup, and sign-up verification.
- [Infrastructure provisioning](../infra/azure/README.md) — Bicep and CLI usage.
- [Infrastructure graphic](diagrams/azure-infrastructure.svg) — standalone SVG.
