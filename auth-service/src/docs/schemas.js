/**
 * @fileoverview Reusable OpenAPI 3.1 schemas and error responses for auth-service.
 * @module docs/schemas
 */

const errorResponse = {
  type: 'object',
  required: ['success', 'message'],
  properties: {
    success: { type: 'boolean', example: false },
    message: { type: 'string', example: 'Authentication required' },
    details: {
      nullable: true,
      oneOf: [{ type: 'object', additionalProperties: true }, { type: 'array', items: {} }],
      example: null,
    },
    requestId: {
      type: 'string',
      nullable: true,
      description: 'Correlation ID echoed in X-Request-Id response header',
      example: 'a8b1c2d3-4e5f-6789-abcd-ef0123456789',
    },
  },
};

const portalAccessSchema = {
  type: 'object',
  properties: {
    portal: { type: 'string', description: 'Portal ObjectId' },
    portal_code: { type: 'string', example: 'opms' },
    access_roles: {
      type: 'array',
      items: { type: 'string' },
      example: ['super_admin'],
    },
    allowed_devices: {
      type: 'array',
      items: { type: 'string', enum: ['web', 'mobile_app'] },
      example: ['web', 'mobile_app'],
    },
  },
};

const userSchema = {
  type: 'object',
  properties: {
    _id: { type: 'string', example: '6650f1a2b3c4d5e6f7a8b9c0' },
    company_id: { type: 'string', nullable: true },
    name: { type: 'string', example: 'Aarav Sharma' },
    email: { type: 'string', format: 'email', example: 'aarav@medicaent.in' },
    phone: { type: 'string', example: '+91-9876543210' },
    department: { type: 'string', example: 'super_admin' },
    roles: { type: 'array', items: { type: 'string' } },
    role_codes: { type: 'array', items: { type: 'string' }, example: ['super_admin'] },
    role_names: { type: 'array', items: { type: 'string' }, example: ['Super Admin'] },
    portals: { type: 'array', items: portalAccessSchema },
    is_active: { type: 'boolean', example: true },
    last_login_at: { type: 'string', format: 'date-time', nullable: true },
    createdAt: { type: 'string', format: 'date-time' },
    updatedAt: { type: 'string', format: 'date-time' },
  },
};

const authSessionSchema = {
  type: 'object',
  properties: {
    success: { type: 'boolean', example: true },
    token: { type: 'string', description: 'Short-lived JWT access token (default 15m)' },
    refreshToken: { type: 'string', description: 'Opaque refresh token (rotated on use)' },
    expiresIn: { type: 'integer', example: 900, description: 'Access token TTL in seconds' },
    refreshExpiresIn: { type: 'integer', example: 28800, description: 'Refresh token TTL in seconds' },
    user: userSchema,
    data: {
      type: 'object',
      properties: {
        token: { type: 'string' },
        refreshToken: { type: 'string' },
        expiresIn: { type: 'integer' },
        refreshExpiresIn: { type: 'integer' },
        user: userSchema,
      },
    },
  },
};

const roleSchema = {
  type: 'object',
  properties: {
    _id: { type: 'string' },
    name: { type: 'string', example: 'Sales Executive' },
    code: { type: 'string', example: 'sales_exec' },
    department: { type: 'string', example: 'sales' },
    is_system_role: { type: 'boolean', example: false },
    is_default_role: { type: 'boolean', example: false },
    is_active: { type: 'boolean', example: true },
    createdAt: { type: 'string', format: 'date-time' },
    updatedAt: { type: 'string', format: 'date-time' },
  },
};

const portalSchema = {
  type: 'object',
  properties: {
    _id: { type: 'string' },
    name: { type: 'string', example: 'OPMS' },
    code: { type: 'string', example: 'opms' },
    description: { type: 'string' },
    access_roles: { type: 'array', items: { type: 'string' }, example: ['super_admin', 'sales'] },
    is_active: { type: 'boolean', example: true },
    createdAt: { type: 'string', format: 'date-time' },
    updatedAt: { type: 'string', format: 'date-time' },
  },
};

const departmentSchema = {
  type: 'object',
  properties: {
    _id: { type: 'string' },
    name: { type: 'string', example: 'Sales' },
    code: { type: 'string', example: 'sales' },
    description: { type: 'string' },
    is_active: { type: 'boolean', example: true },
    createdAt: { type: 'string', format: 'date-time' },
    updatedAt: { type: 'string', format: 'date-time' },
  },
};

const branchSchema = {
  type: 'object',
  properties: {
    _id: { type: 'string' },
    company_id: { type: 'string' },
    branch_code: { type: 'string', example: 'HO-MUM' },
    branch_name: { type: 'string', example: 'Mumbai Head Office' },
    branch_type: {
      type: 'string',
      enum: ['head_office', 'regional_office', 'warehouse', 'retail_depot', 'manufacturing_unit'],
      example: 'head_office',
    },
    is_head_office: { type: 'boolean', example: true },
    is_active: { type: 'boolean', example: true },
    address: {
      type: 'object',
      properties: {
        street: { type: 'string' },
        landmark: { type: 'string' },
        city: { type: 'string' },
        state: { type: 'string' },
        state_code: { type: 'string' },
        pincode: { type: 'string' },
        country: { type: 'string', example: 'India' },
        currency: { type: 'string', example: 'INR' },
        timezone: { type: 'string', example: 'Asia/Kolkata' },
        financial_year: { type: 'string' },
      },
    },
    taxation: {
      type: 'object',
      properties: {
        gstin: { type: 'string' },
        pan: { type: 'string' },
        cin: { type: 'string' },
        drug_license: { type: 'string' },
        fssai_license: { type: 'string' },
        invoice_footer_note: { type: 'string' },
      },
    },
    contact: {
      type: 'object',
      properties: {
        manager_name: { type: 'string' },
        email: { type: 'string', format: 'email' },
        billing_email: { type: 'string', format: 'email' },
        phone: { type: 'string' },
        alternate_phone: { type: 'string' },
        website: { type: 'string' },
      },
    },
    banking: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          _id: { type: 'string' },
          bank_name: { type: 'string' },
          account_name: { type: 'string' },
          account_number: { type: 'string' },
          ifsc_code: { type: 'string' },
          branch_name: { type: 'string' },
          account_type: { type: 'string' },
          upi_id: { type: 'string' },
          swift_code: { type: 'string' },
          is_primary: { type: 'boolean' },
        },
      },
    },
    invoicing: {
      type: 'object',
      properties: {
        invoice_prefix: { type: 'string' },
        challan_prefix: { type: 'string' },
        quotation_prefix: { type: 'string' },
      },
    },
    createdAt: { type: 'string', format: 'date-time' },
    updatedAt: { type: 'string', format: 'date-time' },
  },
};

const companyInfoSchema = {
  type: 'object',
  properties: {
    _id: { type: 'string' },
    legal_name: { type: 'string' },
    trade_name: { type: 'string' },
    gstin: { type: 'string', maxLength: 20 },
    cin: { type: 'string' },
    pan: { type: 'string' },
    drug_license: { type: 'string' },
    fssai_license: { type: 'string' },
    email: { type: 'string', format: 'email' },
    billing_email: { type: 'string', format: 'email' },
    phone: { type: 'string' },
    website: { type: 'string' },
    logo_url: { type: 'string' },
    favicon_url: { type: 'string' },
    primary_color: { type: 'string', example: '#636ccb' },
    secondary_color: { type: 'string', example: '#6e8cfb' },
    theme_palette: { type: 'string', example: 'default' },
    address: { type: 'string' },
    city: { type: 'string' },
    state: { type: 'string' },
    pincode: { type: 'string' },
    country: { type: 'string' },
    currency: { type: 'string' },
    timezone: { type: 'string' },
    financial_year: { type: 'string' },
    invoice_footer_note: { type: 'string' },
    bank_name: { type: 'string' },
    account_name: { type: 'string' },
    account_number: { type: 'string' },
    ifsc_code: { type: 'string' },
    branch_name: { type: 'string' },
    account_type: { type: 'string' },
    upi_id: { type: 'string' },
    swift_code: { type: 'string' },
    quotation_terms: { type: 'array', items: { type: 'string' } },
    is_default: { type: 'boolean' },
    createdAt: { type: 'string', format: 'date-time' },
    updatedAt: { type: 'string', format: 'date-time' },
  },
};

const auditLogSchema = {
  type: 'object',
  properties: {
    _id: { type: 'string' },
    event: { type: 'string', example: 'auth.login.success' },
    outcome: { type: 'string', enum: ['success', 'failure', 'blocked'], example: 'success' },
    actor_id: { type: 'string', nullable: true },
    actor_email: { type: 'string', nullable: true },
    target_id: { type: 'string', nullable: true },
    target_type: { type: 'string', nullable: true },
    ip_address: { type: 'string', nullable: true },
    user_agent: { type: 'string', nullable: true },
    origin: { type: 'string', nullable: true },
    client_app: { type: 'string', nullable: true },
    request_id: { type: 'string', nullable: true },
    reason: { type: 'string', nullable: true },
    metadata: { type: 'object', nullable: true, additionalProperties: true },
    createdAt: { type: 'string', format: 'date-time' },
  },
};

const schemas = {
  ErrorResponse: errorResponse,
  PortalAccess: portalAccessSchema,
  User: userSchema,
  AuthSessionResponse: authSessionSchema,
  Role: roleSchema,
  Portal: portalSchema,
  Department: departmentSchema,
  Branch: branchSchema,
  CompanyInfo: companyInfoSchema,
  AuditLog: auditLogSchema,
};

function errRef(description) {
  return {
    description,
    content: {
      'application/json': {
        schema: { $ref: '#/components/schemas/ErrorResponse' },
      },
    },
  };
}

const responses = {
  BadRequest: errRef('Validation or bad request error'),
  Unauthorized: errRef('Authentication required or invalid/expired token'),
  Forbidden: errRef('User Manager admin access required'),
  NotFound: errRef('Resource not found'),
  TooManyRequests: errRef('Rate limit exceeded (15-minute window)'),
};

module.exports = { schemas, responses };
