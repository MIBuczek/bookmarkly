# Production cutover

This runbook moves the production API from `MIBuczek/bookmarly-service` to the monorepo-built API in `apps/api`.

## Current status

The repository-side deployment automation and health checks are ready. The production cutover has **not** been verified yet:

- `AZURE_CREDENTIALS` must be a complete service-principal JSON secret (`clientId`, `clientSecret`, `subscriptionId`, `tenantId`). The previous deploy run failed before login because `clientId` and `tenantId` were missing.
- Confirm that the existing `bookmarklyregistry` ACR and `bookmarkly-service` App Service are present and reachable from the deployment subscription. From the current workspace, `bookmarklyregistry.azurecr.io` did not resolve, so confirm the registry name before running the deploy.
- Do not archive `MIBuczek/bookmarly-service` until the smoke checks below pass.

## Fixed values

| Setting               | Value                                                                         |
| --------------------- | ----------------------------------------------------------------------------- |
| App Service           | `bookmarkly-service`                                                          |
| Container registry    | `bookmarklyregistry`                                                          |
| API image             | `bookmarklyregistry.azurecr.io/bookmarkly-service`                            |
| Nginx image           | `bookmarklyregistry.azurecr.io/bookmarkly-nginx`                              |
| Production API URL    | `https://bookmarkly-service-cfbxg3edg9d5hnh9.westeurope-01.azurewebsites.net` |
| Mobile production URL | `EXPO_PUBLIC_API_URL` unchanged, ending in `/api`                             |

If any target name differs, set repository variables instead of editing the workflow: `ACR_NAME`, `APP_SERVICE_NAME`, `API_IMAGE_NAME`, `NGINX_IMAGE_NAME`, and `API_BASE_URL`. The workflow falls back to the values above when a variable is not set.

Do not change `EXPO_PUBLIC_API_URL` during this cutover. The production hostname stays the same.

## Before deploying

1. Authenticate to Azure and ACR:

   ```bash
   az login
   az acr login --name bookmarklyregistry
   ```

2. Record the currently deployed API image tag. This is the rollback target:

   ```bash
   az acr repository show-tags \
     --name bookmarklyregistry \
     --repository bookmarkly-service \
     --orderby time_desc \
     --top 10 \
     -o table
   ```

   Save the current tag in the deployment record. The last known old backend revision is `168c511` (old repository `main`, 2026-01-17), but confirm the actual ACR tag before relying on it.

3. Confirm the App Service is running and record its current container configuration:

   ```bash
   az webapp show --name bookmarkly-service --resource-group <resource-group> --query state -o tsv
   az webapp config container show --name bookmarkly-service --resource-group <resource-group> -o json
   ```

4. Run the duplicate-phone audit and cleanup in [phone-uniqueness-migration.md](phone-uniqueness-migration.md). Every phone must have exactly one user document before the cutover.

5. Run the dependency audit and record the result in the deployment record:

   ```bash
   npm run api:audit
   ```

   The gate fails on high or critical production findings. `npm audit --omit=dev` still lists dev-only packages because the workspace is hoisted, so cross-check any moderate finding against the production tree before accepting it:

   ```bash
   npm ls --omit=dev --workspace @bookmarkly/api --all --json
   ```

## Rate limits

The API ships with in-memory rate limits for auth and metadata. Defaults are documented in `apps/api/.env.example` and can be overridden with App Service settings:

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

The OTP cooldown and daily cap apply only when an OTP is actually sent. The limits are per API process. The current App Service plan runs one instance, so the in-memory store is sufficient. If the app scales out, move the limiter to a shared store such as Redis before increasing instance count.

After deployment, confirm a limited endpoint returns `429` and a `Retry-After` header. Use verify-code with a dedicated test phone rather than exhausting production SMS. Check the App Service logs for `app:rate-limit` hits.

## Security headers and CORS

The API sets Helmet security headers and removes `X-Powered-By`; the Nginx front container adds the matching edge headers, hides the server version, caps request bodies at `100k`, and bounds proxy timeouts. Leave `CORS_ALLOWED_ORIGINS` empty unless a browser client calls the API from another origin. Set it to a comma-separated list of exact origins in that case. `SWAGGER_SERVER_URL` is optional and defaults to the current host.

## Deploy

The workflow is manual so a production change cannot start by accident. It validates the API, builds and pushes both images, renders the production compose file, deploys to the App Service, and runs the public smoke checks.

1. Open **Actions → API Deploy → Run workflow**.
2. Select `main`.
3. Set `confirmation` to `deploy`.
4. Optionally set `image_tag`; leave it empty to use the commit SHA.
5. Run the workflow and wait for the `Deploy API` job.

Equivalent CLI command:

```bash
gh workflow run api-deploy.yml --ref main -f confirmation=deploy
gh run watch
```

The workflow writes the deployed image tag to the job summary. Record it for rollback.

## Smoke checks

The workflow checks these automatically:

| Check                            | Expected                                              |
| -------------------------------- | ----------------------------------------------------- |
| `GET /api`                       | `200` with `{"status":"ok"}`                          |
| `GET /api/health/ready`          | `200` with `{"status":"ok"}`; App Service health path |
| `GET /api/health`                | `200` with `{"status":"ok"}` (liveness)               |
| `GET /api-docs/`                 | `200` Swagger UI                                      |
| `GET /api/links` without a token | `401` JSON with `error`, `message`, `requestId`       |
| `GET /api/does-not-exist`        | `404` JSON with `error: NotFound` and `X-Request-Id`  |

Then verify the mobile flows against the deployed API. Use a dedicated test phone number and a real OTP from Twilio; do not commit or print credentials.

| Flow           | Request                                                                                                    |
| -------------- | ---------------------------------------------------------------------------------------------------------- |
| Sign-up        | `POST /api/sign-up` with `{ "user": { ... } }`                                                             |
| Sign-in        | `POST /api/sign-in` with `{ "phone": "+..." }`                                                             |
| Verify code    | `POST /api/verify-code` with `{ "phone": "+...", "otp": "..." }`                                           |
| Verify session | `GET /api/verify-session` with `Authorization: Bearer <token>`                                             |
| User settings  | `PATCH /api/user-settings` with a bearer token                                                             |
| Metadata       | `POST /api/generate-metadata` with a bearer token                                                          |
| Links          | `POST /api/links`, `GET /api/links`, `PATCH /api/links/{id}`, `DELETE /api/links/{id}` with a bearer token |

Run the same flows from the mobile app in production mode and confirm that `EXPO_PUBLIC_API_URL` still points at the existing hostname. Check App Service logs and the workflow smoke output for unexpected errors.

## Rollback

Rollback deploys an existing image tag without rebuilding. The previous tag is the one recorded before the cutover.

1. Run **Actions → API Deploy → Run workflow**.
2. Set `confirmation` to `deploy`.
3. Set `rollback_tag` to the previous tag.
4. Run the workflow and verify the same smoke checks.

Equivalent CLI command:

```bash
gh workflow run api-deploy.yml --ref main \
  -f confirmation=deploy \
  -f rollback_tag=<previous-tag>
gh run watch
```

If the workflow cannot be used, restore the previous compose file through the App Service deployment mechanism used for the previous release. Do not delete the previous image tags from ACR until the new deployment is verified.

## Archive the old repository

Only after the deployment and mobile smoke checks pass:

1. Add a migration note to `MIBuczek/bookmarly-service` pointing to `apps/api` in this repository and this runbook.
2. Archive `MIBuczek/bookmarly-service` in GitHub repository settings.
3. Confirm this repository's README and AGENTS.md point to `apps/api`.

Keep the old repository readable after archiving so existing links and deployment history remain available.
