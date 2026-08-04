import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { RequestContextModule } from '../common/request-context/request-context.module';
import { DatabaseModule } from '../infrastructure/database/database.module';
import { ShipmentsController } from './shipments.controller';
import { ShipmentsService } from './shipments.service';

@Module({
  imports: [
    DatabaseModule,
    AuditModule,
    RequestContextModule,
  ],
  controllers: [ShipmentsController],
  providers: [ShipmentsService],
  exports: [ShipmentsService],
})
export class ShipmentsModule {}
