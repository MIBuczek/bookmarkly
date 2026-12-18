import swaggerJsdoc from 'swagger-jsdoc';
import path from 'path';

const swaggerOptions: swaggerJsdoc.Options = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'Bookmarkly API',
      version: '1.0.0',
      description: 'API documentation for the Bookmarkly service',
    },
    servers: [
      {
        url: 'localhost',
        description: 'Local development server via Nginx',
      },
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
        },
      },
      schemas: {
        ErrorResponse: {
          type: 'object',
          required: ['error', 'message', 'requestId'],
          properties: {
            error: {
              type: 'string',
              example: 'NotFound',
              description: 'Stable error code for client branching.',
            },
            message: {
              type: 'string',
              example: 'Route not found',
            },
            requestId: {
              type: 'string',
              format: 'uuid',
              description: 'Correlates the response with server logs.',
            },
            details: {
              type: 'array',
              description: 'Validation failures for ValidationError responses.',
              items: {
                type: 'object',
                required: ['path', 'message'],
                properties: {
                  path: { type: 'string', example: 'link.url' },
                  message: { type: 'string', example: 'Invalid URL' },
                },
              },
            },
            retryAfter: {
              type: 'integer',
              description: 'Seconds to wait before retrying a rate-limited request.',
            },
          },
        },
      },
    },
  },
  explorer: true,
  swaggerOptions: {
    validatorUrl: null,
  },
  apis: [
    path.join(__dirname, '../routes/*.{ts,js}'),
    path.join(__dirname, '../controllers/*.{ts,js}'),
    path.join(__dirname, '../models/*.{ts,js}'),
  ],
};

export default swaggerOptions;
