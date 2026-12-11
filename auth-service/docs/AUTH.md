# Auth Service Authentication & Authorization Guide

`auth-service` (default port `7003`) is the centralized identity, session, SSO handoff, and directory service for the OPMS platform.

Interactive API documentation is available when the service is running:
- **Swagger UI**: `GET /api-docs`
- **OpenAPI 3.1 JSON**: `GET /api-docs.json`

---

## 1. Token Extraction & Request Verification

On every request (except `/health`, `/api/health`, `/api-docs`, and `/api/notifications/*`), `authMiddleware` (`src/middlewares/auth.middleware.js`) extracts a JWT in the following priority order:

1. `Authorization: Bearer <token>` header
2. `?token=<token>` query parameter
3. `access_token` cookie
4. `shakti_session` cookie (legacy fallback)
5. `medica_session` cookie (legacy fallback)

### Live User Resolution
JWT claims (`sub`, `name`, `email`, `department`, `roles`, `role_codes`, `role_names`, `portals`) are treated as a **client snapshot**. `authMiddleware` verifies the JWT signature against `JWT_SECRET` and then loads the live user record from MongoDB (`loadUserForJwtSub`, falling back to active email lookup or `super_admin`/`admin` payload fallback).

If the token is missing, invalid, or expired, `req.user` remains `null`. Public routes proceed; protected routes guarded by `requireAuth` return `401`.

---

## 2. Session Lifecycle & Cookies

`POST /api/auth/login`, `POST /api/auth/refresh`, and `POST /api/auth/handoff/exchange` all return the same session envelope and set browser cookies (`src/utils/authCookies.js`):

```json
{
  "success": true,
  "token": "<jwt>",
  "refreshToken": "<opaque-hex>",
  "expiresIn": 900,
  "refreshExpiresIn": 28800,
  "user": { "...": "..." },
  "data": { "token": "...", "refreshToken": "...", "expiresIn": 900, "refreshExpiresIn": 28800, "user": {} }
}
```

### Cookies Set
| Cookie | `httpOnly` | `sameSite` | `secure` | Purpose |
|--------|------------|------------|----------|---------|
| `access_token` | `false` | `lax` | `true` in `production` | Short-lived JWT (default `15m` via `JWT_EXPIRES_IN`) |
| `refresh_token` | `true` | `lax` | `true` in `production` | Opaque refresh token (default `8h` via `JWT_REFRESH_EXPIRES_IN`) |
| `refresh_expires_at` | `false` | `lax` | `true` in `production` | Epoch ms timestamp for client refresh scheduling |

### Refresh Token Rotation & Reuse Detection
- `POST /api/auth/refresh` reads the refresh token from `req.cookies.refresh_token` first, then `req.body.refreshToken` or `req.body.refresh_token`.
- Each refresh issues a new refresh token in the same `family_id`.
- **Concurrent tab grace (`REUSE_GRACE_MS = 30s`)**: Near-simultaneous refreshes of the same token within 30 seconds do not revoke the family.
- **Reuse outside grace**: Revokes the entire `family_id` and clears auth cookies.
- `POST /api/auth/logout` revokes the token family and clears all three auth cookies.

---

## 3. Cross-Portal SSO Handoff

Portals on separate origins/subdomains exchange sessions without re-entering credentials:

```
Source Portal                         auth-service                        Target Portal
     │                                     │                                    │
     ├─ POST /api/auth/handoff ───────────►│ (requires requireAuth)             │
     │◄─ { code, expires_in: 60 } ─────────┤                                    │
     │                                     │                                    │
     ├─ redirect with ?code=... ───────────┼───────────────────────────────────►│
     │                                     │◄─ POST /api/auth/handoff/exchange ─┤
     │                                     ├─► { token, refreshToken, cookies }─►│
```

- Handoff codes are SHA-256 hashed in MongoDB (`AuthHandoff`), expire after **60 seconds**, and are **single-use**.

---

## 4. Authorization Gates

| Middleware | Status on Failure | Rule |
|------------|-------------------|------|
| `requireAuth` | `401 Authentication required` | Requires a valid resolved `req.user`. |
| `requireUserManagerAdmin` | `403 User Manager admin access required` | Requires `department` or `role_codes`/`roles` to include `admin` or `super_admin`, OR a `portals[]` entry with `portal_code: "user_manager"` and `access_roles` containing `admin` or `super_admin`. |

---

## 5. Rate Limits & Password Policy

### Rate Limits (`src/middlewares/loginRateLimit.middleware.js`)
All windows are **15 minutes** and return `429`:
- `POST /api/auth/login` (IP blocker): **40** failed attempts / 15 min per IP (`skipSuccessfulRequests: true`).
- `POST /api/auth/login` (IP + email): **20** failed attempts / 15 min per `ip:email` (`skipSuccessfulRequests: true`).
- `POST /api/auth/refresh`: **40** failed attempts / 15 min per IP (`skipSuccessfulRequests: true`).
- `POST /api/auth/handoff/exchange`: **40** requests / 15 min.

### Password Policy (`src/utils/passwordPolicy.js`)
Enforced on user creation (`POST /api/users`), user password updates (`PATCH /api/users/:id`), and `POST /api/auth/change-password`:
- Minimum **10 characters**
- At least **one letter** (`a-zA-Z`) and **one number** (`0-9`)
- **No spaces**

---

## 6. Error Envelope

All errors are returned by the global error handler in `src/app.js`:

```json
{
  "success": false,
  "message": "Error description",
  "details": null,
  "requestId": "a8b1c2d3-4e5f-6789-abcd-ef0123456789"
}
```

---

## 7. Logging, Correlation & Security Audit Trail

- **Request Correlation**: `auditContextMiddleware` (`src/middlewares/auditContext.middleware.js`) reads `X-Request-Id` (or `X-Correlation-Id`) or generates a UUID, echoes `X-Request-Id` on every response, and captures `X-Client-App`, `Origin`, IP, and User-Agent.
- **Structured JSON Logs**: `src/utils/logger.js` emits single-line JSON logs to `stdout`/`stderr` with automatic redaction of passwords, secrets, JWTs, refresh tokens, handoff codes, cookies, and `Authorization` headers.
- **Persistent Audit Log (`AuthAuditLog`)**: Security and admin events (`auth.login.*`, `auth.refresh.*`, `auth.logout`, `auth.password.changed`, `auth.handoff.*`, `auth.rate_limited`, `authz.denied`, `admin.*`) are stored in MongoDB with a TTL index (`AUDIT_LOG_RETENTION_DAYS`, default `90`).
- **Admin Query API**: `GET /api/audit-logs` (requires `requireAuth` + `requireUserManagerAdmin`) supports filtering by `event`, `outcome`, `actor_id`, `target_id`, `request_id`, `from`, and `to`.

For integrating external applications, see [README.md](./README.md), [INTEGRATION_GUIDE.md](./INTEGRATION_GUIDE.md), [EXAMPLES.md](./EXAMPLES.md), and [ONBOARDING_CHECKLIST.md](./ONBOARDING_CHECKLIST.md).
