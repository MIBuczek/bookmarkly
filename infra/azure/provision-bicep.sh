#!/usr/bin/env bash

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"

# shellcheck source=common.sh
source "$SCRIPT_DIR/common.sh"

require_az_login
require_var JWT_SECRET TWILIO_AUTH_TOKEN

if [ -z "${TWILIO_ACCOUNT_SID:-}" ] || [ -z "${TWILIO_PHONE_NUMBER:-}" ]; then
  echo "WARNING: TWILIO_ACCOUNT_SID or TWILIO_PHONE_NUMBER is empty; set them later in App Service settings." >&2
fi

if ! az bicep version >/dev/null 2>&1; then
  echo "Installing the Bicep CLI through Azure CLI..."
  az bicep install
fi

ensure_resource_group bicep

DEPLOYMENT_NAME="bookmarkly-infra-$(date -u +%Y%m%d%H%M%S)"

az deployment group create \
  --resource-group "$RESOURCE_GROUP" \
  --name "$DEPLOYMENT_NAME" \
  --template-file "$REPO_ROOT/infra/bicep/main.bicep" \
  --parameters "$REPO_ROOT/infra/bicep/prod.bicepparam" \
  --output none

echo "Bicep deployment '$DEPLOYMENT_NAME' completed."
az deployment group show \
  --resource-group "$RESOURCE_GROUP" \
  --name "$DEPLOYMENT_NAME" \
  --query 'properties.outputs' \
  --output json

cat <<EOF

Infrastructure created with Bicep.

Next steps:
1. Configure GitHub Actions OIDC or a complete AZURE_CREDENTIALS service principal.
2. Run the API Deploy workflow with confirmation=deploy.
3. Open https://<app-hostname>/api/health and https://<app-hostname>/api-docs/.

The App Service starts with a bootstrap image. The deploy workflow replaces it with the monorepo API and Nginx compose stack.
EOF
