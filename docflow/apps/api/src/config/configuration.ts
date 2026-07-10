/** Centralised, typed config read from environment (spec: secrets never hardcoded). */
export interface AppConfig {
  nodeEnv: string;
  port: number;
  corsOrigins: string[];
  db: {
    host: string;
    port: number;
    user: string;
    password: string;
    name: string;
  };
  jwt: {
    accessSecret: string;
    refreshSecret: string;
    accessTtl: string;
    refreshTtl: string;
  };
  totp: { issuer: string };
  policy: {
    passwordMinLength: number;
    maxFailedLogins: number;
    lockoutMinutes: number;
    tempPasswordTtlDays: number;
  };
}

function required(name: string, fallback?: string): string {
  const value = process.env[name] ?? fallback;
  if (value === undefined || value === '') {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

export function loadConfig(): AppConfig {
  return {
    nodeEnv: process.env.NODE_ENV ?? 'development',
    port: parseInt(process.env.PORT ?? '3000', 10),
    corsOrigins: (process.env.CORS_ORIGINS ?? 'http://localhost:5173')
      .split(',')
      .map((o) => o.trim())
      .filter(Boolean),
    db: {
      host: required('DB_HOST', 'localhost'),
      port: parseInt(process.env.DB_PORT ?? '5432', 10),
      user: required('DB_USER', 'docflow'),
      password: required('DB_PASSWORD', 'docflow'),
      name: required('DB_NAME', 'docflow'),
    },
    jwt: {
      accessSecret: required('JWT_ACCESS_SECRET'),
      refreshSecret: required('JWT_REFRESH_SECRET'),
      accessTtl: process.env.JWT_ACCESS_TTL ?? '15m',
      refreshTtl: process.env.JWT_REFRESH_TTL ?? '8h',
    },
    totp: { issuer: process.env.TOTP_ISSUER ?? 'DocFlow' },
    policy: {
      passwordMinLength: parseInt(process.env.PASSWORD_MIN_LENGTH ?? '10', 10),
      maxFailedLogins: parseInt(process.env.MAX_FAILED_LOGINS ?? '5', 10),
      lockoutMinutes: parseInt(process.env.LOCKOUT_MINUTES ?? '15', 10),
      tempPasswordTtlDays: parseInt(process.env.TEMP_PASSWORD_TTL_DAYS ?? '7', 10),
    },
  };
}
