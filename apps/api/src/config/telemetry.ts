import debug from 'debug';
import { env } from 'config/env';
import { log_event } from 'utils/log';

const log = debug('app:telemetry');

export type TTelemetryProperties = Record<string, string | number | boolean>;
export type TTelemetry = {
  trackEvent(name: string, properties?: TTelemetryProperties): void;
  trackException(error: Error, properties?: TTelemetryProperties): void;
  flush(): void;
};

let telemetry: TTelemetry | undefined;

/**
 * Starts Application Insights when a connection string is configured.
 *
 * Without one the API stays a plain stdout logger: local runs, tests, and CI need
 * no Azure resource. The SDK is loaded lazily so those runs never pay for the
 * OpenTelemetry bootstrap.
 */
export const init_telemetry = (
  connectionString: string | undefined = env.APPLICATIONINSIGHTS_CONNECTION_STRING
): boolean => {
  if (!connectionString) {
    log('Application Insights disabled: no connection string');
    return false;
  }

  if (telemetry) return true;

  // eslint-disable-next-line @typescript-eslint/no-require-imports -- keeps OpenTelemetry out of tests and cold start
  const app_insights = require('applicationinsights') as typeof import('applicationinsights');
  const client = new app_insights.TelemetryClient(connectionString);

  app_insights.useAzureMonitor({
    azureMonitorExporterOptions: { connectionString },
    enableAutoCollectRequests: true,
    enableAutoCollectDependencies: true,
  });

  telemetry = {
    trackEvent: (name, properties) => client.trackEvent({ name, properties }),
    trackException: (error, properties) => client.trackException({ exception: error, properties }),
    flush: () => client.flush(),
  };

  return true;
};

/** Records a product event as a JSON log line and, when enabled, an App Insights event. */
export const record_event = (name: string, properties: TTelemetryProperties = {}): void => {
  log_event('info', `event.${name}`, properties);
  telemetry?.trackEvent(name, properties);
};

export const track_event = (name: string, properties?: TTelemetryProperties): void => {
  telemetry?.trackEvent(name, properties);
};

export const track_exception = (error: Error, properties?: TTelemetryProperties): void => {
  telemetry?.trackException(error, properties);
};

export const flush_telemetry = (): void => {
  telemetry?.flush();
};

export const is_telemetry_enabled = (): boolean => telemetry !== undefined;

/** Test hook: forgets the client so a suite can exercise both modes. */
export const reset_telemetry = (): void => {
  telemetry = undefined;
};
