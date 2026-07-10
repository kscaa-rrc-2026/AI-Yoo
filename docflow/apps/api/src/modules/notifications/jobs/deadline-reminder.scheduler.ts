import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { DEADLINE_REMINDER_QUEUE } from '../../../config/bullmq.config';

const DAILY_CRON = '0 7 * * *'; // 07:00 Asia/Kolkata — before the working day starts

/**
 * Registers the daily repeatable BullMQ job on boot. Section 6.4 flags a silently-failing
 * reminder job as the single most damaging failure mode for this system (no fallback channel
 * exists) — so this also exposes a manual trigger (see NotificationsController's admin-only
 * `run-deadline-check`) for monitoring/alerting to call if the scheduled run is ever suspected
 * to have not fired.
 */
@Injectable()
export class DeadlineReminderScheduler implements OnModuleInit {
  private readonly logger = new Logger(DeadlineReminderScheduler.name);

  constructor(@InjectQueue(DEADLINE_REMINDER_QUEUE) private readonly queue: Queue) {}

  async onModuleInit() {
    // Classic repeat API (stable across BullMQ 4.x/5.x) rather than the newer Job Scheduler
    // API, which requires a more recent BullMQ minor than this app pins. BullMQ dedupes
    // repeatable jobs by their repeat options, so re-registering on every boot is a no-op
    // once the job already exists.
    await this.queue.add(
      'daily-deadline-check',
      {},
      { repeat: { pattern: DAILY_CRON, tz: 'Asia/Kolkata' }, jobId: 'daily-deadline-check' },
    );
    this.logger.log(`Deadline reminder repeatable job registered: "${DAILY_CRON}" (Asia/Kolkata)`);
  }

  async runNow(): Promise<void> {
    await this.queue.add('manual-deadline-check', {});
  }
}
