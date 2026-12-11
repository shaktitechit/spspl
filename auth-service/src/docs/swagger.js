/**
 * @fileoverview OpenAPI 3.1 specification for Medica Auth Service.
 * Mirrors routes mounted in src/app.js and handlers under src/modules/*.
 * @module docs/swagger
 */
const { PORT } = require('../config/env');
const { schemas, responses } = require('./schemas');
const { authPaths } = require('./paths/auth.paths');
const { adminPaths } = require('./paths/admin.paths');

const spec = {
  openapi: '3.1.0',
  info: {
    title: 'Medica Auth Service API',
    version: '0.1.0',
    description: [
      'Centralized authentication, session management, SSO handoff, and user/role/portal/branch/company administration service.',
      '',
      '### Authentication',
      '- **Bearer JWT**: `Authorization: Bearer <token>`',
      '- **Cookies**: `access_token` (or legacy `shakti_session` / `medica_session`), plus HttpOnly `refresh_token` for rotation.',
      '- **Query token**: `?token=<jwt>` (for SSE/download/legacy callers).',
      '- On every request, `authMiddleware` verifies the JWT and loads the live user record from MongoDB.',
      '',
      '### Tracing Headers (Recommended for External Apps)',
      '- `X-Request-Id`: Correlation ID (generated if omitted, echoed on every response and in error payloads).',
      '- `X-Client-App`: Optional caller identifier (e.g. `sales-portal`) included in structured logs and audit records.',
      '',
      '### Documentation',
      '- `auth-service/docs/INTEGRATION_GUIDE.md` — External app integration playbook, token verification, CORS/cookie rules, and SSO handoff.',
      '- `auth-service/docs/EXAMPLES.md` — Copy-paste curl, Express middleware, and browser fetch examples.',
      '- `auth-service/docs/ONBOARDING_CHECKLIST.md` — Pre-flight checklist for onboarding a new external app.',
      '- `auth-service/docs/AUTH.md` — Internal token lifecycle, cookie attributes, and rate-limit reference.',
    ].join('\n'),
  },
  servers: [
    {
      url: `http://localhost:${PORT}`,
      description: 'Local auth-service',
    },
  ],
  tags: [
    { name: 'Health', description: 'Service liveness checks' },
    { name: 'Auth', description: 'Login, refresh rotation, logout, profile, password, and SSO handoff' },
    { name: 'Users', description: 'User directory and User Manager admin CRUD' },
    { name: 'Roles', description: 'Role definitions and default role seeding' },
    { name: 'Company Info', description: 'Company branding, taxation, and banking metadata' },
    { name: 'Branches', description: 'Company branches and head-office designation' },
    { name: 'Portals', description: 'Portal registry and access-role definitions' },
    { name: 'Departments', description: 'Department directory and seeding' },
    { name: 'Audit Logs', description: 'Security & admin audit trail (User Manager admin only)' },
    { name: 'Notifications Proxy', description: 'Pass-through proxy to notification-service' },
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
      cookieAuth: {
        type: 'apiKey',
        in: 'cookie',
        name: 'access_token',
      },
    },
    schemas,
    responses,
  },
  paths: {
    ...authPaths,
    ...adminPaths,
  },
};

module.exports = { spec };
