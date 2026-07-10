export const DEADLINE_REMINDER_QUEUE = 'deadline-reminder';

export const redisConnection = {
  host: process.env.REDIS_HOST ?? 'localhost',
  port: process.env.REDIS_PORT ? Number(process.env.REDIS_PORT) : 6379,
};
