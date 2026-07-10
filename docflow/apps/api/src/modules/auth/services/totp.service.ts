import { Injectable } from '@nestjs/common';
import { authenticator } from 'otplib';
import { loadConfig } from '../../../config/configuration';

/**
 * TOTP (RFC 6238) for mandatory staff 2FA (spec 3.1). Wraps otplib so the rest of
 * the code depends on a small, testable surface.
 */
@Injectable()
export class TotpService {
  private readonly issuer = loadConfig().totp.issuer;

  generateSecret(): string {
    return authenticator.generateSecret();
  }

  /** otpauth:// URI the staff portal renders as a QR code for the authenticator app. */
  buildOtpauthUrl(accountEmail: string, secret: string): string {
    return authenticator.keyuri(accountEmail, this.issuer, secret);
  }

  /** Verifies a 6-digit code with a ±1 step window to tolerate clock drift. */
  verify(code: string, secret: string): boolean {
    if (!code || !/^\d{6}$/.test(code.trim())) {
      return false;
    }
    return authenticator.verify({ token: code.trim(), secret });
  }
}
