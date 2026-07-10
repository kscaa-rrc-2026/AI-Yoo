import { BadRequestException, Injectable } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import { loadConfig } from '../../../config/configuration';

const BCRYPT_ROUNDS = 12;

/**
 * Password hashing, temp-password generation, and policy enforcement (spec 3.3).
 * Kept free of DB/HTTP concerns so it is trivially unit-testable.
 */
@Injectable()
export class PasswordService {
  private readonly minLength = loadConfig().policy.passwordMinLength;

  hash(plain: string): Promise<string> {
    return bcrypt.hash(plain, BCRYPT_ROUNDS);
  }

  compare(plain: string, hash: string): Promise<boolean> {
    return bcrypt.compare(plain, hash);
  }

  /**
   * Enforces minimum length + complexity (upper, lower, digit, symbol).
   * Throws BadRequestException listing every unmet rule, so the client sees a clear
   * message rather than a silent failure.
   */
  assertMeetsPolicy(password: string): void {
    const failures: string[] = [];
    if (password.length < this.minLength) {
      failures.push(`at least ${this.minLength} characters`);
    }
    if (!/[a-z]/.test(password)) failures.push('a lowercase letter');
    if (!/[A-Z]/.test(password)) failures.push('an uppercase letter');
    if (!/[0-9]/.test(password)) failures.push('a digit');
    if (!/[^A-Za-z0-9]/.test(password)) failures.push('a symbol');

    if (failures.length > 0) {
      throw new BadRequestException(
        `Password must contain ${failures.join(', ')}.`,
      );
    }
  }

  /**
   * Cryptographically-strong temporary password for staff-provisioned client
   * accounts (spec 3.1). Guaranteed to satisfy the policy above.
   */
  generateTemporaryPassword(): string {
    const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
    const lower = 'abcdefghijkmnpqrstuvwxyz';
    const digits = '23456789';
    const symbols = '!@#$%^&*';
    const all = upper + lower + digits + symbols;

    const pick = (set: string) => set[crypto.randomInt(set.length)];
    const chars = [pick(upper), pick(lower), pick(digits), pick(symbols)];
    while (chars.length < 14) {
      chars.push(pick(all));
    }
    // Fisher–Yates shuffle with a CSPRNG so the guaranteed chars aren't positionally fixed.
    for (let i = chars.length - 1; i > 0; i--) {
      const j = crypto.randomInt(i + 1);
      [chars[i], chars[j]] = [chars[j], chars[i]];
    }
    return chars.join('');
  }
}
