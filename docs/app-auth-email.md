# App email auth

Base URL: `https://kalkisenadriveapi.webstudiomatrix.com`

Local: `http://localhost:3011`

All of these are **public** (no Bearer token). JSON body, `Content-Type: application/json`.

Live Swagger: [app-auth](https://kalkisenadriveapi.webstudiomatrix.com/docs#/app-auth)

Password rules (register + reset): 8–128 characters, at least one uppercase, one lowercase, one number, one special character. Example: `SecurePass123!`

OTP: 6 digits, expires in **600 seconds** (10 minutes), max **5** attempts.

When SMTP is off in development, responses include `"devCode": "123456"` and that code is accepted. In production the code is emailed and `devCode` is omitted.

---

## Flows

### Sign up

1. `POST /register` → tokens + `verificationRequired: true`, OTP emailed
2. `POST /verify-otp` with `purpose: "EMAIL_VERIFY"` → `emailVerified: true`

Resend signup OTP: `POST /resend-otp` with `purpose: "EMAIL_VERIFY"`.

### Login

`POST /login` with email + password. Unverified email can still log in; check `user.emailVerified`.

Google: see [app-auth-google.md](./app-auth-google.md) (`POST /google` with a Firebase ID token).

### Reset password

1. `POST /forgot-password`
2. `POST /verify-otp` with `purpose: "PASSWORD_RESET"` → `{ "resetToken": "rst_..." }`
3. `POST /reset-password` with that token + new password  
   Existing refresh tokens for that user are revoked.

---

## Shared user object

Returned by register, login, and email-verify:

```json
{
  "id": "cmt9x6b5p0000ijh2xq38b0b1",
  "publicId": "10022",
  "memberCode": "K1021",
  "name": "Ram Bahadur",
  "email": "ram@example.com",
  "phone": null,
  "city": null,
  "countryCode": "NP",
  "status": "ACTIVE",
  "emailVerified": false,
  "avatarUrl": null,
  "walletBalanceCents": null
}
```

`phone` is `null` after email signup. It is set for accounts created via phone OTP.

Use `accessToken` as `Authorization: Bearer <accessToken>` on other `/api/v1/app/*` routes.

---

## POST `/api/v1/app/auth/register`

Create an account. Sends an email verification OTP. Returns tokens immediately; `emailVerified` stays `false` until verify-otp.

**201**

Request:

```json
{
  "name": "Ram Bahadur",
  "email": "ram@example.com",
  "password": "SecurePass123!",
  "confirmPassword": "SecurePass123!"
}
```

| Field | Rules |
|---|---|
| `name` | required, max 80 |
| `email` | valid email (stored lowercase) |
| `password` | see password rules |
| `confirmPassword` | must equal `password` |

Response:

```json
{
  "user": { "...": "see shared user object" },
  "accessToken": "eyJ...",
  "refreshToken": "eyJ...",
  "verificationRequired": true
}
```

Errors: `400` passwords do not match / validation, `409` email already registered, `503` email send failed.

```bash
curl -X POST https://kalkisenadriveapi.webstudiomatrix.com/api/v1/app/auth/register \
  -H 'Content-Type: application/json' \
  -d '{
    "name": "Ram Bahadur",
    "email": "ram@example.com",
    "password": "SecurePass123!",
    "confirmPassword": "SecurePass123!"
  }'
```

---

## POST `/api/v1/app/auth/login`

**200**

Request:

```json
{
  "email": "ram@example.com",
  "password": "SecurePass123!"
}
```

Response:

```json
{
  "user": { "...": "see shared user object" },
  "accessToken": "eyJ...",
  "refreshToken": "eyJ..."
}
```

Errors: `401` invalid email/password, or account not `ACTIVE`. Phone-only users (no password yet) also get `401`.

```bash
curl -X POST https://kalkisenadriveapi.webstudiomatrix.com/api/v1/app/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"ram@example.com","password":"SecurePass123!"}'
```

---

## POST `/api/v1/app/auth/forgot-password`

Always returns the same success body, even if the email is unknown (no account enumeration). OTP is sent only when that email exists.

**200**

Request:

```json
{
  "email": "ram@example.com"
}
```

Response:

```json
{
  "message": "OTP sent to your email",
  "expiresIn": 600
}
```

```bash
curl -X POST https://kalkisenadriveapi.webstudiomatrix.com/api/v1/app/auth/forgot-password \
  -H 'Content-Type: application/json' \
  -d '{"email":"ram@example.com"}'
```

---

## POST `/api/v1/app/auth/verify-otp`

**200** — two purposes, two response shapes.

Request:

```json
{
  "email": "ram@example.com",
  "code": "123456",
  "purpose": "EMAIL_VERIFY"
}
```

| Field | Rules |
|---|---|
| `email` | valid email |
| `code` | exactly 6 digits |
| `purpose` | `EMAIL_VERIFY` or `PASSWORD_RESET` |

### `EMAIL_VERIFY`

Sets `emailVerified: true` and returns tokens.

```json
{
  "message": "Email verified successfully",
  "user": { "...": "see shared user object", "emailVerified": true },
  "accessToken": "eyJ...",
  "refreshToken": "eyJ..."
}
```

### `PASSWORD_RESET`

Does **not** change the password. Returns a one-time reset token (15 minutes). Pass it to `/reset-password`.

```json
{
  "resetToken": "rst_u1np0ZGt7fBM64_sTUt7NGeeoHTBOJ2hizehZ-DKx2E"
}
```

Errors: `400` invalid/expired OTP, OTP expired, or max attempts exceeded.

```bash
# after signup
curl -X POST https://kalkisenadriveapi.webstudiomatrix.com/api/v1/app/auth/verify-otp \
  -H 'Content-Type: application/json' \
  -d '{"email":"ram@example.com","code":"123456","purpose":"EMAIL_VERIFY"}'

# after forgot-password
curl -X POST https://kalkisenadriveapi.webstudiomatrix.com/api/v1/app/auth/verify-otp \
  -H 'Content-Type: application/json' \
  -d '{"email":"ram@example.com","code":"123456","purpose":"PASSWORD_RESET"}'
```

---

## POST `/api/v1/app/auth/resend-otp`

Same success body as forgot-password. Send only if the user exists.

**200**

Request:

```json
{
  "email": "ram@example.com",
  "purpose": "EMAIL_VERIFY"
}
```

`purpose`: `EMAIL_VERIFY` or `PASSWORD_RESET`.

Response:

```json
{
  "message": "OTP sent to your email",
  "expiresIn": 600
}
```

```bash
curl -X POST https://kalkisenadriveapi.webstudiomatrix.com/api/v1/app/auth/resend-otp \
  -H 'Content-Type: application/json' \
  -d '{"email":"ram@example.com","purpose":"EMAIL_VERIFY"}'
```

---

## POST `/api/v1/app/auth/reset-password`

**200**

Request:

```json
{
  "resetToken": "rst_u1np0ZGt7fBM64_sTUt7NGeeoHTBOJ2hizehZ-DKx2E",
  "newPassword": "NewSecurePass456!"
}
```

Response:

```json
{
  "message": "Password updated successfully"
}
```

Then log in with the new password. Errors: `400` invalid/expired reset token or password validation.

```bash
curl -X POST https://kalkisenadriveapi.webstudiomatrix.com/api/v1/app/auth/reset-password \
  -H 'Content-Type: application/json' \
  -d '{
    "resetToken": "rst_...",
    "newPassword": "NewSecurePass456!"
  }'
```
