const openapiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'Notes API',
    version: '1.0.0',
    description:
      'Multi-user notes service with JWT authentication, ownership, and note sharing.',
    contact: {
      name: 'Deepak Modi',
      email: 'deepakmodi8676@gmail.com',
    },
  },
  servers: [{ url: '/', description: 'Current server' }],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
    },
    schemas: {
      Credentials: {
        type: 'object',
        required: ['email', 'password'],
        properties: {
          email: { type: 'string', format: 'email' },
          password: { type: 'string', minLength: 8 },
        },
      },
      LoginResponse: {
        type: 'object',
        properties: { access_token: { type: 'string' } },
      },
      Note: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          title: { type: 'string' },
          content: { type: 'string' },
          created_at: { type: 'string', format: 'date-time' },
          updated_at: { type: 'string', format: 'date-time' },
        },
      },
      NoteInput: {
        type: 'object',
        required: ['title'],
        properties: {
          title: { type: 'string', minLength: 1, maxLength: 255 },
          content: { type: 'string' },
        },
      },
      ShareInput: {
        type: 'object',
        required: ['share_with_email'],
        properties: { share_with_email: { type: 'string', format: 'email' } },
      },
      Message: {
        type: 'object',
        properties: { message: { type: 'string' } },
      },
      AboutResponse: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          email: { type: 'string' },
          'my features': {
            type: 'object',
            additionalProperties: { type: 'string' },
          },
        },
      },
      TrashedNote: {
        allOf: [
          { $ref: '#/components/schemas/Note' },
          {
            type: 'object',
            properties: { deleted_at: { type: 'string', format: 'date-time' } },
          },
        ],
      },
      NoteVersion: {
        type: 'object',
        properties: {
          version: { type: 'integer' },
          title: { type: 'string' },
          content: { type: 'string' },
          edited_by: { type: 'string', format: 'uuid', nullable: true },
          created_at: { type: 'string', format: 'date-time' },
        },
      },
    },
    responses: {
      Unauthorized: {
        description: 'Authentication required or invalid',
        content: {
          'application/json': { schema: { $ref: '#/components/schemas/Message' } },
        },
      },
      NotFound: {
        description: 'Resource not found',
        content: {
          'application/json': { schema: { $ref: '#/components/schemas/Message' } },
        },
      },
      Forbidden: {
        description: 'Authenticated but not allowed',
        content: {
          'application/json': { schema: { $ref: '#/components/schemas/Message' } },
        },
      },
      ValidationError: {
        description: 'Request payload failed validation',
        content: {
          'application/json': { schema: { $ref: '#/components/schemas/Message' } },
        },
      },
    },
  },
  paths: {
    '/register': {
      post: {
        summary: 'Register a new user',
        tags: ['Auth'],
        requestBody: {
          required: true,
          content: {
            'application/json': { schema: { $ref: '#/components/schemas/Credentials' } },
          },
        },
        responses: {
          201: {
            description: 'User created',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/Message' } },
            },
          },
          400: { $ref: '#/components/responses/ValidationError' },
          409: {
            description: 'Email already registered',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/Message' } },
            },
          },
        },
      },
    },
    '/login': {
      post: {
        summary: 'Log in and receive a JWT',
        tags: ['Auth'],
        requestBody: {
          required: true,
          content: {
            'application/json': { schema: { $ref: '#/components/schemas/Credentials' } },
          },
        },
        responses: {
          200: {
            description: 'Authenticated',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/LoginResponse' },
              },
            },
          },
          401: { $ref: '#/components/responses/Unauthorized' },
        },
      },
    },
    '/notes': {
      get: {
        summary: "List notes created by the authenticated user",
        tags: ['Notes'],
        security: [{ bearerAuth: [] }],
        responses: {
          200: {
            description: 'List of notes',
            content: {
              'application/json': {
                schema: { type: 'array', items: { $ref: '#/components/schemas/Note' } },
              },
            },
          },
          401: { $ref: '#/components/responses/Unauthorized' },
        },
      },
      post: {
        summary: 'Create a new note',
        tags: ['Notes'],
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': { schema: { $ref: '#/components/schemas/NoteInput' } },
          },
        },
        responses: {
          201: {
            description: 'Note created',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/Note' } },
            },
          },
          400: { $ref: '#/components/responses/ValidationError' },
          401: { $ref: '#/components/responses/Unauthorized' },
        },
      },
    },
    '/notes/{id}': {
      parameters: [
        { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
      ],
      get: {
        summary: 'Get a specific note',
        tags: ['Notes'],
        security: [{ bearerAuth: [] }],
        responses: {
          200: {
            description: 'Note',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/Note' } },
            },
          },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
          404: { $ref: '#/components/responses/NotFound' },
        },
      },
      put: {
        summary: 'Update a note (owner only)',
        tags: ['Notes'],
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': { schema: { $ref: '#/components/schemas/NoteInput' } },
          },
        },
        responses: {
          200: {
            description: 'Updated note',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/Note' } },
            },
          },
          400: { $ref: '#/components/responses/ValidationError' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
          404: { $ref: '#/components/responses/NotFound' },
        },
      },
      delete: {
        summary: 'Delete a note (owner only)',
        tags: ['Notes'],
        security: [{ bearerAuth: [] }],
        responses: {
          204: { description: 'Deleted' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
          404: { $ref: '#/components/responses/NotFound' },
        },
      },
    },
    '/notes/trash': {
      get: {
        summary: 'List soft-deleted notes for the authenticated user (custom feature)',
        tags: ['Notes', 'Custom'],
        security: [{ bearerAuth: [] }],
        responses: {
          200: {
            description: 'List of trashed notes',
            content: {
              'application/json': {
                schema: {
                  type: 'array',
                  items: { $ref: '#/components/schemas/TrashedNote' },
                },
              },
            },
          },
          401: { $ref: '#/components/responses/Unauthorized' },
        },
      },
    },
    '/notes/{id}/history': {
      parameters: [
        { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
      ],
      get: {
        summary: 'Get version history for a note (owner only — custom feature)',
        tags: ['Notes', 'Custom'],
        security: [{ bearerAuth: [] }],
        responses: {
          200: {
            description: 'Version history (newest first)',
            content: {
              'application/json': {
                schema: {
                  type: 'array',
                  items: { $ref: '#/components/schemas/NoteVersion' },
                },
              },
            },
          },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
          404: { $ref: '#/components/responses/NotFound' },
        },
      },
    },
    '/notes/{id}/restore': {
      parameters: [
        { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
      ],
      post: {
        summary: 'Restore a note from trash (owner only — custom feature)',
        tags: ['Notes', 'Custom'],
        security: [{ bearerAuth: [] }],
        responses: {
          200: {
            description: 'Restored note',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/Note' } },
            },
          },
          400: { $ref: '#/components/responses/ValidationError' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
          404: { $ref: '#/components/responses/NotFound' },
        },
      },
    },
    '/notes/{id}/restore/{version}': {
      parameters: [
        { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
        { name: 'version', in: 'path', required: true, schema: { type: 'integer', minimum: 1 } },
      ],
      post: {
        summary: 'Revert a note to a prior version (owner only — custom feature)',
        tags: ['Notes', 'Custom'],
        security: [{ bearerAuth: [] }],
        responses: {
          200: {
            description: 'Reverted note (new version created from old content)',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/Note' } },
            },
          },
          400: { $ref: '#/components/responses/ValidationError' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
          404: { $ref: '#/components/responses/NotFound' },
        },
      },
    },
    '/notes/{id}/share': {
      parameters: [
        { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
      ],
      post: {
        summary: 'Share a note with another user (owner only)',
        tags: ['Notes'],
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': { schema: { $ref: '#/components/schemas/ShareInput' } },
          },
        },
        responses: {
          200: {
            description: 'Shared',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/Message' } },
            },
          },
          400: { $ref: '#/components/responses/ValidationError' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
          404: { $ref: '#/components/responses/NotFound' },
        },
      },
    },
    '/about': {
      get: {
        summary: 'About the author and custom features',
        tags: ['Meta'],
        responses: {
          200: {
            description: 'About info',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/AboutResponse' },
              },
            },
          },
        },
      },
    },
    '/openapi.json': {
      get: {
        summary: 'OpenAPI 3.0 specification for this API',
        tags: ['Meta'],
        responses: {
          200: {
            description: 'OpenAPI spec',
            content: { 'application/json': { schema: { type: 'object' } } },
          },
        },
      },
    },
  },
};

module.exports = openapiSpec;
