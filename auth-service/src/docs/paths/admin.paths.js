/**
 * @fileoverview OpenAPI 3.1 paths for Users, Roles, Company Info, Branches, Portals, and Departments.
 * @module docs/paths/admin.paths
 */

const authSecurity = [{ bearerAuth: [] }, { cookieAuth: [] }];

const idParam = {
  name: 'id',
  in: 'path',
  required: true,
  schema: { type: 'string' },
  description: 'MongoDB ObjectId',
};

function listResponse(key, schemaRef) {
  return {
    200: {
      description: 'List retrieved',
      content: {
        'application/json': {
          schema: {
            type: 'object',
            properties: {
              success: { type: 'boolean', example: true },
              data: { type: 'array', items: { $ref: schemaRef } },
              [key]: { type: 'array', items: { $ref: schemaRef } },
            },
          },
        },
      },
    },
  };
}

function itemResponse(key, schemaRef, status = 200) {
  return {
    [status]: {
      description: status === 201 ? 'Created' : 'Retrieved / updated',
      content: {
        'application/json': {
          schema: {
            type: 'object',
            properties: {
              success: { type: 'boolean', example: true },
              data: { $ref: schemaRef },
              [key]: { $ref: schemaRef },
            },
          },
        },
      },
    },
  };
}

const adminPaths = {
  // ── Users & Roles ───────────────────────────────────────────────────────────
  '/api/users': {
    get: {
      tags: ['Users'],
      summary: 'List users',
      security: authSecurity,
      responses: {
        ...listResponse('users', '#/components/schemas/User'),
        401: { $ref: '#/components/responses/Unauthorized' },
      },
    },
    post: {
      tags: ['Users'],
      summary: 'Create a user (User Manager admin only)',
      description: 'Requires `requireUserManagerAdmin` (`department`/`role` `admin` or `super_admin`, or `user_manager` portal admin). Enforces password policy.',
      security: authSecurity,
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['name', 'email', 'password', 'department'],
              properties: {
                name: { type: 'string' },
                email: { type: 'string', format: 'email' },
                phone: { type: 'string' },
                password: { type: 'string', format: 'password', minLength: 10 },
                department: { type: 'string', example: 'sales' },
                roles: { type: 'array', items: { type: 'string' } },
                portals: { type: 'array', items: { $ref: '#/components/schemas/PortalAccess' } },
                is_active: { type: 'boolean', default: true },
              },
            },
          },
        },
      },
      responses: {
        ...itemResponse('user', '#/components/schemas/User', 201),
        400: { $ref: '#/components/responses/BadRequest' },
        401: { $ref: '#/components/responses/Unauthorized' },
        403: { $ref: '#/components/responses/Forbidden' },
      },
    },
  },
  '/api/users/{id}': {
    parameters: [idParam],
    get: {
      tags: ['Users'],
      summary: 'Get user by ID',
      security: authSecurity,
      responses: {
        ...itemResponse('user', '#/components/schemas/User'),
        401: { $ref: '#/components/responses/Unauthorized' },
        404: { $ref: '#/components/responses/NotFound' },
      },
    },
    patch: {
      tags: ['Users'],
      summary: 'Update user fields',
      security: authSecurity,
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                name: { type: 'string' },
                email: { type: 'string', format: 'email' },
                phone: { type: 'string' },
                password: { type: 'string', format: 'password', minLength: 10 },
                department: { type: 'string' },
                roles: { type: 'array', items: { type: 'string' } },
                portals: { type: 'array', items: { $ref: '#/components/schemas/PortalAccess' } },
                is_active: { type: 'boolean' },
              },
            },
          },
        },
      },
      responses: {
        ...itemResponse('user', '#/components/schemas/User'),
        400: { $ref: '#/components/responses/BadRequest' },
        401: { $ref: '#/components/responses/Unauthorized' },
        404: { $ref: '#/components/responses/NotFound' },
      },
    },
    delete: {
      tags: ['Users'],
      summary: 'Delete user (User Manager admin only)',
      security: authSecurity,
      responses: {
        200: { description: 'User deleted' },
        401: { $ref: '#/components/responses/Unauthorized' },
        403: { $ref: '#/components/responses/Forbidden' },
        404: { $ref: '#/components/responses/NotFound' },
      },
    },
  },
  '/api/users/roles': {
    get: {
      tags: ['Roles'],
      summary: 'List roles',
      security: authSecurity,
      responses: {
        ...listResponse('roles', '#/components/schemas/Role'),
        401: { $ref: '#/components/responses/Unauthorized' },
      },
    },
    post: {
      tags: ['Roles'],
      summary: 'Create role (User Manager admin only)',
      security: authSecurity,
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: { $ref: '#/components/schemas/Role' },
          },
        },
      },
      responses: {
        ...itemResponse('role', '#/components/schemas/Role', 201),
        400: { $ref: '#/components/responses/BadRequest' },
        401: { $ref: '#/components/responses/Unauthorized' },
        403: { $ref: '#/components/responses/Forbidden' },
      },
    },
  },
  '/api/users/roles/seed': {
    post: {
      tags: ['Roles'],
      summary: 'Seed default roles (User Manager admin only)',
      security: authSecurity,
      responses: {
        200: { description: 'Default roles seeded' },
        401: { $ref: '#/components/responses/Unauthorized' },
        403: { $ref: '#/components/responses/Forbidden' },
      },
    },
  },
  '/api/users/roles/{id}': {
    parameters: [idParam],
    put: {
      tags: ['Roles'],
      summary: 'Update role (User Manager admin only)',
      security: authSecurity,
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: { $ref: '#/components/schemas/Role' },
          },
        },
      },
      responses: {
        ...itemResponse('role', '#/components/schemas/Role'),
        401: { $ref: '#/components/responses/Unauthorized' },
        403: { $ref: '#/components/responses/Forbidden' },
        404: { $ref: '#/components/responses/NotFound' },
      },
    },
    delete: {
      tags: ['Roles'],
      summary: 'Delete role (User Manager admin only)',
      security: authSecurity,
      responses: {
        200: { description: 'Role deleted' },
        401: { $ref: '#/components/responses/Unauthorized' },
        403: { $ref: '#/components/responses/Forbidden' },
        404: { $ref: '#/components/responses/NotFound' },
      },
    },
  },

  // ── Company Info ────────────────────────────────────────────────────────────
  '/api/company-info': {
    get: {
      tags: ['Company Info'],
      summary: 'Get company info (public branding, or full record when authenticated)',
      security: [],
      responses: {
        200: {
          description: 'Company info',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: true },
                  data: { $ref: '#/components/schemas/CompanyInfo' },
                },
              },
            },
          },
        },
      },
    },
    put: {
      tags: ['Company Info'],
      summary: 'Update company info',
      security: authSecurity,
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: { $ref: '#/components/schemas/CompanyInfo' },
          },
        },
      },
      responses: {
        200: { description: 'Updated company info' },
        400: { $ref: '#/components/responses/BadRequest' },
        401: { $ref: '#/components/responses/Unauthorized' },
      },
    },
    patch: {
      tags: ['Company Info'],
      summary: 'Partially update company info',
      security: authSecurity,
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: { $ref: '#/components/schemas/CompanyInfo' },
          },
        },
      },
      responses: {
        200: { description: 'Updated company info' },
        400: { $ref: '#/components/responses/BadRequest' },
        401: { $ref: '#/components/responses/Unauthorized' },
      },
    },
  },
  '/api/company-info/data': {
    get: {
      tags: ['Company Info'],
      summary: 'Get aggregated company info + branches data',
      security: authSecurity,
      responses: {
        200: { description: 'Aggregated company data' },
        401: { $ref: '#/components/responses/Unauthorized' },
      },
    },
  },

  // ── Branches ────────────────────────────────────────────────────────────────
  '/api/branches': {
    get: {
      tags: ['Branches'],
      summary: 'List branches (public)',
      security: [],
      responses: listResponse('branches', '#/components/schemas/Branch'),
    },
    post: {
      tags: ['Branches'],
      summary: 'Create branch',
      security: authSecurity,
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: { $ref: '#/components/schemas/Branch' },
          },
        },
      },
      responses: {
        ...itemResponse('branch', '#/components/schemas/Branch', 201),
        400: { $ref: '#/components/responses/BadRequest' },
        401: { $ref: '#/components/responses/Unauthorized' },
      },
    },
  },
  '/api/branches/head-office': {
    get: {
      tags: ['Branches'],
      summary: 'Get head office branch (public)',
      security: [],
      responses: {
        ...itemResponse('branch', '#/components/schemas/Branch'),
        404: { $ref: '#/components/responses/NotFound' },
      },
    },
  },
  '/api/branches/{id}': {
    parameters: [idParam],
    get: {
      tags: ['Branches'],
      summary: 'Get branch by ID (public)',
      security: [],
      responses: {
        ...itemResponse('branch', '#/components/schemas/Branch'),
        404: { $ref: '#/components/responses/NotFound' },
      },
    },
    put: {
      tags: ['Branches'],
      summary: 'Replace/update branch',
      security: authSecurity,
      requestBody: {
        required: true,
        content: { 'application/json': { schema: { $ref: '#/components/schemas/Branch' } } },
      },
      responses: {
        ...itemResponse('branch', '#/components/schemas/Branch'),
        401: { $ref: '#/components/responses/Unauthorized' },
        404: { $ref: '#/components/responses/NotFound' },
      },
    },
    patch: {
      tags: ['Branches'],
      summary: 'Partially update branch',
      security: authSecurity,
      requestBody: {
        required: true,
        content: { 'application/json': { schema: { $ref: '#/components/schemas/Branch' } } },
      },
      responses: {
        ...itemResponse('branch', '#/components/schemas/Branch'),
        401: { $ref: '#/components/responses/Unauthorized' },
        404: { $ref: '#/components/responses/NotFound' },
      },
    },
    delete: {
      tags: ['Branches'],
      summary: 'Delete branch',
      security: authSecurity,
      responses: {
        200: { description: 'Branch deleted' },
        401: { $ref: '#/components/responses/Unauthorized' },
        404: { $ref: '#/components/responses/NotFound' },
      },
    },
  },
  '/api/branches/{id}/set-head-office': {
    parameters: [idParam],
    post: {
      tags: ['Branches'],
      summary: 'Set branch as head office',
      security: authSecurity,
      responses: {
        ...itemResponse('branch', '#/components/schemas/Branch'),
        401: { $ref: '#/components/responses/Unauthorized' },
        404: { $ref: '#/components/responses/NotFound' },
      },
    },
  },

  // ── Portals ─────────────────────────────────────────────────────────────────
  '/api/portals': {
    get: {
      tags: ['Portals'],
      summary: 'List portals',
      security: authSecurity,
      responses: {
        ...listResponse('portals', '#/components/schemas/Portal'),
        401: { $ref: '#/components/responses/Unauthorized' },
      },
    },
    post: {
      tags: ['Portals'],
      summary: 'Create portal',
      security: authSecurity,
      requestBody: {
        required: true,
        content: { 'application/json': { schema: { $ref: '#/components/schemas/Portal' } } },
      },
      responses: {
        ...itemResponse('portal', '#/components/schemas/Portal', 201),
        400: { $ref: '#/components/responses/BadRequest' },
        401: { $ref: '#/components/responses/Unauthorized' },
      },
    },
  },
  '/api/portals/seed': {
    post: {
      tags: ['Portals'],
      summary: 'Seed default portals',
      security: authSecurity,
      responses: {
        200: { description: 'Default portals seeded' },
        401: { $ref: '#/components/responses/Unauthorized' },
      },
    },
  },
  '/api/portals/{id}': {
    parameters: [idParam],
    get: {
      tags: ['Portals'],
      summary: 'Get portal by ID',
      security: authSecurity,
      responses: {
        ...itemResponse('portal', '#/components/schemas/Portal'),
        401: { $ref: '#/components/responses/Unauthorized' },
        404: { $ref: '#/components/responses/NotFound' },
      },
    },
    put: {
      tags: ['Portals'],
      summary: 'Update portal',
      security: authSecurity,
      requestBody: {
        required: true,
        content: { 'application/json': { schema: { $ref: '#/components/schemas/Portal' } } },
      },
      responses: {
        ...itemResponse('portal', '#/components/schemas/Portal'),
        401: { $ref: '#/components/responses/Unauthorized' },
        404: { $ref: '#/components/responses/NotFound' },
      },
    },
    delete: {
      tags: ['Portals'],
      summary: 'Delete portal',
      security: authSecurity,
      responses: {
        200: { description: 'Portal deleted' },
        401: { $ref: '#/components/responses/Unauthorized' },
        404: { $ref: '#/components/responses/NotFound' },
      },
    },
  },

  // ── Departments ─────────────────────────────────────────────────────────────
  '/api/departments': {
    get: {
      tags: ['Departments'],
      summary: 'List departments',
      security: authSecurity,
      responses: {
        ...listResponse('departments', '#/components/schemas/Department'),
        401: { $ref: '#/components/responses/Unauthorized' },
      },
    },
    post: {
      tags: ['Departments'],
      summary: 'Create department',
      security: authSecurity,
      requestBody: {
        required: true,
        content: { 'application/json': { schema: { $ref: '#/components/schemas/Department' } } },
      },
      responses: {
        ...itemResponse('department', '#/components/schemas/Department', 201),
        400: { $ref: '#/components/responses/BadRequest' },
        401: { $ref: '#/components/responses/Unauthorized' },
      },
    },
  },
  '/api/departments/seed': {
    post: {
      tags: ['Departments'],
      summary: 'Seed default departments',
      security: authSecurity,
      responses: {
        200: { description: 'Default departments seeded' },
        401: { $ref: '#/components/responses/Unauthorized' },
      },
    },
  },
  '/api/departments/{id}': {
    parameters: [idParam],
    get: {
      tags: ['Departments'],
      summary: 'Get department by ID',
      security: authSecurity,
      responses: {
        ...itemResponse('department', '#/components/schemas/Department'),
        401: { $ref: '#/components/responses/Unauthorized' },
        404: { $ref: '#/components/responses/NotFound' },
      },
    },
    put: {
      tags: ['Departments'],
      summary: 'Update department',
      security: authSecurity,
      requestBody: {
        required: true,
        content: { 'application/json': { schema: { $ref: '#/components/schemas/Department' } } },
      },
      responses: {
        ...itemResponse('department', '#/components/schemas/Department'),
        401: { $ref: '#/components/responses/Unauthorized' },
        404: { $ref: '#/components/responses/NotFound' },
      },
    },
    delete: {
      tags: ['Departments'],
      summary: 'Delete department',
      security: authSecurity,
      responses: {
        200: { description: 'Department deleted' },
        401: { $ref: '#/components/responses/Unauthorized' },
        404: { $ref: '#/components/responses/NotFound' },
      },
    },
  },

  // ── Audit Logs ──────────────────────────────────────────────────────────────
  '/api/audit-logs': {
    get: {
      tags: ['Audit Logs'],
      summary: 'Query security & admin audit logs (User Manager admin only)',
      security: authSecurity,
      parameters: [
        { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
        { name: 'limit', in: 'query', schema: { type: 'integer', default: 50, maximum: 200 } },
        { name: 'event', in: 'query', schema: { type: 'string' }, description: 'Exact event name (e.g. auth.login.failure)' },
        { name: 'outcome', in: 'query', schema: { type: 'string', enum: ['success', 'failure', 'blocked'] } },
        { name: 'actor_id', in: 'query', schema: { type: 'string' } },
        { name: 'target_id', in: 'query', schema: { type: 'string' } },
        { name: 'request_id', in: 'query', schema: { type: 'string' } },
        { name: 'from', in: 'query', schema: { type: 'string', format: 'date-time' } },
        { name: 'to', in: 'query', schema: { type: 'string', format: 'date-time' } },
      ],
      responses: {
        200: {
          description: 'Paginated audit log entries',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: true },
                  data: { type: 'array', items: { $ref: '#/components/schemas/AuditLog' } },
                  logs: { type: 'array', items: { $ref: '#/components/schemas/AuditLog' } },
                  pagination: {
                    type: 'object',
                    properties: {
                      page: { type: 'integer' },
                      limit: { type: 'integer' },
                      total: { type: 'integer' },
                      pages: { type: 'integer' },
                    },
                  },
                },
              },
            },
          },
        },
        401: { $ref: '#/components/responses/Unauthorized' },
        403: { $ref: '#/components/responses/Forbidden' },
      },
    },
  },
};

module.exports = { adminPaths };
