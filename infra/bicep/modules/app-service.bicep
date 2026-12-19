param appName string
param planName string
param location string
param skuName string
param skuTier string
param capacity int
param tags object
param acrLoginServer string
param keyVaultUri string
param cosmosEndpoint string
param cosmosDatabaseName string
param twilioAccountSid string
param twilioPhoneNumber string
param appInsightsConnectionString string

resource plan 'Microsoft.Web/serverfarms@2023-12-01' = {
  name: planName
  location: location
  tags: tags
  kind: 'linux'
  sku: {
    name: skuName
    tier: skuTier
    capacity: capacity
  }
  properties: {
    reserved: true
  }
}

resource site 'Microsoft.Web/sites@2023-12-01' = {
  name: appName
  location: location
  tags: tags
  kind: 'app,linux,container'
  identity: {
    type: 'SystemAssigned'
  }
  properties: {
    serverFarmId: plan.id
    httpsOnly: true
    clientAffinityEnabled: false
    siteConfig: {
      alwaysOn: true
      ftpsState: 'Disabled'
      minTlsVersion: '1.2'
      http20Enabled: true
      healthCheckPath: '/api/health/ready'
      acrUseManagedIdentityCreds: true
      linuxFxVersion: 'DOCKER|mcr.microsoft.com/azuredocs/aci-helloworld:latest'
    }
  }
}

resource appSettings 'Microsoft.Web/sites/config@2023-12-01' = {
  parent: site
  name: 'appsettings'
  properties: {
    NODE_ENV: 'production'
    PORT: '3000'
    WEBSITES_PORT: '80'
    COSMOS_ENDPOINT: cosmosEndpoint
    COSMOS_DATABASE: cosmosDatabaseName
    COSMOS_KEY: '@Microsoft.KeyVault(SecretUri=${keyVaultUri}secrets/COSMOS-KEY/)'
    JWT_SECRET: '@Microsoft.KeyVault(SecretUri=${keyVaultUri}secrets/JWT-SECRET/)'
    TWILIO_ACCOUNT_SID: twilioAccountSid
    TWILIO_AUTH_TOKEN: '@Microsoft.KeyVault(SecretUri=${keyVaultUri}secrets/TWILIO-AUTH-TOKEN/)'
    TWILIO_PHONE_NUMBER: twilioPhoneNumber
    APPLICATIONINSIGHTS_CONNECTION_STRING: appInsightsConnectionString
    DOCKER_REGISTRY_SERVER_URL: 'https://${acrLoginServer}'
  }
}

output id string = site.id
output name string = site.name
output principalId string = site.identity.principalId
output defaultHostName string = site.properties.defaultHostName
