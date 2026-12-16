#!/usr/bin/env bash

set -euo pipefail

: "${RESOURCE_GROUP:=rg-bookmarkly-prod}"
: "${LOCATION:=westeurope}"
: "${ACR_NAME:=bookmarklyregistry}"
: "${APP_SERVICE_NAME:=bookmarkly-service}"
: "${APP_SERVICE_PLAN_NAME:=asp-bookmarkly-prod}"
: "${APP_SERVICE_SKU:=P0v3}"
: "${APP_SERVICE_SKU_TIER:=PremiumV3}"
: "${APP_SERVICE_CAPACITY:=1}"
: "${COSMOS_ACCOUNT_NAME:=cosmos-bookmarkly-prod}"
: "${COSMOS_DATABASE_NAME:=bookmarkly-db}"
: "${COSMOS_MAX_THROUGHPUT:=4000}"
: "${KEY_VAULT_NAME:=kv-bookmarkly-prod}"
: "${LOG_ANALYTICS_NAME:=log-bookmarkly-prod}"
: "${APP_INSIGHTS_NAME:=appi-bookmarkly-prod}"

export RESOURCE_GROUP LOCATION ACR_NAME APP_SERVICE_NAME APP_SERVICE_PLAN_NAME
export APP_SERVICE_SKU APP_SERVICE_SKU_TIER APP_SERVICE_CAPACITY
export COSMOS_ACCOUNT_NAME COSMOS_DATABASE_NAME COSMOS_MAX_THROUGHPUT
export KEY_VAULT_NAME LOG_ANALYTICS_NAME APP_INSIGHTS_NAME
export AZURE_LOCATION="$LOCATION"

require_command() {
  if ! command -v "$1" >/dev/null 2>&1; then
    echo "ERROR: required command '$1' is not installed." >&2
    exit 1
  fi
}

require_az_login() {
  require_command az
  if ! az account show >/dev/null 2>&1; then
    echo "ERROR: Azure CLI is not logged in. Run 'az login' first." >&2
    exit 1
  fi
}

require_var() {
  local name
  for name in "$@"; do
    if [ -z "${!name:-}" ]; then
      echo "ERROR: environment variable '$name' is required." >&2
      exit 1
    fi
  done
}

ensure_resource_group() {
  az group create \
    --name "$RESOURCE_GROUP" \
    --location "$LOCATION" \
    --tags project=bookmarkly environment=prod managedBy="${1:-azure}" \
    --output none
}

role_assignment_exists() {
  local assignee="$1"
  local scope="$2"
  local role="$3"

  [ -n "$(az role assignment list \
    --assignee "$assignee" \
    --scope "$scope" \
    --role "$role" \
    --query '[0].id' \
    --output tsv 2>/dev/null)" ]
}

ensure_role_assignment() {
  local assignee="$1"
  local scope="$2"
  local role="$3"

  if role_assignment_exists "$assignee" "$scope" "$role"; then
    echo "Role '$role' already assigned."
    return
  fi

  az role assignment create \
    --assignee-object-id "$assignee" \
    --assignee-principal-type ServicePrincipal \
    --role "$role" \
    --scope "$scope" \
    --output none
}
