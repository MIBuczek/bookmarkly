import swaggerJsdoc from 'swagger-jsdoc';
import swaggerOptions from '../swagger';

type SwaggerSpec = {
  components: { schemas: Record<string, any> };
  paths: Record<string, any>;
};

const spec = swaggerJsdoc(swaggerOptions) as SwaggerSpec;

describe('Swagger API contracts', () => {
  it('documents the notification permission as the Expo wire string', () => {
    expect(spec.components.schemas.UserSettings.properties.notification).toMatchObject({
      type: 'string',
      enum: ['granted', 'denied', 'undetermined'],
    });
  });

  it('documents the shared error response shape', () => {
    const schema = spec.components.schemas.ErrorResponse;

    expect(schema.required).toEqual(['error', 'message', 'requestId']);
    expect(schema.properties.error.example).toBe('NotFound');
    expect(schema.properties.details.items.required).toEqual(['path', 'message']);
  });

  it('documents the verify-session contract', () => {
    const responses = spec.paths['/api/verify-session'].get.responses;

    expect(responses['200']).toBeDefined();
    expect(responses['401'].description).toContain('Bearer');
    expect(responses['404']).toBeDefined();
  });

  it('documents unauthenticated health checks', () => {
    expect(spec.paths['/api'].get.responses['200']).toBeDefined();
    expect(spec.paths['/api/health'].get.responses['200']).toBeDefined();
  });

  it('documents the sign-up request as a user payload', () => {
    const schema = spec.paths['/api/sign-up'].post.requestBody.content['application/json'].schema;
    expect(schema.properties.user.$ref).toBe('#/components/schemas/SignUpUser');
  });

  it('documents verify-code and user-settings responses', () => {
    const verifyCode =
      spec.paths['/api/verify-code'].post.responses['200'].content['application/json'].schema;
    expect(verifyCode.properties.user.$ref).toBe('#/components/schemas/User');

    const settings =
      spec.paths['/api/user-settings'].patch.responses['200'].content['application/json'].schema;
    expect(settings.properties.settings.$ref).toBe('#/components/schemas/UserSettings');
  });

  it('documents link request and response shapes', () => {
    const links = spec.paths['/api/links'];
    expect(
      links.get.responses['200'].content['application/json'].schema.properties.links.items.$ref
    ).toBe('#/components/schemas/Link');
    expect(links.post.requestBody.content['application/json'].schema.properties.link.$ref).toBe(
      '#/components/schemas/LinkInput'
    );
    expect(
      links.post.responses['201'].content['application/json'].schema.properties.data.$ref
    ).toBe('#/components/schemas/Link');

    const update = spec.paths['/api/links/{id}'].patch;
    expect(update.requestBody.content['application/json'].schema.properties.link.$ref).toBe(
      '#/components/schemas/LinkUpdate'
    );
  });

  it('documents generate-metadata response data and failure modes', () => {
    const responses = spec.paths['/api/generate-metadata'].post.responses;
    const response = responses['201'].content['application/json'].schema;

    expect(response.properties.data.$ref).toBe('#/components/schemas/LinkMetadata');
    expect(responses['400']).toBeDefined();
    expect(responses['401']).toBeDefined();
    expect(responses['502']).toBeDefined();
    expect(responses['504']).toBeDefined();
  });
});
