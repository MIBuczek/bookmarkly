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
