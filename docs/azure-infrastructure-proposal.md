# Azure infrastructure proposal

Status: proposal for review. This document describes the target Azure shape for the Bookmarkly API and the safest path from the current cutover blocker to a production deployment. It does not provision resources by itself.

## Goals

- Run the monorepo-built API image in production without changing the existing mobile API hostname.
- Preserve the existing Cosmos DB data and Twilio/JWT configuration.
- Keep deployment credentials short-lived and least-privileged.
- Make every release traceable to an immutable image tag and reversible.
- Start with the smallest reliable production footprint, then add private networking and staging isolation when they are justified.

## Recommended approach: phased cutover

### Phase 1 — unblock and cut over

Reuse the existing App Service, ACR, Cosmos DB account, and production hostname. Fix the deployment identity, build and push the monorepo images, deploy through the existing multi-container App Service, and run the smoke checks.

This is the lowest-risk path because it preserves:

- the production hostname used by `EXPO_PUBLIC_API_URL`;
- the existing Cosmos DB data;
- the existing Twilio sender and OTP behavior;
- the existing App Service DNS name.

### Phase 2 — make the environment reproducible

Add Bicep (or Terraform) for the resource group, ACR, App Service plan, App Service, Key Vault, Cosmos DB, and monitoring. Add a staging slot and a separate staging database. Move secrets from plain App Service settings to Key Vault references.

### Phase 3 — network isolation

Add VNet integration, private endpoints for ACR, Cosmos DB, and Key Vault, private DNS, and tighter inbound controls. This is only worth the operational cost once the public cutover is stable.

## Target architecture

```mermaid
flowchart LR
  Mobile[Expo mobile app] -->|HTTPS /api| App[App Service\nbookmarkly-service]
  GH[GitHub Actions] -->|OIDC| Entra[Microsoft Entra ID]
  Entra -->|AcrPush| ACR[Azure Container Registry]
  GH -->|Website Contributor| App
  App -->|managed identity AcrPull| ACR
  App -->|managed identity| KV[Key Vault]
  App -->|Cosmos DB SQL API| Cosmos[Cosmos DB\nbookmarkly-db]
  App -->|SMS OTP| Twilio[Twilio]
  App -->|logs and metrics| Log[Log Analytics\nApplication Insights]
```

The App Service runs two containers from the same compose file:

- `bookmarkly-service` — Express API on port 3000;
- `bookmarkly-nginx` — reverse proxy on port 80, exposing `/api` and `/api-docs`.

App Service terminates public TLS and forwards traffic to Nginx. The API container is never exposed directly.

## Resource shape

Use the existing names where they exist. Do not recreate the App Service under a new name unless the mobile production URL is being changed deliberately.

| Resource                | Proposed name                                          | SKU / setting                                                          | Purpose                              |
| ----------------------- | ------------------------------------------------------ | ---------------------------------------------------------------------- | ------------------------------------ |
| Resource group          | `rg-bookmarkly-prod`                                   | —                                                                      | Production resources                 |
| Container registry      | `bookmarklyregistry` (existing) or `bookmarklyacrprod` | Standard; Premium only if private endpoints are needed                 | API and Nginx images                 |
| App Service plan        | `asp-bookmarkly-prod`                                  | Linux Premium v3 `P1v3`; `P0v3` for a lower-cost single-instance start | Hosts the multi-container web app    |
| App Service             | `bookmarkly-service` (existing)                        | Linux, multi-container, system-assigned identity                       | Public API hostname                  |
| Deployment slot         | `staging`                                              | Same plan                                                              | Pre-production verification and swap |
| Cosmos DB               | existing account, database `bookmarkly-db`             | Autoscale 400–4000 RU/s, or serverless for low traffic                 | Users, OTPs, links                   |
| Key Vault               | `kv-bookmarkly-prod`                                   | Standard                                                               | Cosmos key, JWT secret, Twilio token |
| Log Analytics           | `log-bookmarkly-prod`                                  | Pay-as-you-go, 30-day retention                                        | Container and platform logs          |
| Application Insights    | `appi-bookmarkly-prod`                                 | Workspace-based                                                        | Request and dependency telemetry     |
| ACR diagnostic settings | —                                                      | Send to Log Analytics                                                  | Push/pull audit and failures         |

The App Service hostname is derived from the app name. Keeping `bookmarkly-service` avoids a mobile release just to change `EXPO_PUBLIC_API_URL`.

## Identity and access

### GitHub Actions

Prefer OpenID Connect over a long-lived service-principal secret:

1. Create an Entra app registration for GitHub Actions.
2. Add a federated credential for `repo:MIBuczek/bookmarkly:environment:production`.
3. Grant it:
   - `AcrPush` on the ACR;
   - `Website Contributor` on the App Service (or a custom role limited to deployment operations).
4. Configure the workflow with `permissions: id-token: write` and `azure/login@v2` using `client-id`, `tenant-id`, and `subscription-id`.

The current `AZURE_CREDENTIALS` secret is the immediate blocker: it is missing `clientId` and `tenantId`. Either replace it with a complete service-principal JSON object or migrate to OIDC. OIDC is preferred because there is no client secret to rotate.

### Runtime identity

Enable a system-assigned managed identity on the App Service and grant:

- `AcrPull` on the ACR;
- `Key Vault Secrets User` on the Key Vault;
- Cosmos DB data-plane access when the API is migrated from key auth to `DefaultAzureCredential`.

Disable the ACR admin account. Do not store ACR passwords or Cosmos keys in GitHub secrets after Key Vault and managed identity are in place.

## Cosmos DB

Reuse the existing account and database during the cutover. The API already creates the containers on startup, but the target infrastructure should declare them explicitly:

| Container | Partition key | Notes                              |
| --------- | ------------- | ---------------------------------- |
| `users`   | `/phone`      | User profile and settings          |
| `otps`    | `/phone`      | TTL enabled; keep only active OTPs |
| `links`   | `/userPhone`  | User bookmark records              |

Recommended settings:

- Enable continuous backup or periodic backup with a documented restore procedure.
- Set a TTL on `otps` (for example 1 hour) so expired OTP documents do not accumulate.
- Keep the existing indexing policy unless a query pattern requires a change.
- Use autoscale throughput for production; serverless is acceptable for development or very low traffic.
- Do not point production at an empty new database. If a new account is unavoidable, export/import data and keep the old account read-only until the new one is verified.

## App Service configuration

Keep non-secret values as App Service settings and resolve secrets through Key Vault references:

| Setting                               | Source                                        |
| ------------------------------------- | --------------------------------------------- |
| `NODE_ENV`                            | `production`                                  |
| `PORT`                                | `3000`                                        |
| `COSMOS_ENDPOINT`                     | App setting                                   |
| `COSMOS_DATABASE`                     | `bookmarkly-db`                               |
| `COSMOS_KEY`                          | Key Vault reference                           |
| `JWT_SECRET`                          | Key Vault reference                           |
| `TWILIO_ACCOUNT_SID`                  | App setting                                   |
| `TWILIO_AUTH_TOKEN`                   | Key Vault reference                           |
| `TWILIO_PHONE_NUMBER`                 | App setting                                   |
| `CORS_ALLOWED_ORIGINS`                | App setting; empty disables CORS              |
| `SWAGGER_SERVER_URL`                  | App setting; optional absolute server URL     |
| `WEBSITES_PORT`                       | `80` for the Nginx front container            |
| `WEBSITES_ENABLE_APP_SERVICE_STORAGE` | `false` unless persistent storage is required |

Configure:

- `httpsOnly: true`;
- minimum TLS 1.2;
- FTP disabled;
- `alwaysOn: true`;
- health check path `/api/health/ready` (Cosmos-aware readiness);
- App Service diagnostic settings to Log Analytics.

## Deployment flow

1. Pull request: run `API CI` (lint, typecheck, tests, coverage, Docker image builds).
2. Merge to `main`: build and push immutable `bookmarkly-service:<git-sha>` and `bookmarkly-nginx:<git-sha>` images to ACR.
3. Deploy: authenticate with OIDC, render `apps/api/docker-compose.prod.yml` with those tags, and update the App Service compose configuration.
4. Verify: wait for `/api/health/ready`, check `/api/health` liveness, `/api`, `/api-docs/`, a protected route, App Service logs, and the mobile smoke checklist.
5. Promote: with a staging slot, deploy and smoke-test staging first, then swap staging into production.
6. Roll back: deploy the previous immutable tag through the same workflow, or swap the previous slot back. Never rebuild the old tag during a rollback.

The existing `.github/workflows/api-deploy.yml` implements steps 2–4 with a `rollback_tag` input. The recommended next change is to replace `AZURE_CREDENTIALS` with OIDC.

## Environments

| Environment | Purpose                              | Data                                                                    |
| ----------- | ------------------------------------ | ----------------------------------------------------------------------- |
| Local       | Docker Compose and unit tests        | Cosmos DB emulator or a disposable dev account; Twilio test credentials |
| Staging     | Pre-production slot and mobile smoke | Separate database name or account; separate Key Vault                   |
| Production  | Live mobile traffic                  | Existing `bookmarkly-db`                                                |

Do not let staging write to production data. If a second Cosmos account is too expensive, use a separate database and a separate Key Vault in the same account, and enforce the database name in configuration.

## Networking

### Phase 1

- Public App Service endpoint over HTTPS.
- ACR public endpoint with admin disabled; pull through managed identity.
- Cosmos DB firewall limited to Azure services or the App Service outbound addresses.
- Key Vault public endpoint with RBAC and no secret values in workflow logs.
- Optional App Service access restrictions for non-mobile administrative paths.

### Phase 2

- App Service VNet integration for outbound traffic.
- Private endpoints for ACR, Cosmos DB, and Key Vault.
- Private DNS zones linked to the App Service VNet.
- ACR tasks or a self-hosted runner if GitHub-hosted runners cannot reach a private registry.
- Optional Front Door/WAF if the public API needs centralized protection.

## Observability and alerts

Collect:

- App Service console and container logs;
- HTTP 5xx rate and latency;
- health-check failures;
- Cosmos DB RU throttling and availability;
- ACR pull failures;
- deployment failures and rollback events.

Start with alerts for:

- `/api/health` failing for 5 minutes;
- 5xx rate above 5% for 10 minutes;
- App Service instance CPU above 80% for 10 minutes;
- Cosmos DB 429 responses;
- no successful deployment in the expected release window.

## Cost outline

Planning estimate only; confirm with the Azure Pricing Calculator before provisioning:

| Item                              | Approximate monthly range  |
| --------------------------------- | -------------------------- |
| App Service `P0v3` / `P1v3`       | €50–€100                   |
| ACR Standard                      | €20                        |
| Cosmos DB autoscale 400–4000 RU/s | €25–€60 depending on usage |
| Key Vault + Log Analytics         | €10–€30                    |
| Total                             | roughly €100–€200          |

Use `P0v3` for a single-instance start and move to `P1v3` plus a staging slot when availability or zero-downtime deployment becomes a requirement.

## Implementation options

The repository now contains both provisioning options:

- **Bicep**: `infra/bicep/main.bicep`, modules in `infra/bicep/modules/`, and `infra/bicep/prod.bicepparam`; run with `infra/azure/provision-bicep.sh`.
- **Azure CLI**: `infra/azure/provision-cli.sh` with shared defaults in `infra/azure/common.sh`.

See [infra/azure/README.md](../infra/azure/README.md) for prerequisites, environment variables, permissions, and usage. Both options create the same baseline and leave the App Service on a bootstrap image until the API Deploy workflow installs the monorepo compose stack.

## Bicep layout

If the team chooses Bicep, keep the infrastructure in the monorepo:

```text
infra/bicep/
  main.bicep
  modules/
    acr.bicep
    app-service.bicep
    cosmos.bicep
    key-vault.bicep
    monitoring.bicep
  prod.bicepparam
  staging.bicepparam
```

Deploy with:

```bash
az deployment group create \
  --resource-group rg-bookmarkly-prod \
  --template-file infra/bicep/main.bicep \
  --parameters @infra/bicep/prod.bicepparam
```

Terraform is a reasonable alternative if the team already uses it. The important properties are the same: immutable image tags, managed identity, Key Vault references, health checks, and a tested rollback path.

## Cutover acceptance criteria

- [ ] GitHub Actions can authenticate to Azure without a long-lived client secret.
- [ ] The monorepo image is pushed to ACR and deployed to `bookmarkly-service`.
- [ ] `/api/health/ready`, `/api/health`, and `/api-docs/` return 200; `/api/links` returns 401 without a token.
- [ ] Mobile sign-up, sign-in, verify-code, verify-session, settings, metadata, and link CRUD pass against production.
- [ ] `EXPO_PUBLIC_API_URL` is unchanged.
- [ ] The previous image tag is recorded and a rollback has been tested.
- [ ] App Service and Cosmos DB logs show no unexpected errors.
- [ ] `MIBuczek/bookmarly-service` is archived with a migration note.

## Decisions needed

1. Reuse the existing ACR/App Service, or recreate them under new names? Reuse is strongly preferred for the first cutover.
2. Is `bookmarklyregistry.azurecr.io` still the real registry? It does not resolve from the current workspace, so confirm or set `ACR_NAME`.
3. App Service tier: `P0v3` for a cheap single instance, or `P1v3` with a staging slot for production safety?
4. OIDC now, or repair the existing `AZURE_CREDENTIALS` service principal first?
5. Is a custom domain required? If yes, plan the mobile `EXPO_PUBLIC_API_URL` release separately; do not change it during the cutover.
6. When should private endpoints be introduced: immediately or after the public cutover is stable?

## Immediate unblock

1. Confirm the ACR and App Service still exist, or create them with the resource names above.
2. Configure OIDC or a complete `AZURE_CREDENTIALS` service principal.
3. Set `ACR_NAME`/`APP_SERVICE_NAME` repository variables if the real names differ.
4. Deploy the monorepo image and run the smoke checklist in [production-cutover.md](production-cutover.md).
