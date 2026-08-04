import { Global, Module } from '@nestjs/common';
import { RequestContextModule } from '../common/request-context/request-context.module';
import { DatabaseModule } from '../infrastructure/database/database.module';
import { AuditService } from './audit.service';
import { SystemIdentityBootstrap } from './system-identity.bootstrap';

@Global()
@Module({
  imports: [
    DatabaseModule,
    RequestContextModule,
  ],
  providers: [
    AuditService,
    SystemIdentityBootstrap,
  ],
  exports: [AuditService],
})
export class AuditModule {}
