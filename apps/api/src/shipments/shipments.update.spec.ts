import {
  NotFoundException,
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

describe('ShipmentsService update', () => {
  const findUnique = jest.fn();
  const updateShipment = jest.fn();
  const transaction = jest.fn();
  const recordSafely = jest.fn();

  const transactionClient = {
    shipment: {
      findUnique,
      update: updateShipment,
    },
  };

  const prisma = {
    $transaction: transaction,
  } as unknown as PrismaService;

  const audit = {
    recordSafely,
  } as unknown as AuditService;

  const requestContext =
    {} as RequestContextService;

  const service = new ShipmentsService(
    prisma,
    audit,
    requestContext,
  );

  const createdAt = new Date(
    '2026-08-06T12:00:00.000Z',
  );

  const baseShipment = {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    reference: 'OPS-2001',
    customerReference: null,
    bitrixDealId: null,
    direction: ShipmentDirection.IMPORT,
    mode: ShipmentMode.SEA,
    status: ShipmentStatus.DRAFT,
    origin: 'Shanghai, China',
    destination:
      'Buenaventura, Colombia',
    cargoDescription: null,
    packageCount: 10,
    grossWeightKg: 5000,
    volumeCbm: 20,
    bookingReference: 'OLD-BOOKING',
    masterReference: 'OLD-MBL',
    houseReference: 'OLD-HBL',
    carrier: 'Old Carrier',
    etd: null,
    atd: null,
    eta: null,
    ata: null,
    latestEventAt: createdAt,
    createdAt,
    updatedAt: createdAt,
    events: [
      {
        id: 1n,
        shipmentId:
          'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        type: ShipmentEventType.CREATED,
        status: ShipmentStatus.DRAFT,
        title: 'Shipment created',
        description: null,
        source: 'api.shipments',
        externalEventId: null,
        eventAt: createdAt,
        receivedAt: createdAt,
        correlationId: null,
        actorUserId: null,
        metadata: null,
      },
    ],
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

    recordSafely.mockResolvedValue('100');
  });

  it('updates mutable shipment fields and records audit data', async () => {
    const eta = new Date(
      '2026-08-20T15:00:00.000Z',
    );

    updateShipment.mockResolvedValue({
      ...baseShipment,
      grossWeightKg: 5200,
      carrier: 'Maersk',
      eta,
    });

    const result = await service.update(
      'ops-2001',
      {
        grossWeightKg: 5200,
        carrier: 'Maersk',
        eta,
      },
    );

    expect(updateShipment).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: baseShipment.id,
        },
        data: {
          grossWeightKg: 5200,
          carrier: 'Maersk',
          eta,
        },
      }),
    );

    expect(recordSafely).toHaveBeenCalledWith(
      expect.objectContaining({
        actorType: ActorType.SYSTEM,
        action: AuditAction.UPDATE,
        entityType: 'Shipment',
        entityId: baseShipment.id,
        beforeData: {
          grossWeightKg: 5000,
          carrier: 'Old Carrier',
          eta: null,
        },
        afterData: {
          grossWeightKg: 5200,
          carrier: 'Maersk',
          eta:
            '2026-08-20T15:00:00.000Z',
        },
        metadata: {
          event: 'shipment-updated',
          fieldsChanged: [
            'grossWeightKg',
            'carrier',
            'eta',
          ],
        },
      }),
    );

    expect(result.carrier).toBe('Maersk');
    expect(result.status).toBe(
      ShipmentStatus.DRAFT,
    );
    expect(result.events[0].id).toBe('1');
  });

  it('returns the shipment without auditing a no-op update', async () => {
    const result = await service.update(
      'OPS-2001',
      {
        carrier: 'Old Carrier',
      },
    );

    expect(updateShipment).not.toHaveBeenCalled();
    expect(recordSafely).not.toHaveBeenCalled();
    expect(result.carrier).toBe(
      'Old Carrier',
    );
  });

  it('rejects updates for missing shipments', async () => {
    findUnique.mockResolvedValue(null);

    await expect(
      service.update('OPS-404', {
        carrier: 'Maersk',
      }),
    ).rejects.toBeInstanceOf(
      NotFoundException,
    );

    expect(updateShipment).not.toHaveBeenCalled();
    expect(recordSafely).not.toHaveBeenCalled();
  });
});
