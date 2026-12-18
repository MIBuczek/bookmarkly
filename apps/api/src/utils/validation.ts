import { z, ZodError } from 'zod';
import isURL from 'validator/lib/isURL';

export type TValidationDetail = {
  path: string;
  message: string;
};

export class ValidationError extends Error {
  readonly status = 400;
  readonly details: TValidationDetail[];

  constructor(details: TValidationDetail[], message = 'Invalid request payload') {
    super(message);
    this.name = 'ValidationError';
    this.details = details;
  }
}

export const toValidationDetails = (error: ZodError, fallbackPath = 'body'): TValidationDetail[] =>
  error.issues.map((issue) => ({
    path: issue.path.length > 0 ? issue.path.join('.') : fallbackPath,
    message: issue.message,
  }));

const PHONE_PATTERN = /^\+[1-9]\d{8,14}$/;
const OTP_PATTERN = /^\d{6}$/;

export const SERVER_OWNED_LINK_FIELDS = ['id', 'userPhone', 'createdAt', 'updatedAt'] as const;
export const SERVER_OWNED_USER_FIELDS = ['id', 'tokenVersion', 'createdAt', 'updatedAt'] as const;
export const SERVER_OWNED_SETTINGS_FIELDS = [
  'id',
  'phone',
  'tokenVersion',
  'createdAt',
  'updatedAt',
] as const;

const secureObject = <T extends z.ZodRawShape>(shape: T, forbiddenFields: readonly string[] = []) =>
  z
    .object(shape)
    .passthrough()
    .superRefine((value, ctx) => {
      for (const field of forbiddenFields) {
        if (Object.prototype.hasOwnProperty.call(value, field)) {
          ctx.addIssue({
            code: 'custom',
            path: [field],
            message: `${field} is a server-owned field and cannot be provided`,
          });
        }
      }
    })
    .transform((value) => z.object(shape).parse(value));

const phoneSchema = z
  .string()
  .trim()
  .regex(PHONE_PATTERN, 'Phone number must use E.164 format (e.g., +1234567890)');

const settingsShape = {
  avatar: z.string(),
  fontSize: z.number().int().min(1).max(100),
  notification: z.enum(['granted', 'denied', 'undetermined']),
  appearance: z.enum(['light', 'dark', 'system']),
  language: z.string().trim().min(2).max(10),
};

const settingsUpdateShape = {
  avatar: settingsShape.avatar.optional(),
  fontSize: settingsShape.fontSize.optional(),
  notification: settingsShape.notification.optional(),
  appearance: settingsShape.appearance.optional(),
  language: settingsShape.language.optional(),
};

const settingsSchema = secureObject(settingsShape, SERVER_OWNED_SETTINGS_FIELDS);
const settingsUpdateSchema = secureObject(settingsUpdateShape, SERVER_OWNED_SETTINGS_FIELDS);

const signUpUserSchema = secureObject(
  {
    phone: phoneSchema,
    email: z.string().trim().email('Invalid email address'),
    name: z.string().trim().min(2, 'Name is too short').max(50, 'Name is too long'),
    settings: settingsSchema,
  },
  SERVER_OWNED_USER_FIELDS
);

export const signUpRequestSchema = secureObject(
  { user: signUpUserSchema },
  SERVER_OWNED_USER_FIELDS
);

export const signInRequestSchema = z.object({
  phone: phoneSchema,
});

export const verifyCodeRequestSchema = z.object({
  phone: phoneSchema,
  otp: z.string().regex(OTP_PATTERN, 'OTP must be 6 digits'),
});

export const userSettingsRequestSchema = secureObject(
  { settings: settingsUpdateSchema },
  SERVER_OWNED_SETTINGS_FIELDS
);

export const metadataRequestSchema = z.object({
  url: z.string().trim().min(1, 'URL is required'),
});

const linkUrlSchema = z
  .string()
  .trim()
  .refine((value) => isURL(value), 'A valid URL address is required');
const linkTitleSchema = z.string().max(200, 'Title is too long');

const linkCreateShape = {
  url: linkUrlSchema,
  title: linkTitleSchema,
  description: z.string(),
  image: z.string(),
  logo: z.string().optional(),
  author: z.string(),
  source: z.string().optional(),
  tags: z.array(z.string()),
  read: z.boolean().optional(),
  comments: z.string().optional(),
};

const linkUpdateShape = {
  url: linkUrlSchema.optional(),
  title: linkTitleSchema.optional(),
  description: z.string().optional(),
  image: z.string().optional(),
  logo: z.string().optional(),
  author: z.string().optional(),
  source: z.string().optional(),
  tags: z.array(z.string()).optional(),
  read: z.boolean().optional(),
  comments: z.string().optional(),
};

export const linkCreateSchema = secureObject(linkCreateShape, SERVER_OWNED_LINK_FIELDS);
export const linkUpdateSchema = secureObject(linkUpdateShape, SERVER_OWNED_LINK_FIELDS);

export const createLinkRequestSchema = secureObject(
  { link: linkCreateSchema },
  SERVER_OWNED_LINK_FIELDS
);

export const updateLinkRequestSchema = secureObject(
  { link: linkUpdateSchema },
  SERVER_OWNED_LINK_FIELDS
);

export const linkIdParamSchema = z.object({
  id: z.string().trim().min(1, 'Link ID is required'),
});

export const LINKS_PAGE_SIZE_DEFAULT = 20;
export const LINKS_PAGE_SIZE_MAX = 100;
export const LINKS_CONTINUATION_TOKEN_MAX_LENGTH = 4096;

export const linksQuerySchema = z.object({
  limit: z.coerce
    .number()
    .int('limit must be an integer')
    .min(1, 'limit must be at least 1')
    .max(LINKS_PAGE_SIZE_MAX, `limit must be at most ${LINKS_PAGE_SIZE_MAX}`)
    .default(LINKS_PAGE_SIZE_DEFAULT),
  continuationToken: z
    .string()
    .trim()
    .min(1, 'continuationToken must not be empty')
    .max(
      LINKS_CONTINUATION_TOKEN_MAX_LENGTH,
      `continuationToken must be at most ${LINKS_CONTINUATION_TOKEN_MAX_LENGTH} characters`
    )
    .optional(),
});
