import { NextFunction, Request, Response } from 'express';
import { ZodType } from 'zod';
import { toValidationDetails, TValidationDetail, ValidationError } from 'utils/validation';

type RequestPart = 'body' | 'params' | 'query';

export type RequestValidationSchemas = Partial<Record<RequestPart, ZodType>>;

/**
 * Validates the configured request parts with Zod, replaces body and params with
 * the parsed values, and forwards a stable validation error to the global handler.
 */
export const validate =
  (schemas: RequestValidationSchemas) =>
  (req: Request, res: Response, next: NextFunction): void => {
    const details: TValidationDetail[] = [];

    for (const part of ['body', 'params', 'query'] as const) {
      const schema = schemas[part];
      if (!schema) continue;

      const result = schema.safeParse(req[part]);
      if (!result.success) {
        details.push(...toValidationDetails(result.error, part));
        continue;
      }

      if (part === 'body') req.body = result.data;
      if (part === 'params') req.params = result.data as Request['params'];
      // Express 5 exposes query through a getter, so query validation does not replace it.
    }

    if (details.length > 0) {
      next(new ValidationError(details));
      return;
    }

    next();
  };
