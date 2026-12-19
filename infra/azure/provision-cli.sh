#!/usr/bin/env bash

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# shellcheck source=common.sh
source "$SCRIPT_DIR/common.sh"

require_az_login
require_var JWT_SECRET TWILIO_AUTH_TOKEN

if [ -z "${TWILIO_ACCOUNT_SID:-}" ] || [ -z "${TWILIO_PHONE_NUMBER:-}" ]; then
  echo "WARNING: TWILIO_ACCOUNT_SID or TWILIO_PHONE_NUMBER is empty; set them later in App Service settings." >&2
fi

ensure_resource_group cli

echo "Ensuring Azure Container Registry..."
if az acr show --name "$ACR_NAME" --resource-group "$RESOURCE_GROUP" >/dev/null 2>&1; then
  az acr update --name "$ACR_NAME" --resource-group "$RESOURCE_GROUP" --admin-enabled false --output none
else
  az acr create \
    --name "$ACR_NAME" \
    --resource-group "$RESOURCE_GROUP" \
    --location "$LOCATION" \
    --sku Standard \
    --admin-enabled false \
    --output none
fi

echo "Ensuring Log Analytics and Application Insights..."
az monitor log-analytics workspace create \
  --resource-group "$RESOURCE_GROUP" \
  --workspace-name "$LOG_ANALYTICS_NAME" \
  --location "$LOCATION" \
  --sku PerGB2018 \
  --retention-time 30 \
  --output none

WORKSPACE_ID="$(az monitor log-analytics workspace show \
  --resource-group "$RESOURCE_GROUP" \
  --workspace-name "$LOG_ANALYTICS_NAME" \
  --query id \
  --output tsv)"

az monitor app-insights component create \
  --app "$APP_INSIGHTS_NAME" \
  --location "$LOCATION" \
  --resource-group "$RESOURCE_GROUP" \
  --workspace "$WORKSPACE_ID" \
  --application-type web \
  --output none

APP_INSIGHTS_CONNECTION_STRING="$(az monitor app-insights component show \
  --app "$APP_INSIGHTS_NAME" \
  --resource-group "$RESOURCE_GROUP" \
  --query connectionString \
  --output tsv)"

echo "Ensuring Cosmos DB account, database, and containers..."
if ! az cosmosdb show --name "$COSMOS_ACCOUNT_NAME" --resource-group "$RESOURCE_GROUP" >/dev/null 2>&1; then
  az cosmosdb create \
    --name "$COSMOS_ACCOUNT_NAME" \
    --resource-group "$RESOURCE_GROUP" \
    --locations regionName="$LOCATION" failoverPriority=0 isZoneRedundant=false \
    --default-consistency-level Session \
    --kind GlobalDocumentDB \
    --public-network-access Enabled \
    --minimal-tls-version Tls12 \
    --output none
fi

if ! az cosmosdb sql database show \
  --account-name "$COSMOS_ACCOUNT_NAME" \
  --resource-group "$RESOURCE_GROUP" \
  --name "$COSMOS_DATABASE_NAME" >/dev/null 2>&1; then
  az cosmosdb sql database create \
    --account-name "$COSMOS_ACCOUNT_NAME" \
    --resource-group "$RESOURCE_GROUP" \
    --name "$COSMOS_DATABASE_NAME" \
    --max-throughput "$COSMOS_MAX_THROUGHPUT" \
    --output none
fi

ensure_cosmos_container() {
  local name="$1"
  local partition_key="$2"
  local ttl="${3:-}"

  if az cosmosdb sql container show \
    --account-name "$COSMOS_ACCOUNT_NAME" \
    --resource-group "$RESOURCE_GROUP" \
    --database-name "$COSMOS_DATABASE_NAME" \
    --name "$name" >/dev/null 2>&1; then
    echo "Cosmos container '$name' already exists."
    return
  fi

  local args=(
    --account-name "$COSMOS_ACCOUNT_NAME"
    --resource-group "$RESOURCE_GROUP"
    --database-name "$COSMOS_DATABASE_NAME"
    --name "$name"
    --partition-key-path "$partition_key"
    --output none
  )
  if [ -n "$ttl" ]; then
    args+=(--ttl "$ttl")
  fi
  az cosmosdb sql container create "${args[@]}"
}

ensure_cosmos_container users /phone
ensure_cosmos_container otps /phone 3600
ensure_cosmos_container links /userPhone

echo "Ensuring Key Vault and secrets..."
if ! az keyvault show --name "$KEY_VAULT_NAME" --resource-group "$RESOURCE_GROUP" >/dev/null 2>&1; then
  az keyvault create \
    --name "$KEY_VAULT_NAME" \
    --resource-group "$RESOURCE_GROUP" \
    --location "$LOCATION" \
    --enable-rbac-authorization true \
    --enable-soft-delete true \
    --retention-days 7 \
    --enable-purge-protection true \
    --output none
fi

KEY_VAULT_URI="$(az keyvault show \
  --name "$KEY_VAULT_NAME" \
  --resource-group "$RESOURCE_GROUP" \
  --query properties.vaultUri \
  --output tsv)"

COSMOS_KEY="$(az cosmosdb keys list \
  --name "$COSMOS_ACCOUNT_NAME" \
  --resource-group "$RESOURCE_GROUP" \
  --type keys \
  --query primaryMasterKey \
  --output tsv)"

az keyvault secret set --vault-name "$KEY_VAULT_NAME" --name COSMOS-KEY --value "$COSMOS_KEY" --output none
az keyvault secret set --vault-name "$KEY_VAULT_NAME" --name JWT-SECRET --value "$JWT_SECRET" --output none
az keyvault secret set --vault-name "$KEY_VAULT_NAME" --name TWILIO-AUTH-TOKEN --value "$TWILIO_AUTH_TOKEN" --output none

echo "Ensuring App Service plan and web app..."
if ! az appservice plan show --name "$APP_SERVICE_PLAN_NAME" --resource-group "$RESOURCE_GROUP" >/dev/null 2>&1; then
  az appservice plan create \
    --name "$APP_SERVICE_PLAN_NAME" \
    --resource-group "$RESOURCE_GROUP" \
    --location "$LOCATION" \
    --is-linux \
    --sku "$APP_SERVICE_SKU" \
    --number-of-workers "$APP_SERVICE_CAPACITY" \
    --output none
else
  az appservice plan update \
    --name "$APP_SERVICE_PLAN_NAME" \
    --resource-group "$RESOURCE_GROUP" \
    --sku "$APP_SERVICE_SKU" \
    --number-of-workers "$APP_SERVICE_CAPACITY" \
    --output none
fi

if ! az webapp show --name "$APP_SERVICE_NAME" --resource-group "$RESOURCE_GROUP" >/dev/null 2>&1; then
  az webapp create \
    --name "$APP_SERVICE_NAME" \
    --resource-group "$RESOURCE_GROUP" \
    --plan "$APP_SERVICE_PLAN_NAME" \
    --deployment-container-image-name "mcr.microsoft.com/azuredocs/aci-helloworld:latest" \
    --output none
fi

az webapp identity assign \
  --name "$APP_SERVICE_NAME" \
  --resource-group "$RESOURCE_GROUP" \
  --output none

PRINCIPAL_ID="$(az webapp identity show \
  --name "$APP_SERVICE_NAME" \
  --resource-group "$RESOURCE_GROUP" \
  --query principalId \
  --output tsv)"

az webapp update \
  --name "$APP_SERVICE_NAME" \
  --resource-group "$RESOURCE_GROUP" \
  --https-only true \
  --output none

az webapp config set \
  --name "$APP_SERVICE_NAME" \
  --resource-group "$RESOURCE_GROUP" \
  --always-on true \
  --ftps-state Disabled \
  --min-tls-version 1.2 \
  --http20-enabled true \
  --health-check-path /api/health/ready \
  --linux-fx-version "DOCKER|mcr.microsoft.com/azuredocs/aci-helloworld:latest" \
  --output none

az webapp config set \
  --name "$APP_SERVICE_NAME" \
  --resource-group "$RESOURCE_GROUP" \
  --acr-use-identity true \
  --output none

COSMOS_ENDPOINT="$(az cosmosdb show \
  --name "$COSMOS_ACCOUNT_NAME" \
  --resource-group "$RESOURCE_GROUP" \
  --query documentEndpoint \
  --output tsv)"

az webapp config appsettings set \
  --name "$APP_SERVICE_NAME" \
  --resource-group "$RESOURCE_GROUP" \
  --settings \
    NODE_ENV=production \
    PORT=3000 \
    WEBSITES_PORT=80 \
    COSMOS_ENDPOINT="$COSMOS_ENDPOINT" \
    COSMOS_DATABASE="$COSMOS_DATABASE_NAME" \
    "COSMOS_KEY=@Microsoft.KeyVault(SecretUri=${KEY_VAULT_URI}secrets/COSMOS-KEY/)" \
    "JWT_SECRET=@Microsoft.KeyVault(SecretUri=${KEY_VAULT_URI}secrets/JWT-SECRET/)" \
    TWILIO_ACCOUNT_SID="${TWILIO_ACCOUNT_SID:-}" \
    "TWILIO_AUTH_TOKEN=@Microsoft.KeyVault(SecretUri=${KEY_VAULT_URI}secrets/TWILIO-AUTH-TOKEN/)" \
    TWILIO_PHONE_NUMBER="${TWILIO_PHONE_NUMBER:-}" \
    APPLICATIONINSIGHTS_CONNECTION_STRING="$APP_INSIGHTS_CONNECTION_STRING" \
    DOCKER_REGISTRY_SERVER_URL="https://$(az acr show --name "$ACR_NAME" --resource-group "$RESOURCE_GROUP" --query loginServer --output tsv)" \
  --output none

ACR_ID="$(az acr show --name "$ACR_NAME" --resource-group "$RESOURCE_GROUP" --query id --output tsv)"
KEY_VAULT_ID="$(az keyvault show --name "$KEY_VAULT_NAME" --resource-group "$RESOURCE_GROUP" --query id --output tsv)"

echo "Assigning runtime managed identity roles..."
ensure_role_assignment "$PRINCIPAL_ID" "$ACR_ID" "AcrPull"
ensure_role_assignment "$PRINCIPAL_ID" "$KEY_VAULT_ID" "Key Vault Secrets User"

APP_HOSTNAME="$(az webapp show \
  --name "$APP_SERVICE_NAME" \
  --resource-group "$RESOURCE_GROUP" \
  --query defaultHostName \
  --output tsv)"

az webapp restart --name "$APP_SERVICE_NAME" --resource-group "$RESOURCE_GROUP" --output none

cat <<EOF

Infrastructure created with Azure CLI.

App Service: https://$APP_HOSTNAME
Health check: https://$APP_HOSTNAME/api/health
Swagger: https://$APP_HOSTNAME/api-docs/
ACR: $(az acr show --name "$ACR_NAME" --resource-group "$RESOURCE_GROUP" --query loginServer --output tsv)
Key Vault: $KEY_VAULT_NAME

Next steps:
1. Configure GitHub Actions OIDC or a complete AZURE_CREDENTIALS service principal.
2. Run the API Deploy workflow with confirmation=deploy.
3. The bootstrap App Service image is replaced by the monorepo API and Nginx compose stack.
EOF
