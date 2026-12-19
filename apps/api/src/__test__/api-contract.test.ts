/**
 * Keeps the published Swagger contract aligned with the code and the shared types.
 *
 * The spec is generated from the JSDoc in the same way the build does, so a route
 * added without documentation, or a response schema that drifts from
 * `@bookmarkly/shared/types`, fails here instead of at integration time.
 */
import swaggerJsdoc from 'swagger-jsdoc';
import swaggerOptions from 'config/swagger';
import app_router from 'routes';
import type { TApiErrorResponse, TLink, TLinksResponse } from '@bookmarkly/shared/types';

jest.mock('url-metadata', () => ({ __esModule: true, default: jest.fn() }));

type TOperation = {
  security?: unknown[];
  responses?: Record<string, unknown>;
};

type TSpec = {
  paths: Record<string, Record<string, TOperation>>;
  servers?: { url: string; description?: string }[];
  components: { schemas: Record<string, { required?: string[]; properties?: object }> };
};

const spec = swaggerJsdoc(swaggerOptions) as unknown as TSpec;

const PUBLIC_OPERATIONS = new Set([
  'get /api',
  'get /api/health',
  'get /api/health/ready',
  'post /api/sign-up',
  'post /api/sign-in',
  'post /api/verify-code',
]);

const sample_link: TLink = {
  id: 'link-1',
  userPhone: '+15550000000',
  url: 'https://example.com',
  title: 'Example',
  description: 'Description',
  image: 'https://example.com/image.png',
  logo: 'https://example.com/logo.png',
  author: 'Author',
  source: 'Source',
  tags: ['example'],
  read: false,
  comments: 'Notes',
  createdAt: '2024-01-01T00:00:00.000Z',
};

const registered_routes = (): { method: string; path: string }[] => {
  const stack = (
    app_router as unknown as { stack: { route?: { path: string; methods: object } }[] }
  ).stack;
  const routes: { method: string; path: string }[] = [];

  for (const layer of stack) {
    if (!layer.route) continue;

    for (const method of Object.keys(layer.route.methods)) {
      const path = layer.route.path === '/' ? '/api' : `/api${layer.route.path}`;

      routes.push({
        method: method.toLowerCase(),
        path: path.replace(/:(\w+)/g, '{$1}'),
      });
    }
  }

  return routes;
};

describe('Swagger contract', () => {
  it('uses the configured server URL or the current host', () => {
    expect(spec.servers?.[0]?.url).toBe(process.env.SWAGGER_SERVER_URL || '/');
  });

  it('documents every registered route', () => {
    const routes = registered_routes();

    expect(routes.length).toBeGreaterThan(0);

    for (const { method, path } of routes) {
      expect({ method, path, documented: Boolean(spec.paths[path]?.[method]) }).toEqual({
        method,
        path,
        documented: true,
      });
    }
  });

  it('declares bearer auth on every non-public operation', () => {
    for (const [path, operations] of Object.entries(spec.paths)) {
      for (const [method, operation] of Object.entries(operations)) {
        const key = `${method} ${path}`;

        if (PUBLIC_OPERATIONS.has(key)) {
          expect(operation.security).toBeUndefined();
        } else {
          expect(operation.security).toEqual([{ bearerAuth: [] }]);
        }
      }
    }
  });

  it('describes a response for every operation', () => {
    for (const [path, operations] of Object.entries(spec.paths)) {
      for (const [method, operation] of Object.entries(operations)) {
        expect(Object.keys(operation.responses ?? {}).length).toBeGreaterThan(0);
        expect(`${method} ${path}`).toEqual(expect.any(String));
      }
    }
  });

  it('keeps the Link schema in step with TLink', () => {
    const link_schema = spec.components.schemas.Link;

    expect([...(link_schema.required ?? [])].sort()).toEqual(Object.keys(sample_link).sort());
    expect(Object.keys(link_schema.properties ?? {}).sort()).toEqual(
      Object.keys(sample_link).sort()
    );
  });

  it('keeps the links page schema in step with TLinksResponse', () => {
    const page_schema = spec.paths['/api/links'].get.responses?.['200'] as {
      content: { 'application/json': { schema: { required?: string[]; properties?: object } } };
    };
    const response_schema = page_schema.content['application/json'].schema;
    const expected: (keyof TLinksResponse)[] = ['count', 'links', 'continuationToken'];

    expect([...(response_schema.required ?? [])].sort()).toEqual([...expected].sort());
    expect(Object.keys(response_schema.properties ?? {}).sort()).toEqual([...expected].sort());
  });

  it('keeps the ErrorResponse schema in step with TApiErrorResponse', () => {
    const error_schema = spec.components.schemas.ErrorResponse;
    const required: (keyof TApiErrorResponse)[] = ['error', 'message', 'requestId'];

    expect(error_schema.required).toEqual(required);

    for (const field of required) {
      expect(error_schema.properties).toHaveProperty(field);
    }
  });
});
