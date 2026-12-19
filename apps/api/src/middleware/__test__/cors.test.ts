import type { Request, Response } from 'express';
import { create_cors } from '../cors';

const make_request = (origin?: string, method = 'GET'): Request =>
  ({ headers: origin ? { origin } : {}, method }) as unknown as Request;

const make_response = (): Response =>
  ({
    vary: jest.fn(),
    setHeader: jest.fn(),
    status: jest.fn().mockReturnThis(),
    end: jest.fn(),
  }) as unknown as Response;

describe('CORS middleware', () => {
  it('does nothing when no origins are allowed', () => {
    const next = jest.fn();
    const res = make_response();

    create_cors([])(make_request('https://app.example'), res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(res.vary).not.toHaveBeenCalled();
    expect(res.setHeader).not.toHaveBeenCalled();
  });

  it('allows a configured origin', () => {
    const next = jest.fn();
    const res = make_response();

    create_cors(['https://app.example'])(make_request('https://app.example'), res, next);

    expect(res.vary).toHaveBeenCalledWith('Origin');
    expect(res.setHeader).toHaveBeenCalledWith(
      'Access-Control-Allow-Origin',
      'https://app.example'
    );
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('ignores an origin that is not configured', () => {
    const next = jest.fn();
    const res = make_response();

    create_cors(['https://app.example'])(make_request('https://other.example'), res, next);

    expect(res.vary).toHaveBeenCalledWith('Origin');
    expect(res.setHeader).not.toHaveBeenCalledWith(
      'Access-Control-Allow-Origin',
      expect.anything()
    );
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('ignores requests without an Origin header', () => {
    const next = jest.fn();
    const res = make_response();

    create_cors(['https://app.example'])(make_request(), res, next);

    expect(res.vary).toHaveBeenCalledWith('Origin');
    expect(res.setHeader).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('answers a preflight request for an allowed origin', () => {
    const next = jest.fn();
    const res = make_response();

    create_cors(['https://app.example'])(make_request('https://app.example', 'OPTIONS'), res, next);

    expect(res.status).toHaveBeenCalledWith(204);
    expect(res.end).toHaveBeenCalledTimes(1);
    expect(res.setHeader).toHaveBeenCalledWith(
      'Access-Control-Allow-Methods',
      'GET,POST,PATCH,DELETE,OPTIONS'
    );
    expect(res.setHeader).toHaveBeenCalledWith(
      'Access-Control-Allow-Headers',
      'Authorization, Content-Type'
    );
    expect(next).not.toHaveBeenCalled();
  });
});
