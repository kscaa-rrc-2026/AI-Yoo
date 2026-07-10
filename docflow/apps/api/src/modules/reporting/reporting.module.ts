import { Module } from '@nestjs/common';
import { MockEngagementsModule } from '../../mocks/mock-engagements.module';
import { MockDocumentsModule } from '../../mocks/mock-documents.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { ReportingController } from './reporting.controller';
import { ReportingService } from './reporting.service';

@Module({
  imports: [MockEngagementsModule, MockDocumentsModule, NotificationsModule],
  controllers: [ReportingController],
  providers: [ReportingService],
})
export class ReportingModule {}
