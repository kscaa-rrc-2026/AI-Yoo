import { BadRequestException } from '@nestjs/common';
import { PasswordService } from './password.service';

describe('PasswordService', () => {
  const service = new PasswordService();

  describe('assertMeetsPolicy', () => {
    it('accepts a strong password', () => {
      expect(() => service.assertMeetsPolicy('Str0ng!Pass9')).not.toThrow();
    });

    it('rejects a too-short password', () => {
      expect(() => service.assertMeetsPolicy('Aa1!')).toThrow(BadRequestException);
    });

    it('rejects a password missing a symbol', () => {
      expect(() => service.assertMeetsPolicy('NoSymbol123')).toThrow(
        BadRequestException,
      );
    });

    it('rejects a password missing a digit', () => {
      expect(() => service.assertMeetsPolicy('NoDigits!!!!')).toThrow(
        BadRequestException,
      );
    });
  });

  describe('generateTemporaryPassword', () => {
    it('always produces a password that satisfies the policy', () => {
      for (let i = 0; i < 200; i++) {
        const pw = service.generateTemporaryPassword();
        expect(pw.length).toBeGreaterThanOrEqual(14);
        expect(() => service.assertMeetsPolicy(pw)).not.toThrow();
      }
    });

    it('produces distinct values (no fixed seed)', () => {
      const a = service.generateTemporaryPassword();
      const b = service.generateTemporaryPassword();
      expect(a).not.toEqual(b);
    });
  });

  describe('hash/compare', () => {
    it('round-trips a password', async () => {
      const hash = await service.hash('Str0ng!Pass9');
      expect(await service.compare('Str0ng!Pass9', hash)).toBe(true);
      expect(await service.compare('wrong', hash)).toBe(false);
    });
  });
});
