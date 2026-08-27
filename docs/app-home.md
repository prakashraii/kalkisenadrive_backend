# App home, SOS, and live payments

Base URL: `https://kalkisenadriveapi.webstudiomatrix.com`

Local: `http://localhost:3011`

Authenticated routes need `Authorization: Bearer <accessToken>`. JSON body, `Content-Type: application/json`.

Live Swagger: [docs](https://kalkisenadriveapi.webstudiomatrix.com/docs)

Amounts are **paisa** (`amountCents`). NPR 1500 = `150000`. Gateway minimum is NPR 10 (`1000`).

---

## GET `/api/v1/app/home`

Home-screen payload for the Figma tiles: actions, featured video, share text, SOS config, book services, payment methods.

**200** (auth)

```json
{
  "actions": [
    { "key": "DONATE_DOCTOR", "title": "Donate Doctors", "type": "DOCTOR" },
    { "key": "DONATE_DOWRY", "title": "Donate abolish dowry", "type": "DOWRY" },
    { "key": "RESEARCH", "title": "Join kalkiism Research", "href": "membership-plans" },
    { "key": "DRIVER", "title": "Become A Driver", "href": "driver-registrations" }
  ],
  "featuredVideo": {
    "id": "...",
    "title": "Message from Mr 666",
    "description": "लुसिफर भन्दा ठूलो शैतान",
    "sourceUrl": "...",
    "thumbnailUrl": null
  },
  "share": {
    "title": "Kalki Sena Drive",
    "text": "Share the Kalki Sena Drive app with your community.",
    "url": "https://kalkisenadrive.webstudiomatrix.com"
  },
  "sos": { "enabled": true, "emergencyPhone": "100" },
  "services": [
    {
      "key": "VALLEY_CLINIC",
      "title": "Buy book get 2 year free clinic (valley only)",
      "region": "INSIDE_VALLEY",
      "book": { "id": "...", "title": "Bhagavad Gita", "priceCents": 80000 }
    },
    {
      "key": "SPONSOR_GENZ",
      "title": "Buy book to sponsor Gen Z (people out of valley)",
      "region": "OUTSIDE_VALLEY",
      "book": { "id": "...", "title": "Kalki Purana", "priceCents": 120000 }
    }
  ],
  "paymentMethods": [
    { "id": "esewa", "name": "eSewa", "type": "gateway", "enabled": true },
    { "id": "khalti", "name": "Khalti", "type": "gateway", "enabled": false },
    { "id": "wallet", "name": "Wallet", "type": "wallet", "enabled": true }
  ]
}
```

`GET /api/v1/app/payment-methods` returns the same `{ "data": [ ...methods ] }`.

---

## Checkout (donate, research membership, book, wallet top-up)

`method` is `ESEWA`, `KHALTI`, or `WALLET` (spend existing balance). `BANK` still creates a pending row for admin approval but is not listed for the app.

All four create endpoints return:

```json
{
  "payment": {
    "id": "...",
    "publicId": "TRA0100",
    "status": "PENDING",
    "method": "KHALTI",
    "amountCents": 150000,
    "purpose": "DONATION",
    "paidAt": null
  },
  "checkout": {
    "provider": "KHALTI",
    "paymentUrl": "https://test-pay.khalti.com/?pidx=...",
    "formUrl": null,
    "formFields": null
  }
}
```

eSewa uses a signed form instead of `paymentUrl`:

```json
{
  "checkout": {
    "provider": "ESEWA",
    "paymentUrl": null,
    "formUrl": "https://rc-epay.esewa.com.np/api/epay/main/v2/form",
    "formFields": {
      "amount": "1500",
      "tax_amount": "0",
      "total_amount": "1500",
      "transaction_uuid": "TRA0100",
      "product_code": "EPAYTEST",
      "product_service_charge": "0",
      "product_delivery_charge": "0",
      "success_url": "https://.../api/v1/app/payments/esewa/return",
      "failure_url": "https://.../api/v1/app/payments/esewa/return",
      "signed_field_names": "total_amount,transaction_uuid,product_code",
      "signature": "..."
    }
  }
}
```

`WALLET` returns `checkout: null` and `status: "APPROVED"` when balance is enough.

App flow:

1. Open Khalti `paymentUrl` in a WebView, or POST eSewa `formFields` to `formUrl`.
2. Gateway redirects to the API return URL (public, no Bearer token).
3. API verifies **server-side** (eSewa status API / Khalti lookup) and 302s to `kalki://payments?id=<paymentId>&status=APPROVED|FAILED`.
4. Optionally call `POST /api/v1/app/payments/:id/verify` after returning to the app. Idempotent.
5. Poll `GET /api/v1/app/payments/:id`.

### POST `/api/v1/app/donate`

```json
{ "type": "DOCTOR", "amountCents": 150000, "method": "KHALTI", "note": "optional" }
```

`type`: `DOCTOR` | `DOWRY` | `GENERAL`.

### POST `/api/v1/app/memberships`

```json
{ "planId": "...", "method": "ESEWA" }
```

Membership stays `PENDING` until payment is verified, then `ACTIVE`.

### POST `/api/v1/app/book-orders`

```json
{ "bookId": "...", "qty": 1, "region": "INSIDE_VALLEY", "method": "KHALTI", "city": "Kathmandu" }
```

- `INSIDE_VALLEY`: on approve, 2-year clinic membership bonus + stock decrement.
- `OUTSIDE_VALLEY`: sponsorship only (no membership bonus).

### POST `/api/v1/app/wallet/topup`

```json
{ "amountCents": 50000, "method": "ESEWA" }
```

Credits the wallet **only after** gateway verification. Paying with `WALLET` is rejected.

---

## SOS

### POST `/api/v1/app/sos` (auth)

```json
{ "lat": 27.7172, "lng": 85.324, "accuracy": 12, "note": "optional" }
```

Creates an alert and an admin notification. One request per user per 5 minutes.

Admin: `GET /api/v1/admin/sos`, `PATCH /api/v1/admin/sos/:id/ack`.

---

## Driver status

`GET /api/v1/app/driver-registrations/me` — latest application for the logged-in user. Apply still requires a phone on the account.

---

## Clinic enroll

`POST /api/v1/app/clinics/:id/enroll` requires an **active** membership (paid research plan or valley book bonus).

---

## Production keys

Set `PAYMENTS_MODE=live` plus merchant credentials from [eSewa merchant](https://merchant.esewa.com.np) and [Khalti admin](https://admin.khalti.com).

```
PAYMENTS_MODE=live
APP_PUBLIC_URL=https://kalkisenadriveapi.webstudiomatrix.com
ESEWA_PRODUCT_CODE=...
ESEWA_SECRET_KEY=...
KHALTI_SECRET_KEY=live_secret_key_...
```

Missing keys → that method is `enabled: false`. Do not trust the browser redirect; only the status/lookup APIs mark a payment `APPROVED`.

UAT (default): eSewa uses documented test merchant `EPAYTEST`. Khalti stays disabled until `KHALTI_SECRET_KEY` is set.

eSewa UAT test login: `9806800001` / `Nepal@123` / token `123456`.
Khalti sandbox: `9800000000` / MPIN `1111` / OTP `987654` ([docs](https://docs.khalti.com/khalti-epayment/)).
