# App Google auth (Firebase)

The Flutter app signs in with **Google via Firebase Auth**, then sends the Firebase **ID token** to this API. The API verifies the token with the Firebase Admin SDK, finds or creates an `AppUser`, and returns the same JWTs as email/OTP login.

Base URL: `https://kalkisenadriveapi.webstudiomatrix.com`  
Local: `http://localhost:3011`  
Swagger: [app-auth](https://kalkisenadriveapi.webstudiomatrix.com/docs#/app-auth)

`POST /api/v1/app/auth/google` is **public**. All later `/api/v1/app/*` calls use `Authorization: Bearer <accessToken>`.

---

## 1. Firebase Console

### Create / select the project

1. Open [Firebase Console](https://console.firebase.google.com/).
2. Create a project (or pick the existing Kalki Sena Drive project). Suggested id: `kalkisenadrive`.
3. Google Analytics is optional.

### Enable Google sign-in

1. **Build → Authentication → Get started** (if Auth is new).
2. **Sign-in method → Google → Enable**.
3. Set the **project support email**.
4. Save.
5. **Authentication → Settings → Authorized domains** — keep `localhost` for Flutter web. Add production domains later (no protocol or port, e.g. `kalkisenadrive.webstudiomatrix.com`).

### Register the Flutter apps

**Android**

1. **Project settings → Your apps → Add app → Android**.
2. Android package name must match `applicationId` in `android/app/build.gradle` (example: `com.kalkisenadrive.app`).
3. Download `google-services.json` into `android/app/google-services.json`.
4. Google Sign-In **requires SHA certificates**:
   - Debug SHA-1:
     ```bash
     keytool -list -v -keystore ~/.android/debug.keystore -alias androiddebugkey -storepass android -keypass android
     ```
     Or from the Flutter project: `cd android && ./gradlew signingReport`
   - Release SHA-1 from the Play App Signing / upload keystore.
5. **Project settings → your Android app → Add fingerprint** — paste SHA-1 (and SHA-256).
6. After adding fingerprints, download `google-services.json` again (it changes).

**iOS**

1. **Add app → iOS**.
2. iOS bundle ID must match Xcode (`com.kalkisenadrive.app`).
3. Download `GoogleService-Info.plist` into `ios/Runner/GoogleService-Info.plist`.
4. In Xcode, add the **REVERSED_CLIENT_ID** from that plist as a URL scheme (`Runner → Info → URL Types`).

**Web** (only if you ship Flutter web)

1. **Add app → Web**.
2. Copy the Web app config; you will need the **Web client ID** for `google_sign_in`.

### Create a service account for this API

1. [Firebase Console → Project settings → Service accounts](https://console.firebase.google.com/project/_/settings/serviceaccounts/adminsdk).
2. **Generate new private key** → download the JSON.
3. Never commit that file. Put the values in `.env` (or point `FIREBASE_SERVICE_ACCOUNT_PATH` at the JSON on the server).

`.env`:

```
FIREBASE_PROJECT_ID=your-project-id
FIREBASE_CLIENT_EMAIL=firebase-adminsdk-...@your-project-id.iam.gserviceaccount.com
FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\nMIIE...\n-----END PRIVATE KEY-----\n"
```

Keep the `\n` sequences inside the quoted private key. Restart the API after saving.

Alternatively:

```
FIREBASE_SERVICE_ACCOUNT_PATH=/secure/path/firebase-adminsdk.json
```

or a one-line JSON string:

```
FIREBASE_SERVICE_ACCOUNT={"type":"service_account",...}
```

Until one of these is set, `POST /google` returns **503**.

---

## 2. Flutter

```bash
flutter pub add firebase_core firebase_auth google_sign_in
```

Follow [FlutterFire options](https://firebase.google.com/docs/flutter/setup) so `lib/firebase_options.dart` is generated (`flutterfire configure`).

Google sign-in, then exchange the Firebase ID token with this API:

```dart
import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/foundation.dart';
import 'package:google_sign_in/google_sign_in.dart';

Future<({String accessToken, String refreshToken})> loginWithGoogle({
  required Future<Map<String, dynamic>> Function(String idToken) exchange,
}) async {
  if (kIsWeb) {
    await FirebaseAuth.instance.signInWithPopup(GoogleAuthProvider());
  } else {
    await GoogleSignIn.instance.initialize(
      // Android/iOS: Web client ID from Firebase → Project settings → General
      // (the client of type "Web client", not the Android client).
      serverClientId: const String.fromEnvironment('GOOGLE_WEB_CLIENT_ID'),
    );
    final googleUser = await GoogleSignIn.instance.authenticate();
    final googleAuth = googleUser.authentication;
    await FirebaseAuth.instance.signInWithCredential(
      GoogleAuthProvider.credential(idToken: googleAuth.idToken),
    );
  }

  final idToken = await FirebaseAuth.instance.currentUser!.getIdToken();
  final body = await exchange(idToken!);
  return (
    accessToken: body['accessToken'] as String,
    refreshToken: body['refreshToken'] as String,
  );
}
```

`exchange` should `POST` JSON `{ "idToken": idToken }` to `/api/v1/app/auth/google`. Store the returned JWTs the same way as email login. Do **not** send the Firebase ID token on later API calls.

On logout, sign out of Google (mobile only) and Firebase, then drop the API tokens:

```dart
if (!kIsWeb) await GoogleSignIn.instance.signOut();
await FirebaseAuth.instance.signOut();
```

---

## 3. API

### POST `/api/v1/app/auth/google`

**200**

Request:

```json
{
  "idToken": "eyJhbGciOiJSUzI1NiIsImtpZCI6Ij..."
}
```

| Field | Rules |
|---|---|
| `idToken` | Firebase ID token from `currentUser.getIdToken()`, max 4096 chars |

Response:

```json
{
  "user": {
    "id": "cmt9x6b5p0000ijh2xq38b0b1",
    "publicId": "10022",
    "memberCode": "K1021",
    "name": "Ram Bahadur",
    "email": "ram@example.com",
    "phone": null,
    "city": null,
    "countryCode": "NP",
    "status": "ACTIVE",
    "emailVerified": true,
    "avatarUrl": "https://lh3.googleusercontent.com/...",
    "walletBalanceCents": 0
  },
  "accessToken": "eyJ...",
  "refreshToken": "eyJ...",
  "isNewUser": true
}
```

`isNewUser` is `true` only when this Google account created the row. If the same email already exists (email/password or phone), the API **links** `firebaseUid` and logs that user in.

Errors:

| Status | When |
|---|---|
| `400` | Google account has no email |
| `401` | Invalid/expired token, not a Google provider, or account not `ACTIVE` |
| `409` | Email already linked to a different Firebase user |
| `503` | Firebase Admin env vars are missing |

```bash
curl -X POST http://localhost:3011/api/v1/app/auth/google \
  -H 'Content-Type: application/json' \
  -d '{"idToken":"eyJ..."}'
```

---

## 4. Checklist

- [ ] Google provider enabled in Firebase Authentication
- [ ] Android app + SHA-1/SHA-256 fingerprints; `google-services.json` in `android/app/`
- [ ] iOS app + `GoogleService-Info.plist` + reversed client ID URL scheme
- [ ] Service account key loaded in API `.env`
- [ ] API migrated (`firebaseUid` on `AppUser`)
- [ ] Flutter: `firebase_core`, `firebase_auth`, `google_sign_in`
- [ ] Flutter posts Firebase ID token to `POST /api/v1/app/auth/google` and stores API JWTs
