import {
  ActorType,
  AuditAction,
  AuditStatus,
} from '@logintec/database';
import { RequestContextService } from '../common/request-context/request-context.service';
import { PrismaService } from '../infrastructure/database/prisma.service';
import { AuditService } from './audit.service';

describe('AuditService', () => {
  const requestCorrelationId =
    '11111111-1111-4111-8111-111111111111';

  const create = jest.fn();

  const prisma = {
    auditEvent: {
      create,
    },
  } as unknown as PrismaService;

  const requestContext = {
    getCorrelationId: jest.fn(
      () => requestCorrelationId,
    ),
  } as unknown as RequestContextService;

  const service = new AuditService(
    prisma,
    requestContext,
  );

  beforeEach(() => {
    jest.clearAllMocks();

    create.mockResolvedValue({
      id: 25n,
      correlationId: requestCorrelationId,
      actorType: ActorType.SYSTEM,
      action: AuditAction.SYNC,
      entityType: 'Shipment',
      status: AuditStatus.SUCCESS,
    });
  });

  it('uses the current request correlation ID', async () => {
    const eventId = await service.record({
      actorType: ActorType.SYSTEM,
      action: AuditAction.SYNC,
      entityType: 'Shipment',
      entityId: '1191',
      source: 'test',
    });

    expect(eventId).toBe('25');

    expect(create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        correlationId: requestCorrelationId,
        entityId: '1191',
      }),
    });
  });

  it('allows an explicit correlation ID', async () => {
    const explicitCorrelationId =
      '22222222-2222-4222-8222-222222222222';

    await service.record({
      correlationId: explicitCorrelationId,
      actorType: ActorType.SYSTEM,
      action: AuditAction.SYNC,
      entityType: 'Shipment',
      source: 'test',
    });

    expect(create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        correlationId: explicitCorrelationId,
      }),
    });
  });
});
