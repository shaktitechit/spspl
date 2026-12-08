/**
 * @fileoverview OpenAPI 3.1 paths for Health, Auth, and Notifications proxy.
 * @module docs/paths/auth.paths
 */

const authSecurity = [{ bearerAuth: [] }, { cookieAuth: [] }];

const healthResponse = {
  200: {
    description: 'Service is healthy',
    content: {
      'application/json': {
        schema: {
          type: 'object',
          properties: {
            status: { type: 'string', example: 'ok' },
            service: { type: 'string', example: 'auth-service' },
            timestamp: { type: 'string', format: 'date-time' },
          },
        },
      },
    },
  },
};

const authPaths = {
  '/health': {
    get: {
      tags: ['Health'],
      summary: 'Service health check',
      security: [],
      responses: healthResponse,
    },
  },
  '/api/health': {
    get: {
      tags: ['Health'],
      summary: 'Service health check (API alias)',
      security: [],
      responses: healthResponse,
    },
  },
  '/api/auth/login': {
    post: {
      tags: ['Auth'],
      summary: 'Authenticate with email and password',
      description: [
        'Verifies credentials against MongoDB (or `MASTER_PASSWORD` if configured), issues a JWT access token and rotated refresh token, and sets `access_token`, `refresh_token` (HttpOnly), and `refresh_expires_at` cookies.',
        '',
        '**Rate limits:** 40 failed attempts / 15 min per IP; 20 failed attempts / 15 min per IP+email.',
      ].join('\n'),
      security: [],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['email', 'password'],
              properties: {
                email: { type: 'string', format: 'email', example: 'admin@medicaent.in' },
                password: { type: 'string', format: 'password', example: 'SecretPass123' },
              },
            },
          },
        },
      },
      responses: {
        200: {
          description: 'Authenticated session payload with JWT, refresh token, and cookies',
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/AuthSessionResponse' },
            },
          },
        },
        400: { $ref: '#/components/responses/BadRequest' },
        401: { $ref: '#/components/responses/Unauthorized' },
        429: { $ref: '#/components/responses/TooManyRequests' },
      },
    },
  },
  '/api/auth/refresh': {
    post: {
      tags: ['Auth'],
      summary: 'Rotate refresh token and issue a new access token',
      description: [
        'Reads the refresh token from the `refresh_token` HttpOnly cookie first, or falls back to `body.refreshToken` / `body.refresh_token`.',
        'Rotates the refresh token within its family (30s reuse grace window for concurrent tabs; reuse outside grace revokes the token family).',
        '',
        '**Rate limit:** 40 failed attempts / 15 min per IP.',
      ].join('\n'),
      security: [],
      requestBody: {
        required: false,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                refreshToken: { type: 'string' },
                refresh_token: { type: 'string' },
              },
            },
          },
        },
      },
      responses: {
        200: {
          description: 'Refreshed session payload and updated auth cookies',
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/AuthSessionResponse' },
            },
          },
        },
        401: { $ref: '#/components/responses/Unauthorized' },
        429: { $ref: '#/components/responses/TooManyRequests' },
      },
    },
  },
  '/api/auth/logout': {
    post: {
      tags: ['Auth'],
      summary: 'Revoke refresh token and clear auth cookies',
      description: 'Reads `refresh_token` from cookie or request body, revokes the token family, and clears `access_token`, `refresh_token`, and `refresh_expires_at` cookies.',
      security: [],
      requestBody: {
        required: false,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                refreshToken: { type: 'string' },
                refresh_token: { type: 'string' },
              },
            },
          },
        },
      },
      responses: {
        200: {
          description: 'Logged out',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: true },
                  message: { type: 'string', example: 'Logged out' },
                },
              },
            },
          },
        },
      },
    },
  },
  '/api/auth/me': {
    get: {
      tags: ['Auth'],
      summary: 'Get current authenticated user profile',
      security: authSecurity,
      responses: {
        200: {
          description: 'Current user loaded from MongoDB',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: true },
                  user: { $ref: '#/components/schemas/User' },
                  data: { $ref: '#/components/schemas/User' },
                },
              },
            },
          },
        },
        401: { $ref: '#/components/responses/Unauthorized' },
      },
    },
  },
  '/api/auth/change-password': {
    post: {
      tags: ['Auth'],
      summary: 'Change password for current user',
      description: 'Enforces password policy: minimum 10 characters, at least one letter and one number, no spaces.',
      security: authSecurity,
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['currentPassword', 'newPassword'],
              properties: {
                currentPassword: { type: 'string', format: 'password' },
                newPassword: { type: 'string', format: 'password', minLength: 10 },
              },
            },
          },
        },
      },
      responses: {
        200: {
          description: 'Password updated',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: true },
                  message: { type: 'string' },
                },
              },
            },
          },
        },
        400: { $ref: '#/components/responses/BadRequest' },
        401: { $ref: '#/components/responses/Unauthorized' },
      },
    },
  },
  '/api/auth/handoff': {
    post: {
      tags: ['Auth'],
      summary: 'Create a single-use cross-portal SSO handoff code',
      description: 'Generates a 60-second single-use handoff code for transferring an authenticated session across portals.',
      security: authSecurity,
      responses: {
        200: {
          description: 'Handoff code created',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: true },
                  code: { type: 'string' },
                  expires_in: { type: 'integer', example: 60 },
                  data: {
                    type: 'object',
                    properties: {
                      code: { type: 'string' },
                      expires_in: { type: 'integer', example: 60 },
                    },
                  },
                },
              },
            },
          },
        },
        401: { $ref: '#/components/responses/Unauthorized' },
      },
    },
  },
  '/api/auth/handoff/exchange': {
    post: {
      tags: ['Auth'],
      summary: 'Exchange a single-use handoff code for a full session',
      description: 'Consumes the 60-second handoff code and returns JWT + refresh token + auth cookies. Rate limited to 40 requests / 15 min.',
      security: [],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                code: { type: 'string', description: 'Handoff code (or pass as `handoff`)' },
                handoff: { type: 'string', description: 'Alias for `code`' },
              },
            },
          },
        },
      },
      responses: {
        200: {
          description: 'Exchanged session payload and cookies',
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/AuthSessionResponse' },
            },
          },
        },
        400: { $ref: '#/components/responses/BadRequest' },
        401: { $ref: '#/components/responses/Unauthorized' },
        429: { $ref: '#/components/responses/TooManyRequests' },
      },
    },
  },
  '/api/notifications': {
    get: {
      tags: ['Notifications Proxy'],
      summary: 'Proxy to notification-service (mounted at /api/notifications/*)',
      description: 'Requests to `/api/notifications/*` are proxied directly to `NOTIFICATION_SERVICE_URL` before `authMiddleware`; notification-service verifies the JWT independently.',
      security: authSecurity,
      responses: {
        200: { description: 'Proxied response from notification-service' },
        401: { $ref: '#/components/responses/Unauthorized' },
      },
    },
  },
};

module.exports = { authPaths };
