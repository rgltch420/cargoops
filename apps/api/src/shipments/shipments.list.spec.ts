import {
  ShipmentDirection,
  ShipmentMode,
  ShipmentStatus,
} from '@logintec/database';
import { AuditService } from '../audit/audit.service';
import { RequestContextService } from '../common/request-context/request-context.service';
import { PrismaService } from '../infrastructure/database/prisma.service';
import { ShipmentsService } from './shipments.service';

describe('ShipmentsService list', () => {
  const count = jest.fn();
  const findMany = jest.fn();

  const transaction = jest.fn(
    async (
      operations: Promise<unknown>[],
    ) => Promise.all(operations),
  );

  const prisma = {
    shipment: {
      count,
      findMany,
    },
    $transaction: transaction,
  } as unknown as PrismaService;

  const audit =
    {} as AuditService;

  const requestContext =
    {} as RequestContextService;

  const service = new ShipmentsService(
    prisma,
    audit,
    requestContext,
  );

  const now = new Date(
    '2026-08-06T12:00:00.000Z',
  );

  const shipment = {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    reference: 'OPS-1001',
    customerReference: 'CLIENT-55',
    bitrixDealId: 100,
    direction: ShipmentDirection.IMPORT,
    mode: ShipmentMode.SEA,
    status: ShipmentStatus.BOOKED,
    origin: 'Shanghai, China',
    destination:
      'Buenaventura, Colombia',
    cargoDescription: null,
    packageCount: 10,
    grossWeightKg: 5000,
    volumeCbm: 20,
    bookingReference: 'BOOK-100',
    masterReference: 'MBL-100',
    houseReference: 'HBL-100',
    carrier: 'Maersk',
    etd: null,
    atd: null,
    eta: null,
    ata: null,
    latestEventAt: now,
    createdAt: now,
    updatedAt: now,
    _count: {
      events: 3,
    },
  };

  beforeEach(() => {
    jest.clearAllMocks();
    count.mockResolvedValue(1);
    findMany.mockResolvedValue([
      shipment,
    ]);
  });

  it('returns paginated shipments', async () => {
    const result = await service.list({
      page: 1,
      pageSize: 20,
    });

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        skip: 0,
        take: 20,
        include: {
          _count: {
            select: {
              events: true,
            },
          },
        },
      }),
    );

    expect(result.data[0]).toEqual(
      expect.objectContaining({
        reference: 'OPS-1001',
        eventCount: 3,
      }),
    );

    expect(result.pagination).toEqual({
      page: 1,
      pageSize: 20,
      total: 1,
      totalPages: 1,
      hasNextPage: false,
      hasPreviousPage: false,
    });
  });

  it('applies filters and search', async () => {
    await service.list({
      status: ShipmentStatus.BOOKED,
      mode: ShipmentMode.SEA,
      direction:
        ShipmentDirection.IMPORT,
      search: 'MBL-100',
      page: 2,
      pageSize: 10,
    });

    expect(count).toHaveBeenCalledWith({
      where: expect.objectContaining({
        status: ShipmentStatus.BOOKED,
        mode: ShipmentMode.SEA,
        direction:
          ShipmentDirection.IMPORT,
        OR: expect.any(Array),
      }),
    });

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        skip: 10,
        take: 10,
      }),
    );
  });

  it('returns empty pagination safely', async () => {
    count.mockResolvedValue(0);
    findMany.mockResolvedValue([]);

    const result = await service.list({
      page: 1,
      pageSize: 20,
    });

    expect(result.data).toEqual([]);
    expect(
      result.pagination.totalPages,
    ).toBe(0);
    expect(
      result.pagination.hasNextPage,
    ).toBe(false);
  });
});
