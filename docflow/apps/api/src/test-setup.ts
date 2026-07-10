// Loaded by Jest (see package.json "setupFiles") before any test module.
// Provides the minimum env the typed config loader requires so unit tests can
// instantiate services without a real .env. These are throwaway test values.
process.env.JWT_ACCESS_SECRET = process.env.JWT_ACCESS_SECRET ?? 'test-access-secret';
process.env.JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET ?? 'test-refresh-secret';
process.env.DB_HOST = process.env.DB_HOST ?? 'localhost';
process.env.DB_USER = process.env.DB_USER ?? 'docflow';
process.env.DB_PASSWORD = process.env.DB_PASSWORD ?? 'docflow';
process.env.DB_NAME = process.env.DB_NAME ?? 'docflow';
