import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ActorType,
  AuditAction,
  AuditStatus,
} from '@logintec/database';
import { PrismaService } from '../infrastructure/database/prisma.service';
import { AuditService } from './audit.service';

@Injectable()
export class SystemIdentityBootstrap
  implements OnApplicationBootstrap
{
  private readonly logger = new Logger(SystemIdentityBootstrap.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly config: ConfigService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    const name = this.config.getOrThrow<string>('SYSTEM_USER_NAME');
    const email = this.config.getOrThrow<string>('SYSTEM_USER_EMAIL');

    const systemUser = await this.prisma.user.upsert({
      where: {
        email,
      },
      create: {
        name,
        email,
        role: 'SYSTEM',
        isActive: true,
      },
      update: {
        name,
        role: 'SYSTEM',
        isActive: true,
      },
    });

    const auditEventId = await this.audit.record({
      actorType: ActorType.SYSTEM,
      actorUserId: systemUser.id,
      action: AuditAction.SYNC,
      entityType: 'SystemIdentity',
      entityId: systemUser.id,
      source: 'api.bootstrap',
      status: AuditStatus.SUCCESS,
      afterData: {
        name: systemUser.name,
        email: systemUser.email ?? '',
        role: systemUser.role ?? '',
        isActive: systemUser.isActive,
      },
      metadata: {
        event: 'system-identity-ready',
        service: 'logintec-cargoops-api',
      },
    });

    this.logger.log(
      `System identity ready: ${systemUser.name} (${systemUser.id}), audit event ${auditEventId}`,
    );
  }
}
