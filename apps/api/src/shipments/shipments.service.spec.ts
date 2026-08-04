import {
  ConflictException,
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

describe('ShipmentsService', () => {
  const correlationId =
    '66666666-6666-4666-8666-666666666666';

  const create = jest.fn();
  const findUnique = jest.fn();
  const recordSafely = jest.fn();

  const prisma = {
    shipment: {
      create,
      findUnique,
    },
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

  const now = new Date(
    '2026-08-04T15:00:00.000Z',
  );

  const shipment = {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    reference: 'TEST-1191',
    customerReference: null,
    bitrixDealId: null,
    direction: ShipmentDirection.IMPORT,
    mode: ShipmentMode.SEA,
    status: ShipmentStatus.DRAFT,
    origin: 'Istanbul, Türkiye',
    destination:
      'Buenaventura, Colombia',
    cargoDescription: 'Dry hides',
    packageCount: 1950,
    grossWeightKg: 55740,
    volumeCbm: null,
    bookingReference: null,
    masterReference:
      'HLCULI3260712158',
    houseReference: null,
    carrier: 'Hapag-Lloyd',
    etd: null,
    atd: null,
    eta: null,
    ata: null,
    latestEventAt: now,
    createdAt: now,
    updatedAt: now,
    events: [
      {
        id: 10n,
        shipmentId:
          'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        type: ShipmentEventType.CREATED,
        status: ShipmentStatus.DRAFT,
        title: 'Shipment created',
        description:
          'Shipment TEST-1191 was created',
        source: 'api.shipments',
        externalEventId: null,
        eventAt: now,
        receivedAt: now,
        correlationId,
        actorUserId: null,
        metadata: null,
      },
    ],
  };

  beforeEach(() => {
    jest.clearAllMocks();
    create.mockResolvedValue(shipment);
    findUnique.mockResolvedValue(shipment);
    recordSafely.mockResolvedValue('100');
  });

  it('creates a shipment and initial event', async () => {
    const result = await service.create({
      reference: 'test-1191',
      direction: ShipmentDirection.IMPORT,
      mode: ShipmentMode.SEA,
      origin: 'Istanbul, Türkiye',
      destination:
        'Buenaventura, Colombia',
      cargoDescription: 'Dry hides',
      packageCount: 1950,
      grossWeightKg: 55740,
      masterReference:
        'HLCULI3260712158',
      carrier: 'Hapag-Lloyd',
    });

    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          reference: 'TEST-1191',
          status: ShipmentStatus.DRAFT,
          events: {
            create: expect.objectContaining({
              type: ShipmentEventType.CREATED,
              correlationId,
            }),
          },
        }),
      }),
    );

    expect(recordSafely).toHaveBeenCalledWith(
      expect.objectContaining({
        actorType: ActorType.SYSTEM,
        action: AuditAction.CREATE,
        entityType: 'Shipment',
        entityId: shipment.id,
      }),
    );

    expect(result.events[0].id).toBe('10');
  });

  it('rejects duplicate references', async () => {
    create.mockRejectedValue({
      code: 'P2002',
    });

    await expect(
      service.create({
        reference: 'TEST-1191',
        direction:
          ShipmentDirection.IMPORT,
        mode: ShipmentMode.SEA,
        origin: 'Istanbul',
        destination: 'Buenaventura',
      }),
    ).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('finds a shipment using a normalized reference', async () => {
    const result =
      await service.findByReference(
        'test-1191',
      );

    expect(findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          reference: 'TEST-1191',
        },
      }),
    );

    expect(result.reference).toBe(
      'TEST-1191',
    );
    expect(result.events[0].id).toBe('10');
  });

  it('throws when the shipment does not exist', async () => {
    findUnique.mockResolvedValue(null);

    await expect(
      service.findByReference(
        'UNKNOWN-1',
      ),
    ).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
