# Bookmarkly API

Express/TypeScript backend for Bookmarkly, imported from `MIBuczek/bookmarly-service`.

## Local setup

Copy `.env.example` to `.env` and fill in the Cosmos DB, Twilio, and JWT values. The API validates the environment once at startup and exits when a required value is missing or invalid. From the repository root:

```bash
npm install
npm run api:dev
```

The API listens on `http://localhost:3000` by default; routes are mounted under `/api` and Swagger is available at `/api-docs`.

## API contracts

Request and response contracts live in `libs/shared/types` and are imported by both the API and mobile app. The shared barrel exports user, settings, link, OTP, auth payload, and auth response types.

`UserSettings.notification` is the Expo permission status string (`granted`, `denied`, or `undetermined`), not a boolean. The API model and Swagger schema use the same value, so the mobile sign-up payload round-trips without conversion.

`TCreateLink` contains the client-supplied link fields. `userPhone`, `id`, `createdAt`, and `updatedAt` are server-owned and are not part of create or update payloads. `TUpdateLink` therefore excludes all four fields; the mobile link service strips them before sending a partial update.

Write endpoints validate their body and path params with Zod before the controller runs. Unknown keys are stripped, server-owned keys are rejected, and failures return HTTP 400 with `{ "error": "ValidationError", "message": "Invalid request payload", "requestId": "...", "details": [{ "path": "...", "message": "..." }] }`. Link updates are validated again in the model as a final defence. The Swagger request schemas and the runtime schemas cover the same fields.

## Error responses

Every API error uses the same JSON shape:

```json
{
  "error": "NotFound",
  "message": "Route not found",
  "requestId": "8f7c1e0a-2b4d-4a6e-9c3f-1d2e3f4a5b6c"
}
```

`error` is a stable code for client branching, `message` is safe to display or log, and `requestId` matches the `X-Request-Id` response header and server logs. Validation errors add a `details` array with `path` and `message` entries. Rate-limited responses add `retryAfter` seconds.

| Code                  | Status | Meaning                                                 |
| --------------------- | ------ | ------------------------------------------------------- |
| `BadRequest`          | 400    | Invalid input or malformed JSON.                        |
| `Unauthorized`        | 401    | Missing, invalid, expired, or revoked authentication.   |
| `Forbidden`           | 403    | Authenticated but not allowed.                          |
| `NotFound`            | 404    | Unknown route or missing record.                        |
| `Conflict`            | 409    | State conflict.                                         |
| `PayloadTooLarge`     | 413    | Request body exceeds the limit.                         |
| `UnprocessableEntity` | 422    | Syntactically valid but unprocessable input.            |
| `TooManyRequests`     | 429    | Rate limit exceeded; see `retryAfter`.                  |
| `ValidationError`     | 400    | Zod validation failure with `details`.                  |
| `InternalServerError` | 500    | Unexpected server failure; details stay in server logs. |
| `BadGateway`          | 502    | Upstream metadata fetch failed.                         |
| `ServiceUnavailable`  | 503    | Temporary dependency or authentication outage.          |
| `GatewayTimeout`      | 504    | Upstream metadata fetch timed out.                      |

In production, 500 responses always return `Internal Server Error`; the full error and request ID are logged server-side. Unknown routes return JSON 404 instead of Express HTML. `GET /api/verify-session` returns 200 with `valid: false` for invalid, expired, revoked, or malformed tokens, 401 when the `Authorization` header is missing or not Bearer, and 404 when a valid token belongs to a deleted user.

`POST /api/generate-metadata` only fetches public HTTP and HTTPS URLs on default ports. It rejects credentials, localhost, private/link-local/metadata addresses, and caps redirects, fetch time, and response size to limit SSRF and resource-exhaustion risk.

Sign-up creates users with the phone number as the Cosmos document `id`, so the same phone cannot create two users even under concurrent requests. Sign-up is idempotent for an existing phone: it leaves the profile unchanged and sends a new OTP instead of returning `409`. If OTP creation or SMS delivery fails, the API deletes the OTP and deletes the user only when this request created it. Existing users with UUID document IDs remain compatible. See [docs/phone-uniqueness-migration.md](../../docs/phone-uniqueness-migration.md) for the duplicate-phone audit and cleanup procedure.

OTP codes are generated with `crypto.randomInt`, stored only as HMAC-SHA256 hashes, and use one deterministic OTP document per phone. Requesting a new code deletes every previous OTP document for that phone, so old codes cannot be reused.

JWTs include `version`, `iss=bookmarkly-api`, and `aud=bookmarkly-app`; verification restricts the algorithm to HS256. Protected routes and `/api/verify-session` load the user and reject tokens whose version no longer matches `User.tokenVersion`. Revocation through `revokeTokens()` therefore takes effect on the next request, at the cost of one Cosmos read per authenticated request. Tokens issued before this change lack the required claims and are rejected, so clients re-authenticate once after deployment.

## Security headers and CORS

Helmet sets HSTS, a content security policy, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, and a cross-origin resource policy. It also removes the `X-Powered-By` header. Swagger UI gets a CSP that permits its inline assets.

The Nginx front container repeats the edge headers, hides the server version with `server_tokens off`, caps request bodies at `100k`, and bounds proxy connect, send, and read timeouts.

CORS is disabled by default. Set `CORS_ALLOWED_ORIGINS` to a comma-separated list of exact browser origins when a separate web client calls the API. Preflight requests for an allowed origin return `204`; other origins receive no CORS headers. `SWAGGER_SERVER_URL` optionally sets an absolute Swagger server URL; the default `/` uses the current host.

## Rate limits and abuse controls

The API uses an in-memory fixed-window limiter in `apps/api/src/middleware/rate-limit.ts`. Auth responses are generic: sign-in returns `200` whether or not the phone exists, and sign-up returns the same message for new and existing phones.

| Setting                         | Default  | Scope                                             |
| ------------------------------- | -------- | ------------------------------------------------- |
| `AUTH_RATE_LIMIT_WINDOW_MS`     | 900000   | Window for sign-up and sign-in per IP.            |
| `AUTH_RATE_LIMIT_MAX`           | 20       | Sign-up plus sign-in requests per IP and window.  |
| `OTP_SEND_COOLDOWN_MS`          | 60000    | Minimum delay between OTP sends for one phone.    |
| `OTP_DAILY_LIMIT`               | 5        | OTP sends per phone and daily window.             |
| `OTP_DAILY_WINDOW_MS`           | 86400000 | Daily OTP window.                                 |
| `VERIFY_CODE_PHONE_WINDOW_MS`   | 900000   | Window for failed verify-code attempts per phone. |
| `VERIFY_CODE_PHONE_MAX`         | 10       | Failed verify-code attempts per phone and window. |
| `VERIFY_CODE_IP_MAX`            | 30       | Failed verify-code attempts per IP and window.    |
| `METADATA_RATE_LIMIT_WINDOW_MS` | 60000    | Metadata request window per IP.                   |
| `METADATA_RATE_LIMIT_MAX`       | 30       | Metadata requests per IP and window.              |
| `TRUST_PROXY`                   | 1        | Trusted proxy hops; `false` disables proxy trust. |

The OTP cooldown and daily cap share one store across sign-up and sign-in and apply only when an OTP is actually sent. Verify-code limits count failed responses only, so a successful verification does not consume the failure budget. Limited requests return `429` with `Retry-After`, `RateLimit-Limit`, `RateLimit-Remaining`, and `RateLimit-Reset` headers and `{ error: 'TooManyRequests', message, requestId, retryAfter }`.

Limits are per API process. A multi-instance deployment needs a shared store such as Redis; the current App Service deployment uses one instance.

## Tests

```bash
npm run api:test
npm run api:test:coverage
```

Jest injects dummy Cosmos, JWT, and Twilio values, so no local `.env` is required for tests.

`npm run api:test:coverage` writes `apps/api/coverage` and enforces the equivalent program target in `apps/api/jest.config.js`: 95% statements, 90% branches, 95% functions, and 95% lines. API coverage is kept separate from the mobile/library merged gate. CI publishes it as the `api-coverage` artifact; `npx nx build api` produces the Swagger spec uploaded as `api-swagger`.

Use `npm run api:build`, `npm run api:lint`, and `npm run api:typecheck` for the other Nx targets.

## Docker

The API image builds from the repository root so npm can resolve the workspace and the shared types project:

```bash
docker build -f apps/api/Dockerfile -t bookmarkly-service:local .
```

For a production-style tag:

```bash
docker build -f apps/api/Dockerfile -t bookmarklyregistry.azurecr.io/bookmarkly-service:$IMAGE_TAG .
```

Build the Nginx image separately:

```bash
docker build -f apps/api/nginx/Dockerfile -t bookmarkly-nginx:local apps/api/nginx
```

Copy the environment template, fill in Cosmos DB and Twilio values, then start the local API and Nginx stack:

```bash
cp apps/api/.env.example apps/api/.env
docker compose -f apps/api/docker-compose.yml -f apps/api/docker-compose.override.yml up --build
```

The API exposes `GET /api` and `GET /api/health` as unauthenticated liveness checks, and `GET /api/health/ready` as an unauthenticated readiness check that verifies Cosmos DB connectivity. Nginx listens on port 80 and proxies `/api` and `/api-docs` to the API on port 3000. The base compose file resolves without a local `.env`:

```bash
docker compose -f apps/api/docker-compose.yml config
```

The API container runs the compiled `apps/api/dist` output. The image installs only the API workspace's production dependencies; the shared types package is compiled during the build stage.

`.github/workflows/api-ci.yml` validates API and shared-type changes and builds both Docker images. It does not push images or deploy. Production deployment is a separate manual workflow, `.github/workflows/api-deploy.yml`; see [docs/production-cutover.md](../../docs/production-cutover.md) for deployment, smoke checks, rollback, and archive steps, and [docs/azure-infrastructure-proposal.md](../../docs/azure-infrastructure-proposal.md) for the target Azure infrastructure proposal and [infra/azure/README.md](../../infra/azure/README.md) for the Bicep and Azure CLI provisioning options. The compose files retain the existing `bookmarklyregistry` and `bookmarkly-service` names as deployment templates.
