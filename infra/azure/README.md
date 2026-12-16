# Azure provisioning options

Two equivalent ways to create the baseline Azure infrastructure described in
[`docs/azure-infrastructure-proposal.md`](../../docs/azure-infrastructure-proposal.md):

| Option    | Entry point                                                 | Best for                                                       |
| --------- | ----------------------------------------------------------- | -------------------------------------------------------------- |
| Bicep     | `infra/bicep/main.bicep` + `infra/azure/provision-bicep.sh` | Repeatable environments, reviewable infrastructure changes     |
| Azure CLI | `infra/azure/provision-cli.sh`                              | A quick bootstrap or environments where Bicep is not available |

Both options create:

- resource group;
- Azure Container Registry;
- Log Analytics workspace and Application Insights;
- Cosmos DB account, `bookmarkly-db` database, and the `users`, `otps`, and `links` containers;
- Key Vault with `COSMOS-KEY`, `JWT-SECRET`, and `TWILIO-AUTH-TOKEN`;
- Linux App Service plan and `bookmarkly-service` web app;
- system-assigned managed identity with `AcrPull` and `Key Vault Secrets User`;
- App Service settings using Key Vault references.

The App Service starts with a bootstrap image. The `API Deploy` workflow replaces it with the monorepo API and Nginx compose stack.

## Prerequisites

- Azure CLI logged in with `az login`.
- Permission to create resources in the target subscription.
- Permission to create role assignments (`Owner` or `User Access Administrator` at the target scope).
- Permission to write Key Vault secrets (`Key Vault Secrets Officer` or equivalent data-plane role).
- `JWT_SECRET` and `TWILIO_AUTH_TOKEN` available as environment variables.
- Optional Twilio values: `TWILIO_ACCOUNT_SID`, `TWILIO_PHONE_NUMBER`.

Never commit secrets or pass them in a tracked parameter file. Prefer a secure prompt or an untracked environment file:

```bash
read -rsp "JWT secret: " JWT_SECRET; echo
export JWT_SECRET
read -rsp "Twilio auth token: " TWILIO_AUTH_TOKEN; echo
export TWILIO_AUTH_TOKEN
export TWILIO_ACCOUNT_SID='AC...'
export TWILIO_PHONE_NUMBER='+...'
```

## Option A: Bicep

```bash
export JWT_SECRET='...'
export TWILIO_AUTH_TOKEN='...'
export TWILIO_ACCOUNT_SID='...'
export TWILIO_PHONE_NUMBER='+...'

./infra/azure/provision-bicep.sh
```

The script creates the resource group and runs:

```bash
az deployment group create \
  --resource-group "$RESOURCE_GROUP" \
  --template-file infra/bicep/main.bicep \
  --parameters infra/bicep/prod.bicepparam
```

`prod.bicepparam` reads resource names and secrets from environment variables. Override any default before running:

```bash
export RESOURCE_GROUP='rg-bookmarkly-prod'
export LOCATION='westeurope'
export ACR_NAME='bookmarklyregistry'
export APP_SERVICE_NAME='bookmarkly-service'
export APP_SERVICE_SKU='P0v3'
export COSMOS_ACCOUNT_NAME='cosmos-bookmarkly-prod'
export KEY_VAULT_NAME='kv-bookmarkly-prod'
```

The Bicep files are in `infra/bicep/`:

```text
infra/bicep/
  main.bicep
  prod.bicepparam
  modules/
    acr.bicep
    app-service.bicep
    cosmos.bicep
    key-vault.bicep
    monitoring.bicep
```

## Option B: Azure CLI

```bash
export JWT_SECRET='...'
export TWILIO_AUTH_TOKEN='...'
export TWILIO_ACCOUNT_SID='...'
export TWILIO_PHONE_NUMBER='+...'

./infra/azure/provision-cli.sh
```

The script uses the same environment variable names and defaults as the Bicep option. It is idempotent for the main resources: existing ACR, Log Analytics, App Insights, Cosmos DB, Key Vault, App Service plan, and web app are reused, while missing resources are created.

## Existing resources

Use a dedicated resource group for a new environment. If the target ACR, App Service, Cosmos DB, or Key Vault already exist, review the Bicep changes before deploying because an incremental deployment may update their configuration.

For the current production cutover, prefer reusing the existing App Service and Cosmos DB, and only fix the deployment identity. The provisioning scripts are for rebuilding or creating an equivalent environment.

## After provisioning

1. Configure GitHub Actions OIDC or a complete `AZURE_CREDENTIALS` service principal.
2. Set repository variables if the real names differ: `ACR_NAME`, `APP_SERVICE_NAME`, `API_BASE_URL`.
3. Merge the deployment workflow changes and run **Actions → API Deploy** with `confirmation=deploy`.
4. Run the smoke checklist in [`docs/production-cutover.md`](../../docs/production-cutover.md).
