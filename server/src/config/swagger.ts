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
    '/webhooks/github': {
      post: {
        summary: 'Receive a signed GitHub webhook delivery',
        parameters: [
          {
            name: 'X-Hub-Signature-256',
            in: 'header',
            required: true,
            schema: { type: 'string', pattern: '^sha256=[A-Fa-f0-9]{64}$' },
          },
          {
            name: 'X-GitHub-Event',
            in: 'header',
            required: true,
            schema: { type: 'string', example: 'pull_request' },
          },
          {
            name: 'X-GitHub-Delivery',
            in: 'header',
            required: true,
            schema: { type: 'string', format: 'uuid' },
          },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { type: 'object' },
            },
          },
        },
        responses: {
          '200': {
            description: 'The delivery was processed, ignored, or already handled.',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/WebhookProcessResult' },
              },
            },
          },
          '400': errorResponse,
          '401': errorResponse,
          '413': errorResponse,
          '502': errorResponse,
        },
      },
    },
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
    '/github/status': {
      get: {
        summary: 'Check whether the authenticated GitHub token is still valid',
        security: [{ cookieAuth: [] }],
        responses: {
          '200': {
            description: 'The GitHub connection status without any token data.',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/GitHubConnectionStatusResponse' },
              },
            },
          },
          '401': errorResponse,
          '502': errorResponse,
        },
      },
    },
    '/copilot/zap-draft': {
      post: {
        summary: 'Generate a reviewable inactive Zap draft with Groq',
        security: [{ cookieAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/CopilotPromptRequest' },
            },
          },
        },
        responses: {
          '200': {
            description: 'The generated draft, validated against the Zap schema and forced to inactive.',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/CopilotDraftResponse' },
              },
            },
          },
          '400': errorResponse,
          '401': errorResponse,
          '429': errorResponse,
          '502': errorResponse,
          '503': errorResponse,
        },
      },
    },
    '/zaps': {
      get: {
        summary: 'List Zaps owned by the authenticated user',
        security: [{ cookieAuth: [] }],
        responses: {
          '200': {
            description: 'The user-owned Zaps.',
            content: {
              'application/json': {
                schema: {
                  type: 'array',
                  items: { $ref: '#/components/schemas/ZapResponse' },
                },
              },
            },
          },
          '401': errorResponse,
        },
      },
      post: {
        summary: 'Create a Zap owned by the authenticated user',
        security: [{ cookieAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/ZapCreateRequest' },
            },
          },
        },
        responses: {
          '201': {
            description: 'The created Zap.',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/ZapResponse' },
              },
            },
          },
          '400': errorResponse,
          '401': errorResponse,
        },
      },
    },
    '/zaps/{id}': {
      parameters: [
        {
          name: 'id',
          in: 'path',
          required: true,
          schema: { type: 'string' },
          description: 'The Zap identifier.',
        },
      ],
      get: {
        summary: 'Get a Zap owned by the authenticated user',
        security: [{ cookieAuth: [] }],
        responses: {
          '200': {
            description: 'The requested Zap.',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/ZapResponse' },
              },
            },
          },
          '400': errorResponse,
          '401': errorResponse,
          '404': errorResponse,
        },
      },
      patch: {
        summary: 'Update a Zap owned by the authenticated user',
        security: [{ cookieAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/ZapPatchRequest' },
            },
          },
        },
        responses: {
          '200': {
            description: 'The updated Zap.',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/ZapResponse' },
              },
            },
          },
          '400': errorResponse,
          '401': errorResponse,
          '404': errorResponse,
          '409': errorResponse,
        },
      },
      delete: {
        summary: 'Delete a Zap owned by the authenticated user',
        security: [{ cookieAuth: [] }],
        responses: {
          '204': { description: 'The Zap was deleted.' },
          '400': errorResponse,
          '401': errorResponse,
          '404': errorResponse,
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
      GitHubConnectionStatusResponse: {
        type: 'object',
        required: ['status'],
        properties: {
          status: { type: 'string', enum: ['connected', 'token_expired', 'not_configured'] },
        },
      },
      CopilotPromptRequest: {
        type: 'object',
        additionalProperties: false,
        required: ['prompt'],
        properties: {
          prompt: { type: 'string', minLength: 5, maxLength: 1000 },
        },
      },
      CopilotDraft: {
        type: 'object',
        required: ['name', 'status', 'trigger', 'action'],
        properties: {
          name: { type: 'string', minLength: 1, maxLength: 100 },
          status: { type: 'string', enum: ['inactive'] },
          trigger: { $ref: '#/components/schemas/ZapTrigger' },
          action: { $ref: '#/components/schemas/ZapAction' },
        },
      },
      CopilotDraftResponse: {
        type: 'object',
        required: ['draft'],
        properties: {
          draft: { $ref: '#/components/schemas/CopilotDraft' },
        },
      },
      WebhookProcessResult: {
        type: 'object',
        required: ['status'],
        properties: {
          status: { type: 'string', enum: ['processed', 'ignored', 'duplicate'] },
          commentsCreated: { type: 'integer', minimum: 0 },
        },
      },
      ZapTrigger: {
        type: 'object',
        additionalProperties: false,
        required: ['app', 'event', 'config'],
        properties: {
          app: { type: 'string', enum: ['github'] },
          event: { type: 'string', enum: ['pull_request.opened'] },
          config: {
            type: 'object',
            additionalProperties: false,
            required: ['repository'],
            properties: {
              repository: {
                type: 'string',
                minLength: 1,
                maxLength: 100,
                pattern: '^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$',
                example: 'owner/repository',
              },
            },
          },
        },
      },
      ZapAction: {
        type: 'object',
        additionalProperties: false,
        required: ['app', 'event', 'config'],
        properties: {
          app: { type: 'string', enum: ['github'] },
          event: { type: 'string', enum: ['pull_request.create_comment'] },
          config: {
            type: 'object',
            additionalProperties: false,
            required: ['commentTemplate'],
            properties: {
              commentTemplate: {
                type: 'string',
                minLength: 1,
                maxLength: 10000,
                example: 'Thanks for opening this PR!',
              },
            },
          },
        },
      },
      DiscordZapActionInput: {
        type: 'object',
        additionalProperties: false,
        required: ['app', 'event', 'config'],
        properties: {
          app: { type: 'string', enum: ['discord'] },
          event: { type: 'string', enum: ['discord.post_message'] },
          config: {
            type: 'object',
            additionalProperties: false,
            required: ['commentTemplate', 'webhookUrl'],
            properties: {
              commentTemplate: { type: 'string', minLength: 1, maxLength: 2000 },
              webhookUrl: {
                type: 'string',
                format: 'uri',
                maxLength: 2048,
                description: 'An official HTTPS Discord Incoming Webhook URL.',
              },
            },
          },
        },
      },
      DiscordZapActionPatch: {
        type: 'object',
        additionalProperties: false,
        required: ['app', 'event', 'config'],
        properties: {
          app: { type: 'string', enum: ['discord'] },
          event: { type: 'string', enum: ['discord.post_message'] },
          config: {
            type: 'object',
            additionalProperties: false,
            required: ['commentTemplate'],
            properties: {
              commentTemplate: { type: 'string', minLength: 1, maxLength: 2000 },
              webhookUrl: {
                type: 'string',
                format: 'uri',
                maxLength: 2048,
                description: 'Provide only when replacing the stored Discord webhook URL. Blank values are treated as omitted.',
              },
            },
          },
        },
      },
      DiscordZapActionResponse: {
        type: 'object',
        additionalProperties: false,
        required: ['app', 'event', 'config'],
        properties: {
          app: { type: 'string', enum: ['discord'] },
          event: { type: 'string', enum: ['discord.post_message'] },
          config: {
            type: 'object',
            additionalProperties: false,
            required: ['commentTemplate', 'hasWebhookUrl'],
            properties: {
              commentTemplate: { type: 'string', minLength: 1, maxLength: 2000 },
              hasWebhookUrl: { type: 'boolean' },
            },
          },
        },
      },
      SlackZapActionInput: {
        type: 'object',
        additionalProperties: false,
        required: ['app', 'event', 'config'],
        properties: {
          app: { type: 'string', enum: ['slack'] },
          event: { type: 'string', enum: ['slack.post_message'] },
          config: {
            type: 'object',
            additionalProperties: false,
            required: ['commentTemplate', 'webhookUrl'],
            properties: {
              commentTemplate: { type: 'string', minLength: 1, maxLength: 2000 },
              webhookUrl: {
                type: 'string',
                format: 'uri',
                minLength: 1,
                maxLength: 2048,
                pattern: '^https://hooks\\.slack\\.com/services/[A-Za-z0-9_-]+/[A-Za-z0-9_-]+/[A-Za-z0-9_-]+/?$',
                description: 'An official HTTPS Slack Incoming Webhook URL.',
              },
            },
          },
        },
      },
      SlackZapActionPatch: {
        type: 'object',
        additionalProperties: false,
        required: ['app', 'event', 'config'],
        properties: {
          app: { type: 'string', enum: ['slack'] },
          event: { type: 'string', enum: ['slack.post_message'] },
          config: {
            type: 'object',
            additionalProperties: false,
            required: ['commentTemplate'],
            properties: {
              commentTemplate: { type: 'string', minLength: 1, maxLength: 2000 },
              webhookUrl: {
                type: 'string',
                maxLength: 2048,
                pattern: '^(?:https://hooks\\.slack\\.com/services/[A-Za-z0-9_-]+/[A-Za-z0-9_-]+/[A-Za-z0-9_-]+/?|\\s*)$',
                description: 'Provide only when replacing the stored Slack webhook URL. Blank values are treated as omitted.',
              },
            },
          },
        },
      },
      SlackZapActionResponse: {
        type: 'object',
        additionalProperties: false,
        required: ['app', 'event', 'config'],
        properties: {
          app: { type: 'string', enum: ['slack'] },
          event: { type: 'string', enum: ['slack.post_message'] },
          config: {
            type: 'object',
            additionalProperties: false,
            required: ['commentTemplate', 'hasWebhookUrl'],
            properties: {
              commentTemplate: { type: 'string', minLength: 1, maxLength: 2000 },
              hasWebhookUrl: { type: 'boolean' },
            },
          },
        },
      },
      ZapResponse: {
        type: 'object',
        required: ['id', 'name', 'status', 'trigger', 'action', 'createdAt', 'updatedAt'],
        properties: {
          id: { type: 'string' },
          name: { type: 'string' },
          status: { type: 'string', enum: ['active', 'inactive'] },
          trigger: { $ref: '#/components/schemas/ZapTrigger' },
          action: {
            oneOf: [
              { $ref: '#/components/schemas/ZapAction' },
              { $ref: '#/components/schemas/DiscordZapActionResponse' },
              { $ref: '#/components/schemas/SlackZapActionResponse' },
            ],
          },
          createdAt: { type: 'string', format: 'date-time' },
          updatedAt: { type: 'string', format: 'date-time' },
        },
      },
      ZapCreateRequest: {
        type: 'object',
        description: 'Active Zaps require a real GitHub repository instead of the owner/repository placeholder.',
        additionalProperties: false,
        required: ['name'],
        properties: {
          name: { type: 'string', minLength: 1, maxLength: 100 },
          status: { type: 'string', enum: ['active', 'inactive'], default: 'inactive' },
          trigger: { $ref: '#/components/schemas/ZapTrigger' },
          action: {
            oneOf: [
              { $ref: '#/components/schemas/ZapAction' },
              { $ref: '#/components/schemas/DiscordZapActionInput' },
              { $ref: '#/components/schemas/SlackZapActionInput' },
            ],
          },
        },
      },
      ZapPatchRequest: {
        type: 'object',
        description: 'Activation is rejected while the owner/repository placeholder remains configured.',
        additionalProperties: false,
        minProperties: 1,
        properties: {
          name: { type: 'string', minLength: 1, maxLength: 100 },
          status: { type: 'string', enum: ['active', 'inactive'] },
          trigger: { $ref: '#/components/schemas/ZapTrigger' },
          action: {
            oneOf: [
              { $ref: '#/components/schemas/ZapAction' },
              { $ref: '#/components/schemas/DiscordZapActionPatch' },
              { $ref: '#/components/schemas/SlackZapActionPatch' },
            ],
          },
        },
      },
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
