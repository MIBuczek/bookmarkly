import { etag_of, is_precondition_failed } from '../concurrency';

describe('optimistic concurrency helpers', () => {
  it('detects precondition failures by code or status code', () => {
    expect(is_precondition_failed({ code: 412 })).toBe(true);
    expect(is_precondition_failed({ statusCode: 412 })).toBe(true);
    expect(is_precondition_failed({ code: 409 })).toBe(false);
    expect(is_precondition_failed(new Error('Precondition failed'))).toBe(false);
    expect(is_precondition_failed(null)).toBe(false);
    expect(is_precondition_failed('412')).toBe(false);
  });

  it('reads an ETag only when it is a non-empty string', () => {
    expect(etag_of({ _etag: '"abc"' })).toBe('"abc"');
    expect(etag_of({ _etag: '' })).toBeUndefined();
    expect(etag_of({})).toBeUndefined();
    expect(etag_of(undefined)).toBeUndefined();
  });
});
