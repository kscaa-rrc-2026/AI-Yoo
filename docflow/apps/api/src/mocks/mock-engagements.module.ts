import { Module } from '@nestjs/common';
import { MockEngagementsController } from './mock-engagements.controller';
import { MockEngagementsService } from './mock-engagements.service';

@Module({
  controllers: [MockEngagementsController],
  providers: [MockEngagementsService],
  exports: [MockEngagementsService],
})
export class MockEngagementsModule {}
