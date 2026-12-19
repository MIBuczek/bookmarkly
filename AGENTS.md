# AGENTS.md

Repository-specific context for OpenHands and other agents.

Start with [docs/project-documentation.md](docs/project-documentation.md) for the system overview, API routes, local workflow, CI/CD, and Azure architecture. The standalone infrastructure graphic is [docs/diagrams/azure-infrastructure.svg](docs/diagrams/azure-infrastructure.svg).

## Project layout

- `apps/mobile` — Expo/React Native app.
- `apps/api` — Express/TypeScript API migrated from `MIBuczek/bookmarly-service`.
- `libs/shared/types` — runtime-agnostic API and domain contracts used by both apps.
- `libs/shared/utils` — shared utilities.

The API source of truth is `apps/api`; do not make changes in the archived legacy backend repository.

## Commands

```bash
npm run api:test
npm run api:test:coverage
npm run verify
npm run test:coverage
```

The API coverage gate is 95% statements, 90% branches, 95% functions, and 95% lines. The mobile/library gate is separate and uses `coverage.config.json`.

## Sign-up invariants

New users use their phone number as the Cosmos document `id` in the `/phone` partition. `userModel.createIfAbsent` resolves concurrent create conflicts by returning the winner. Sign-up is idempotent for an existing phone and resends an OTP instead of returning `409`. Failed OTP or SMS delivery removes the OTP and removes the user only when this request created it. Existing UUID-based users stay compatible; see `docs/phone-uniqueness-migration.md` before cleaning duplicate phones.

## Rate limits

Auth and metadata routes use `apps/api/src/middleware/rate-limit.ts` with configuration in `apps/api/src/config/rate-limit.ts`. Sign-up and sign-in share per-IP and per-phone OTP quotas; verify-code limits count failed attempts only; metadata is limited per IP. Limited responses are `429` with `Retry-After` and a `requestId`. Keep sign-in and sign-up responses generic so they do not reveal whether a phone exists. Limits are in-memory per process and documented in `apps/api/.env.example` and `docs/production-cutover.md`.

## API validation

Write routes use the Zod schemas in `apps/api/src/utils/validation.ts` through `apps/api/src/middleware/validate.ts`. Unknown keys are stripped, server-owned fields such as `id`, `userPhone`, `createdAt`, `updatedAt`, and `tokenVersion` are rejected, and failures return `{ error: 'ValidationError', message: 'Invalid request payload', requestId, details }`. Link updates are also validated in `link.model.ts`. Keep Swagger request schemas aligned with these runtime schemas.

## API tests

`apps/api/src/__test__` holds the integration layer: `api.integration.test.ts` builds the app with `create_app()` from `src/app.ts` and runs real routes, validation, rate limits, and error handling; `api-contract.test.ts` checks that Swagger documents every registered route and that its schemas match `@bookmarkly/shared/types`; `support/in-memory-cosmos.ts` is a deterministic container double that enforces partition scoping, `IfMatch` ETags, and continuation tokens. Mock only Twilio and url-metadata there. Keep the unit tests beside their modules under `src/**/__test__`.

Under `npm run api:test`, Nx wraps `process.emit`, so shutdown tests invoke `process.rawListeners('SIGTERM')` directly instead of `process.emit`.

## Configuration and edge hardening

`apps/api/src/config/env.ts` validates the runtime environment once and fails startup on a missing or invalid value. Tests that change `NODE_ENV` mutate the imported `env` object after module load. `app.ts` applies Helmet security headers and optional CORS from `CORS_ALLOWED_ORIGINS`; `apps/api/nginx/default.conf` mirrors the edge headers, disables server tokens, caps request bodies at `100k`, and bounds proxy timeouts.

## Observability

`apps/api/src/utils/log.ts` writes one JSON object per line and redacts `authorization`, cookie, OTP, password, token, and secret keys; phone numbers become a keyed hash. `apps/api/src/config/telemetry.ts` starts Application Insights only when `APPLICATIONINSIGHTS_CONNECTION_STRING` is set, so tests and local runs stay offline. Add product events with `record_event(name, properties)` and never pass phone numbers or OTPs. See [docs/observability.md](docs/observability.md).

## API errors

`apps/api/src/middleware/error-handler.ts` returns one shape for every error: `{ error, message, requestId, details?, retryAfter? }`. `error` is a status-derived stable code, `requestId` matches the `X-Request-Id` header, and production 500 responses always use `Internal Server Error` while the full error is logged server-side. Unknown routes return JSON 404 through `not_found_handler`. Cosmos and domain not-found errors map to 404; missing payloads stay 400. `GET /api/verify-session` returns 200 with `valid: false` for invalid or revoked tokens, 401 only for a missing or non-Bearer header, and 404 for a valid token whose user was deleted. Keep the Swagger `ErrorResponse` schema, shared `TApiErrorResponse`, and runtime shape aligned.

## Health checks

`GET /api` and `GET /api/health` are liveness checks and stay 200 while the process is up. `GET /api/health/ready` performs a bounded Cosmos container read and returns 503 with the standard error shape when the database is unavailable. App Service uses the readiness path; keep `infra/bicep` and `infra/azure/provision-cli.sh` in sync, and deployment smoke checks wait on readiness before checking liveness.

## Deployment

Production deployment is manual through `.github/workflows/api-deploy.yml`. See [docs/production-cutover.md](docs/production-cutover.md) for deployment, smoke checks, rollback, and legacy repository archival. Azure infrastructure can be provisioned with either Bicep or Azure CLI; see [infra/azure/README.md](infra/azure/README.md).

Never commit or print `.env` files, Azure credentials, Twilio credentials, JWTs, or other secrets. Use the existing GitHub secrets and `.env.example` templates.
