const errorResponse = {
  description: 'The request could not be completed.',
  content: {
    'application/json': {
      schema: { $ref: '#/components/schemas/ErrorResponse' },
    },
  },
};

export const openApiDocument = {
  openapi: '3.0.3',
  info: {
    title: 'Workflow Automation API',
    version: '1.0.0',
    description: 'REST API for the Workflow Automation application.',
  },
  servers: [{ url: '/api' }],
  paths: {
    '/auth/github': {
      get: {
        summary: 'Start GitHub OAuth',
        description: 'Redirects the browser to GitHub after storing a random OAuth state in the session.',
        responses: {
          '302': { description: 'Redirect to GitHub authorization.' },
        },
      },
    },
    '/auth/github/callback': {
      get: {
        summary: 'Complete GitHub OAuth',
        parameters: [
          { name: 'code', in: 'query', schema: { type: 'string' } },
          { name: 'state', in: 'query', required: true, schema: { type: 'string' } },
        ],
        responses: {
          '302': { description: 'Redirect to the Angular dashboard after success or to login after an OAuth failure.' },
        },
      },
    },
    '/auth/me': {
      get: {
        summary: 'Get the authenticated user',
        security: [{ cookieAuth: [] }],
        responses: {
          '200': {
            description: 'The authenticated GitHub user, without access token data.',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/UserResponse' },
              },
            },
          },
          '401': errorResponse,
        },
      },
    },
    '/auth/logout': {
      post: {
        summary: 'Destroy the authenticated session',
        security: [{ cookieAuth: [] }],
        responses: {
          '204': { description: 'The session was destroyed.' },
          '401': errorResponse,
        },
      },
    },
    '/health': {
      get: {
        summary: 'Check API and database health',
        responses: {
          '200': {
            description: 'The API and MongoDB are healthy.',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/HealthResponse' },
              },
            },
          },
          '503': {
            description: 'The database is disconnected.',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/HealthResponse' },
              },
            },
          },
        },
      },
    },
  },
  components: {
    securitySchemes: {
      cookieAuth: {
        type: 'apiKey',
        in: 'cookie',
        name: 'workflow.sid',
      },
    },
    schemas: {
      UserResponse: {
        type: 'object',
        required: ['id', 'githubId', 'username'],
        properties: {
          id: { type: 'string' },
          githubId: { type: 'string' },
          username: { type: 'string' },
          avatarUrl: { type: 'string', format: 'uri' },
        },
      },
      HealthResponse: {
        type: 'object',
        required: ['status', 'database', 'timestamp'],
        properties: {
          status: { type: 'string', enum: ['healthy', 'unhealthy'] },
          database: { type: 'string', enum: ['connected', 'disconnected'] },
          timestamp: { type: 'string', format: 'date-time' },
        },
      },
      ErrorResponse: {
        type: 'object',
        required: ['error'],
        properties: {
          error: { type: 'string' },
        },
      },
    },
  },
};
