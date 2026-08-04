import { Injectable, Logger } from '@nestjs/common';
import { AuditStatus } from '@logintec/database';
import { PrismaService } from '../infrastructure/database/prisma.service';
import type { RecordAuditEventInput } from './audit.types';

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly prisma: PrismaService) {}

  async record(input: RecordAuditEventInput): Promise<string> {
    const event = await this.prisma.auditEvent.create({
      data: {
        correlationId: input.correlationId,
        actorType: input.actorType,
        actorUserId: input.actorUserId,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId,
        source: input.source,
        status: input.status ?? AuditStatus.SUCCESS,
        beforeData: input.beforeData,
        afterData: input.afterData,
        metadata: input.metadata,
        errorMessage: input.errorMessage,
      },
    });

    const eventId = event.id.toString();

    this.logger.debug(
      `Audit event ${eventId}: ${event.action} ${event.entityType}`,
    );

    return eventId;
  }
}
