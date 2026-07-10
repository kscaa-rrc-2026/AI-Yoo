import { authenticator } from 'otplib';
import { TotpService } from './totp.service';

describe('TotpService', () => {
  const service = new TotpService();

  it('generates a secret and a valid otpauth URL', () => {
    const secret = service.generateSecret();
    const url = service.buildOtpauthUrl('staff@firm.example', secret);
    expect(url).toMatch(/^otpauth:\/\/totp\//);
    expect(url).toContain('DocFlow');
  });

  it('verifies a freshly generated code', () => {
    const secret = service.generateSecret();
    const code = authenticator.generate(secret);
    expect(service.verify(code, secret)).toBe(true);
  });

  it('rejects a malformed code', () => {
    const secret = service.generateSecret();
    expect(service.verify('12', secret)).toBe(false);
    expect(service.verify('abcdef', secret)).toBe(false);
    expect(service.verify('', secret)).toBe(false);
  });

  it('rejects a code from a different secret', () => {
    const secretA = service.generateSecret();
    const secretB = service.generateSecret();
    const codeA = authenticator.generate(secretA);
    // Extremely unlikely to collide; guards against accepting any code.
    expect(service.verify(codeA, secretB)).toBe(false);
  });
});
