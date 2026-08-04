import { Injectable, Logger } from '@nestjs/common';
import { AuditStatus } from '@logintec/database';
import { RequestContextService } from '../common/request-context/request-context.service';
import { PrismaService } from '../infrastructure/database/prisma.service';
import type { RecordAuditEventInput } from './audit.types';

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly requestContext: RequestContextService,
  ) {}

  async record(input: RecordAuditEventInput): Promise<string> {
    const correlationId =
      input.correlationId ??
      this.requestContext.getCorrelationId();

    const event = await this.prisma.auditEvent.create({
      data: {
        correlationId,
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
      `Audit event ${eventId}: ${event.action} ${event.entityType} correlationId=${event.correlationId}`,
    );

    return eventId;
  }

  async recordSafely(
    input: RecordAuditEventInput,
  ): Promise<string | undefined> {
    try {
      return await this.record(input);
    } catch (error: unknown) {
      const message =
        error instanceof Error
          ? error.message
          : 'Unknown audit persistence error';

      const correlationId =
        input.correlationId ??
        this.requestContext.getCorrelationId() ??
        'unavailable';

      this.logger.error(
        `Failed to persist audit event correlationId=${correlationId}: ${message}`,
      );

      return undefined;
    }
  }
}
