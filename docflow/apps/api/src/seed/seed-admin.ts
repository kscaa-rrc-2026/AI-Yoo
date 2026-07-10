import 'reflect-metadata';
import * as bcrypt from 'bcrypt';
import { UserRole, UserType } from '@docflow/shared-types';
import { AppDataSource } from '../data-source';
import { UserEntity } from '../modules/auth/entities/user.entity';

/**
 * One-time bootstrap of the first Admin/Partner account (spec 3.1: no self-signup —
 * every account is created by staff, so the very first one is seeded here).
 * Run once after migrations: `npm run seed:admin`.
 *
 * The admin still has 2FA disabled until they complete /auth/2fa/setup on first login.
 */
async function run() {
  const email = process.env.SEED_ADMIN_EMAIL ?? 'admin@firm.example';
  const password = process.env.SEED_ADMIN_PASSWORD;
  const fullName = process.env.SEED_ADMIN_NAME ?? 'Firm Admin';

  if (!password) {
    throw new Error('SEED_ADMIN_PASSWORD must be set to seed the admin account');
  }

  await AppDataSource.initialize();
  const repo = AppDataSource.getRepository(UserEntity);

  const existing = await repo.findOne({ where: { email } });
  if (existing) {
    // eslint-disable-next-line no-console
    console.log(`Admin ${email} already exists — nothing to do.`);
    await AppDataSource.destroy();
    return;
  }

  const user = repo.create({
    email,
    fullName,
    passwordHash: await bcrypt.hash(password, 12),
    userType: UserType.STAFF,
    role: UserRole.ADMIN,
    clientId: null,
    isActive: true,
    // The seeded password is treated as temporary — admin must change it on first login.
    mustChangePassword: true,
    twoFactorEnabled: false,
  });
  await repo.save(user);

  // eslint-disable-next-line no-console
  console.log(`Seeded admin ${email} (id=${user.id}). Change the password on first login.`);
  await AppDataSource.destroy();
}

run().catch((err) => {
  // eslint-disable-next-line no-console
  console.error('Seed failed:', err);
  process.exit(1);
});
