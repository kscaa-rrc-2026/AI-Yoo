import { Injectable } from '@nestjs/common';
import { AsyncLocalStorage } from 'async_hooks';
import { randomUUID } from 'crypto';
import { DataSource, EntityManager } from 'typeorm';
import { Clock, IdGenerator } from '../domain/types';

/** Real implementations of Part B's IdGenerator/Clock ports. */
@Injectable()
export class UuidGenerator implements IdGenerator {
  next(): string {
    return randomUUID();
  }
}

@Injectable()
export class SystemClock implements Clock {
  now(): Date {
    return new Date();
  }
}

/**
 * Shares one transactional EntityManager across Part B's EngagementRepository and
 * DocumentRequestWriter (the B->C seam must run in a single transaction, but the
 * port signatures don't thread a manager through). AsyncLocalStorage carries it.
 */
@Injectable()
export class TransactionContext {
  private readonly als = new AsyncLocalStorage<EntityManager>();

  constructor(private readonly dataSource: DataSource) {}

  run<T>(manager: EntityManager, fn: () => Promise<T>): Promise<T> {
    return this.als.run(manager, fn);
  }

  /** The active transactional manager, or the default (auto-commit) manager. */
  get manager(): EntityManager {
    return this.als.getStore() ?? this.dataSource.manager;
  }

  transaction<T>(work: () => Promise<T>): Promise<T> {
    return this.dataSource.transaction((manager) => this.run(manager, work));
  }
}
