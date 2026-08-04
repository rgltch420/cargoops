import { Global, Module } from '@nestjs/common';
import { DatabaseModule } from '../infrastructure/database/database.module';
import { AuditService } from './audit.service';
import { SystemIdentityBootstrap } from './system-identity.bootstrap';

@Global()
@Module({
  imports: [DatabaseModule],
  providers: [
    AuditService,
    SystemIdentityBootstrap,
  ],
  exports: [AuditService],
})
export class AuditModule {}
