import {
  flush_telemetry,
  init_telemetry,
  is_telemetry_enabled,
  record_event,
  reset_telemetry,
  track_event,
  track_exception,
} from 'config/telemetry';

const trackEvent = jest.fn();
const trackException = jest.fn();
const flush = jest.fn();
const useAzureMonitor = jest.fn();
const TelemetryClient = jest.fn();

jest.mock('applicationinsights', () => ({
  useAzureMonitor: (options: unknown) => useAzureMonitor(options),
  TelemetryClient: class {
    constructor(connectionString?: string) {
      TelemetryClient(connectionString);
    }

    trackEvent = trackEvent;
    trackException = trackException;
    flush = flush;
  },
}));

describe('telemetry', () => {
  let stdout: jest.SpyInstance;

  beforeEach(() => {
    reset_telemetry();
    jest.clearAllMocks();
    stdout = jest.spyOn(process.stdout, 'write').mockImplementation(() => true);
  });

  afterEach(() => {
    reset_telemetry();
    jest.restoreAllMocks();
  });

  it('stays disabled without a connection string', () => {
    expect(init_telemetry(undefined)).toBe(false);
    expect(is_telemetry_enabled()).toBe(false);
    expect(useAzureMonitor).not.toHaveBeenCalled();
  });

  it('does nothing when tracking while disabled', () => {
    record_event('auth.sign_in', { known_user: true });
    track_event('manual');
    track_exception(new Error('boom'));
    flush_telemetry();

    expect(trackEvent).not.toHaveBeenCalled();
    expect(trackException).not.toHaveBeenCalled();
    expect(flush).not.toHaveBeenCalled();
    expect(stdout).toHaveBeenCalled();
  });

  it('starts Application Insights once when configured', () => {
    expect(init_telemetry('InstrumentationKey=test')).toBe(true);
    expect(init_telemetry('InstrumentationKey=test')).toBe(true);

    expect(useAzureMonitor).toHaveBeenCalledTimes(1);
    expect(useAzureMonitor).toHaveBeenCalledWith(
      expect.objectContaining({
        azureMonitorExporterOptions: { connectionString: 'InstrumentationKey=test' },
        enableAutoCollectRequests: true,
        enableAutoCollectDependencies: true,
      })
    );
    expect(TelemetryClient).toHaveBeenCalledTimes(1);
    expect(is_telemetry_enabled()).toBe(true);
  });

  it('forwards events, exceptions, and flush to the client', () => {
    init_telemetry('InstrumentationKey=test');

    record_event('otp.sent', { channel: 'sms' });
    track_event('manual', { a: 1 });
    track_exception(new Error('boom'), { requestId: 'req-1' });
    flush_telemetry();

    expect(trackEvent).toHaveBeenCalledWith({ name: 'otp.sent', properties: { channel: 'sms' } });
    expect(trackEvent).toHaveBeenCalledWith({ name: 'manual', properties: { a: 1 } });
    expect(trackException).toHaveBeenCalledWith({
      exception: expect.any(Error),
      properties: { requestId: 'req-1' },
    });
    expect(flush).toHaveBeenCalledTimes(1);
  });

  it('mirrors events into the JSON log stream', () => {
    record_event('auth.sign_up', { new_user: true });

    const entry = JSON.parse(String(stdout.mock.calls[0][0]));

    expect(entry).toMatchObject({ level: 'info', event: 'event.auth.sign_up', new_user: true });
  });
});
