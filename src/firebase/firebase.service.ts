import {
  Injectable,
  Logger,
  OnModuleInit,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { cert, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import { readFileSync } from 'fs';

@Injectable()
export class FirebaseService implements OnModuleInit {
  private readonly logger = new Logger(FirebaseService.name);
  private app: App | null = null;

  onModuleInit() {
    if (getApps().length) {
      this.app = getApps()[0];
      return;
    }

    const credential = this.loadCredential();
    if (!credential) {
      this.logger.warn(
        'Firebase Admin is not configured. POST /app/auth/google will return 503 until FIREBASE_* env vars are set.',
      );
      return;
    }

    this.app = initializeApp({ credential });
    this.logger.log('Firebase Admin initialized');
  }

  async verifyGoogleIdToken(idToken: string): Promise<DecodedIdToken> {
    if (!this.app) {
      throw new ServiceUnavailableException('Google sign-in is not configured');
    }

    let decoded: DecodedIdToken;
    try {
      decoded = await getAuth(this.app).verifyIdToken(idToken, true);
    } catch {
      throw new UnauthorizedException('Invalid Google credential');
    }

    if (decoded.firebase?.sign_in_provider !== 'google.com') {
      throw new UnauthorizedException('Google sign-in required');
    }

    return decoded;
  }

  private loadCredential() {
    try {
      const json = process.env.FIREBASE_SERVICE_ACCOUNT?.trim();
      if (json) {
        return cert(JSON.parse(json) as Record<string, string>);
      }

      const path = process.env.FIREBASE_SERVICE_ACCOUNT_PATH?.trim();
      if (path) {
        return cert(JSON.parse(readFileSync(path, 'utf8')) as Record<string, string>);
      }

      const projectId = process.env.FIREBASE_PROJECT_ID?.trim();
      const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim();
      const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n').trim();
      if (projectId && clientEmail && privateKey) {
        return cert({ projectId, clientEmail, privateKey });
      }
    } catch (err) {
      this.logger.error('Failed to load Firebase Admin credentials', err);
    }

    return null;
  }
}
