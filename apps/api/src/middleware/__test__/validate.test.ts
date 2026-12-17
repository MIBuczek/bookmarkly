import { Request, Response } from 'express';
import { z } from 'zod';
import { validate } from '../validate';
import { ValidationError } from 'utils/validation';

describe('validate middleware', () => {
  it('replaces body and params with parsed, stripped values', () => {
    const req = {
      body: { name: '  Test  ', extra: true },
      params: { id: ' link-1 ' },
      query: {},
    } as unknown as Request;
    const next = jest.fn();
    const middleware = validate({
      body: z.object({ name: z.string().trim().min(2) }),
      params: z.object({ id: z.string().trim().min(1) }),
    });

    middleware(req, {} as Response, next);

    expect(req.body).toEqual({ name: 'Test' });
    expect(req.params).toEqual({ id: 'link-1' });
    expect(next).toHaveBeenCalledWith();
  });

  it('forwards a stable validation error', () => {
    const req = {
      body: { name: 'x' },
      params: {},
      query: {},
    } as unknown as Request;
    const next = jest.fn();
    const middleware = validate({ body: z.object({ name: z.string().min(2) }) });

    middleware(req, {} as Response, next);

    const error = next.mock.calls[0][0];
    expect(error).toBeInstanceOf(ValidationError);
    expect(error).toMatchObject({
      status: 400,
      name: 'ValidationError',
      message: 'Invalid request payload',
      details: [expect.objectContaining({ path: 'name' })],
    });
  });
});
