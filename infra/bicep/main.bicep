targetScope = 'resourceGroup'

@description('Azure region for the production resources.')
param location string = resourceGroup().location

@description('Environment label used in tags and resource names.')
param environment string = 'prod'

@description('Globally unique ACR name. Reuse the existing registry when possible.')
param acrName string = 'bookmarklyregistry'

@description('App Service name. Keep the existing name to preserve the mobile API hostname.')
param appName string = 'bookmarkly-service'

param appServicePlanName string = 'asp-bookmarkly-prod'
param appServiceSkuName string = 'P0v3'
param appServiceSkuTier string = 'PremiumV3'
param appServiceCapacity int = 1

param cosmosAccountName string = 'cosmos-bookmarkly-prod'
param cosmosDatabaseName string = 'bookmarkly-db'
param cosmosMaxThroughput int = 4000

param keyVaultName string = 'kv-bookmarkly-prod'
param logAnalyticsName string = 'log-bookmarkly-prod'
param appInsightsName string = 'appi-bookmarkly-prod'

@secure()
@minLength(1)
@description('JWT signing secret. Pass through an environment variable or an untracked parameter file.')
param jwtSecret string

@secure()
@minLength(1)
@description('Twilio auth token. Pass through an environment variable or an untracked parameter file.')
param twilioAuthToken string

param twilioAccountSid string = ''
param twilioPhoneNumber string = ''

param tags object = {
  project: 'bookmarkly'
  environment: environment
  managedBy: 'bicep'
}

module monitoring 'modules/monitoring.bicep' = {
  name: 'monitoring'
  params: {
    location: location
    logAnalyticsName: logAnalyticsName
    appInsightsName: appInsightsName
    tags: tags
  }
}

module acr 'modules/acr.bicep' = {
  name: 'acr'
  params: {
    acrName: acrName
    location: location
    tags: tags
  }
}

module cosmos 'modules/cosmos.bicep' = {
  name: 'cosmos'
  params: {
    cosmosAccountName: cosmosAccountName
    location: location
    databaseName: cosmosDatabaseName
    maxThroughput: cosmosMaxThroughput
    tags: tags
  }
}

module keyVault 'modules/key-vault.bicep' = {
  name: 'keyVault'
  params: {
    keyVaultName: keyVaultName
    location: location
    tags: tags
    cosmosKey: cosmos.outputs.primaryKey
    jwtSecret: jwtSecret
    twilioAuthToken: twilioAuthToken
  }
}

module appService 'modules/app-service.bicep' = {
  name: 'appService'
  params: {
    appName: appName
    planName: appServicePlanName
    location: location
    skuName: appServiceSkuName
    skuTier: appServiceSkuTier
    capacity: appServiceCapacity
    tags: tags
    acrLoginServer: acr.outputs.loginServer
    keyVaultUri: keyVault.outputs.vaultUri
    cosmosEndpoint: cosmos.outputs.endpoint
    cosmosDatabaseName: cosmosDatabaseName
    twilioAccountSid: twilioAccountSid
    twilioPhoneNumber: twilioPhoneNumber
    appInsightsConnectionString: monitoring.outputs.appInsightsConnectionString
  }
}

resource acrResource 'Microsoft.ContainerRegistry/registries@2023-07-01' existing = {
  name: acrName
}

resource keyVaultResource 'Microsoft.KeyVault/vaults@2023-07-01' existing = {
  name: keyVaultName
}

resource acrPull 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(acrResource.id, appName, 'acr-pull')
  scope: acrResource
  properties: {
    roleDefinitionId: subscriptionResourceId(
      'Microsoft.Authorization/roleDefinitions',
      '7f951dda-4ed3-4680-a7ca-43fe172d538d'
    )
    principalId: appService.outputs.principalId
    principalType: 'ServicePrincipal'
  }
}

resource keyVaultSecretsUser 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(keyVaultResource.id, appName, 'key-vault-secrets-user')
  scope: keyVaultResource
  properties: {
    roleDefinitionId: subscriptionResourceId(
      'Microsoft.Authorization/roleDefinitions',
      '4633458b-17de-408a-b874-0445c86b69e6'
    )
    principalId: appService.outputs.principalId
    principalType: 'ServicePrincipal'
  }
}

output resourceGroupName string = resourceGroup().name
output acrLoginServer string = acr.outputs.loginServer
output appServiceName string = appService.outputs.name
output appServiceHostName string = appService.outputs.defaultHostName
output appServicePrincipalId string = appService.outputs.principalId
output cosmosAccountName string = cosmos.outputs.accountName
output cosmosEndpoint string = cosmos.outputs.endpoint
output keyVaultName string = keyVault.outputs.name
output keyVaultUri string = keyVault.outputs.vaultUri
output logAnalyticsId string = monitoring.outputs.logAnalyticsId
output appInsightsId string = monitoring.outputs.appInsightsId
