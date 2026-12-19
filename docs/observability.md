# Observability runbook

The API writes structured JSON logs and, when a connection string is configured, sends
requests, dependencies, exceptions, and custom events to Application Insights.

## Modes

| Mode | Trigger | Behaviour |
| --- | --- | --- |
| Local / test | `APPLICATIONINSIGHTS_CONNECTION_STRING` empty | JSON lines on stdout and stderr only. No Azure calls, no OpenTelemetry bootstrap. |
| Production | Connection string set (App Service setting from Key Vault) | JSON lines plus App Insights requests, dependencies, exceptions, and events. |

`init_telemetry()` in `apps/api/src/config/telemetry.ts` starts the SDK once at boot and
is a no-op without a connection string, so `npm run api:test` and `docker compose` need no
Azure resource.

## Log shape

One JSON object per line:

```json
{"time":"2026-01-01T12:00:00.000Z","level":"info","event":"request","requestId":"6f1c...","method":"GET","route":"/api/links","status":200,"durationMs":12.4,"userId":"9a0f3c6b1d2e4f57"}
```

Events emitted today:

| Event | Level | Fields |
| --- | --- | --- |
| `request` | info / warn (4xx) / error (5xx) | `requestId`, `method`, `route`, `status`, `durationMs`, `userId` |
| `request_failed` | warn / error | `requestId`, `status`, `code`, `error` (name, message, stack) |
| `rate_limit.exceeded` | warn | `limiter`, `requestId`, `retryAfter` |
| `event.auth.sign_up` | info | `new_user` |
| `event.auth.sign_in` | info | `known_user` |
| `event.auth.verify_success` | info | — |
| `event.auth.verify_failure` | info | `reason` (`no_active_otp`, `attempts_exceeded`, `invalid_otp`, `user_missing`), `attempts_remaining` |
| `event.otp.sent` / `event.otp.failed` | info | — |
| `event.metadata.fetched` / `event.metadata.failed` | info | `reason` (`rejected`, `fetch`) |
| `server_started` / `server_start_failed` | info / error | `port`, `error` |

`route` is the matched Express template (`/api/links/:id`), not the raw path, so cardinality
stays bounded and link ids stay out of the logs.

## Redaction

`apps/api/src/utils/log.ts` filters every field before it is written:

- keys matching `authorization`, `cookie`, `otp`, `passcode`, `password`, `secret`, `token`,
  or `apiKey` become `[redacted]`;
- `phone`, `userPhone`, `to`, and `from` become a keyed HMAC-SHA256 prefix (`LOG_HASH_SECRET`,
  falling back to `JWT_SECRET`), so one user can be correlated without storing the number;
- request logs never include headers, query strings, or bodies.

The same hashed id is the `userId` field on request logs and the `user.id` dimension in
App Insights, so phone numbers never reach Log Analytics.

## Queries

Log Analytics (`AppServiceConsoleLogs` for container stdout, `AppTraces` for SDK logs):

```kusto
// Slowest routes in the last hour
AppServiceConsoleLogs
| where TimeGenerated > ago(1h)
| extend entry = parse_json(ResultDescription)
| where entry.event == "request"
| summarize p95 = percentile(todouble(entry.durationMs), 95), count() by tostring(entry.route)
| order by p95 desc

// Auth failures by reason
AppServiceConsoleLogs
| where TimeGenerated > ago(24h)
| extend entry = parse_json(ResultDescription)
| where entry.event == "event.auth.verify_failure"
| summarize count() by reason = tostring(entry.reason)

// Trace one request across Nginx, API, Cosmos, and Twilio
AppServiceConsoleLogs
| extend entry = parse_json(ResultDescription)
| where entry.requestId == "<request-id>"
| project TimeGenerated, entry
```

Application Insights:

- Requests: `requests | where timestamp > ago(1h) | summarize count(), avg(duration) by name, resultCode`
- Dependencies (Cosmos REST, Twilio HTTPS): `dependencies | summarize count(), avg(duration), failures = countif(success == false) by target, name`
- Exceptions: `exceptions | where timestamp > ago(24h) | summarize count() by type, outerMessage`
- Events: `customEvents | summarize count() by name` (auth, OTP, metadata, rate limits)

## Alerts

The infrastructure proposal lists the alert set. Create them once per environment:

```bash
RG=bookmarkly-prod-rg
APP=bookmarkly-api
AI=bookmarkly-prod-appi
COSMOS=bookmarkly-prod-cosmos

# Health check failing for 5 minutes
az monitor metrics alert create -n api-health -g $RG \
  --scopes "/subscriptions/<sub>/resourceGroups/$RG/providers/Microsoft.Web/sites/$APP" \
  --condition "avg HealthCheckStatus < 1" --window-size 5m --evaluation-frequency 1m \
  --description "Health endpoint failing"

# 5xx rate above 5% for 10 minutes
az monitor metrics alert create -n api-5xx -g $RG \
  --scopes "/subscriptions/<sub>/resourceGroups/$RG/providers/Microsoft.Web/sites/$APP" \
  --condition "avg Http5xx > 5" --window-size 10m --evaluation-frequency 5m \
  --description "Server error rate above 5%"

# CPU above 80% for 10 minutes
az monitor metrics alert create -n api-cpu -g $RG \
  --scopes "/subscriptions/<sub>/resourceGroups/$RG/providers/Microsoft.Web/sites/$APP" \
  --condition "avg CpuPercentage > 80" --window-size 10m --evaluation-frequency 5m \
  --description "App Service CPU saturated"

# Cosmos DB throttling (429s surface as TotalRequests with status code 429)
az monitor metrics alert create -n cosmos-429 -g $RG \
  --scopes "/subscriptions/<sub>/resourceGroups/$RG/providers/Microsoft.DocumentDB/databaseAccounts/$COSMOS" \
  --condition "total TotalRequests > 0" --window-size 5m --evaluation-frequency 1m \
  --description "Cosmos DB returned 429 responses"

# Deployment failure is reported by the API Deploy workflow and its job status.
```

Use the App Insights resource `$AI` for log-search alerts on `exceptions` and
`customEvents` (for example `event.auth.verify_failure` spikes), and route all alerts to
the operations action group.
