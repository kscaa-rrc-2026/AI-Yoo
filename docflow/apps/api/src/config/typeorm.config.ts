import { DataSource, DataSourceOptions } from 'typeorm';
import { NotificationEntity } from '../modules/notifications/notification.entity';

// Part D only owns the `notifications` table. In the merged repo this DataSource is shared
// with A/B/C's entities and one migration set (Section 1.2) — kept isolated here so this
// slice runs standalone against its own Postgres instance until integration.
export const typeOrmConfig: DataSourceOptions = {
  type: 'postgres',
  host: process.env.DB_HOST ?? 'localhost',
  port: process.env.DB_PORT ? Number(process.env.DB_PORT) : 5432,
  username: process.env.DB_USER ?? 'docflow',
  password: process.env.DB_PASSWORD ?? 'docflow',
  database: process.env.DB_NAME ?? 'docflow',
  entities: [NotificationEntity],
  migrations: ['dist/migrations/*.js'],
  synchronize: false,
};

export default new DataSource(typeOrmConfig);
