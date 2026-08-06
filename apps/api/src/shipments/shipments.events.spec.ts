import {
  ConflictException,
} from '@nestjs/common';
import {
  ActorType,
  AuditAction,
  ShipmentDirection,
  ShipmentEventType,
  ShipmentMode,
  ShipmentStatus,
} from '@logintec/database';
import { AuditService } from '../audit/audit.service';
import { RequestContextService } from '../common/request-context/request-context.service';
import { PrismaService } from '../infrastructure/database/prisma.service';
import { ShipmentsService } from './shipments.service';

describe('ShipmentsService events', () => {
  const correlationId =
    '99999999-9999-4999-8999-999999999999';

  const findUnique = jest.fn();
  const update = jest.fn();
  const createEvent = jest.fn();
  const recordSafely = jest.fn();

  const transactionClient = {
    shipment: {
      findUnique,
      update,
    },
    shipmentEvent: {
      create: createEvent,
    },
  };

  const transaction = jest.fn();

  const prisma = {
    $transaction: transaction,
  } as unknown as PrismaService;

  const audit = {
    recordSafely,
  } as unknown as AuditService;

  const requestContext = {
    getCorrelationId: jest.fn(
      () => correlationId,
    ),
  } as unknown as RequestContextService;

  const service = new ShipmentsService(
    prisma,
    audit,
    requestContext,
  );

  const eventAt = new Date(
    '2026-08-04T16:30:00.000Z',
  );

  const baseShipment = {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    reference: 'OPS-1001',
    customerReference: null,
    bitrixDealId: null,
    direction: ShipmentDirection.IMPORT,
    mode: ShipmentMode.SEA,
    status: ShipmentStatus.DRAFT,
    origin: 'Shanghai, China',
    destination:
      'Buenaventura, Colombia',
    cargoDescription: null,
    packageCount: null,
    grossWeightKg: null,
    volumeCbm: null,
    bookingReference: null,
    masterReference: null,
    houseReference: null,
    carrier: null,
    etd: null,
    atd: null,
    eta: null,
    ata: null,
    latestEventAt: eventAt,
    createdAt: eventAt,
    updatedAt: eventAt,
  };

  beforeEach(() => {
    jest.clearAllMocks();

    transaction.mockImplementation(
      async (callback) =>
        callback(transactionClient),
    );

    findUnique.mockResolvedValue(
      baseShipment,
    );

    createEvent.mockResolvedValue({
      id: 20n,
    });

    update.mockResolvedValue({
      ...baseShipment,
      status: ShipmentStatus.BOOKED,
      events: [
        {
          id: 20n,
          shipmentId: baseShipment.id,
          type:
            ShipmentEventType.STATUS_CHANGED,
          status: ShipmentStatus.BOOKED,
          title: 'Booking confirmed',
          description: null,
          source: 'api.shipments',
          externalEventId: null,
          eventAt,
          receivedAt: eventAt,
          correlationId,
          actorUserId: null,
          metadata: null,
        },
      ],
    });

    recordSafely.mockResolvedValue('100');
  });

  it('changes shipment status and creates an event', async () => {
    const result = await service.addEvent(
      'ops-1001',
      {
        type:
          ShipmentEventType.STATUS_CHANGED,
        status: ShipmentStatus.BOOKED,
        title: 'Booking confirmed',
        eventAt,
      },
    );

    expect(createEvent).toHaveBeenCalledWith({
      data: expect.objectContaining({
        shipmentId: baseShipment.id,
        type:
          ShipmentEventType.STATUS_CHANGED,
        status: ShipmentStatus.BOOKED,
        correlationId,
      }),
    });

    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: ShipmentStatus.BOOKED,
        }),
      }),
    );

    expect(recordSafely).toHaveBeenCalledWith(
      expect.objectContaining({
        actorType: ActorType.SYSTEM,
        action: AuditAction.UPDATE,
        entityType: 'Shipment',
      }),
    );

    expect(result.status).toBe(
      ShipmentStatus.BOOKED,
    );

    expect(result.events[0].id).toBe(
      '20',
    );
  });

  it('rejects invalid status transitions', async () => {
    findUnique.mockResolvedValue({
      ...baseShipment,
      status: ShipmentStatus.DELIVERED,
    });

    await expect(
      service.addEvent('OPS-1001', {
        type:
          ShipmentEventType.STATUS_CHANGED,
        status:
          ShipmentStatus.IN_TRANSIT,
        title: 'Invalid transition',
      }),
    ).rejects.toBeInstanceOf(
      ConflictException,
    );

    expect(createEvent).not.toHaveBeenCalled();
  });

  it('creates an operational note without changing status', async () => {
    update.mockResolvedValue({
      ...baseShipment,
      events: [
        {
          id: 21n,
          shipmentId: baseShipment.id,
          type: ShipmentEventType.NOTE,
          status: null,
          title: 'Documents pending',
          description: null,
          source: 'api.shipments',
          externalEventId: null,
          eventAt,
          receivedAt: eventAt,
          correlationId,
          actorUserId: null,
          metadata: null,
        },
      ],
    });

    createEvent.mockResolvedValue({
      id: 21n,
    });

    const result = await service.addEvent(
      'OPS-1001',
      {
        type: ShipmentEventType.NOTE,
        title: 'Documents pending',
        eventAt,
      },
    );

    const updateArguments =
      update.mock.calls[0][0];

    expect(
      updateArguments.data,
    ).not.toHaveProperty('status');

    expect(recordSafely).toHaveBeenCalledWith(
      expect.objectContaining({
        action: AuditAction.CREATE,
        entityType: 'ShipmentEvent',
      }),
    );

    expect(result.status).toBe(
      ShipmentStatus.DRAFT,
    );
  });

  it('rejects duplicated external events', async () => {
    createEvent.mockRejectedValue({
      code: 'P2002',
    });

    await expect(
      service.addEvent('OPS-1001', {
        type:
          ShipmentEventType.TRACKING_UPDATE,
        title: 'Container loaded',
        source: 'carrier.maersk',
        externalEventId: 'EVENT-123',
      }),
    ).rejects.toBeInstanceOf(
      ConflictException,
    );
  });
});
