import type {
  ActorType,
  AuditAction,
  AuditStatus,
  Prisma,
} from '@logintec/database';

export interface RecordAuditEventInput {
  correlationId?: string;
  actorType: ActorType;
  actorUserId?: string;
  action: AuditAction;
  entityType: string;
  entityId?: string;
  source: string;
  status?: AuditStatus;
  beforeData?: Prisma.InputJsonValue;
  afterData?: Prisma.InputJsonValue;
  metadata?: Prisma.InputJsonValue;
  errorMessage?: string;
}
