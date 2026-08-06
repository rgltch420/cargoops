import {
  ShipmentDirection,
  ShipmentMode,
  ShipmentStatus,
} from '@logintec/database';
import { AuditService } from '../audit/audit.service';
import { RequestContextService } from '../common/request-context/request-context.service';
import { PrismaService } from '../infrastructure/database/prisma.service';
import { ShipmentsService } from './shipments.service';

describe('ShipmentsService summary', () => {
  const groupBy = jest.fn();
  const count = jest.fn();
  const findMany = jest.fn();

  const transaction = jest.fn(
    async (
      operations: Promise<unknown>[],
    ) => Promise.all(operations),
  );

  const prisma = {
    shipment: {
      groupBy,
      count,
      findMany,
    },
    $transaction: transaction,
  } as unknown as PrismaService;

  const service = new ShipmentsService(
    prisma,
    {} as AuditService,
    {} as RequestContextService,
  );

  const now = new Date(
    '2026-08-06T15:00:00.000Z',
  );

  const overdueShipment = {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    reference: 'OVERDUE-001',
    status: ShipmentStatus.IN_TRANSIT,
    mode: ShipmentMode.SEA,
    direction:
      ShipmentDirection.IMPORT,
    origin: 'Shanghai, China',
    destination:
      'Buenaventura, Colombia',
    carrier: 'Maersk',
    eta: new Date(
      '2026-08-05T15:00:00.000Z',
    ),
    ata: null,
    latestEventAt: new Date(
      '2026-08-05T10:00:00.000Z',
    ),
    createdAt: new Date(
      '2026-08-01T10:00:00.000Z',
    ),
  };

  const staleShipment = {
    ...overdueShipment,
    id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    reference: 'STALE-001',
    eta: new Date(
      '2026-08-20T15:00:00.000Z',
    ),
    latestEventAt: new Date(
      '2026-07-20T15:00:00.000Z',
    ),
  };

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(now);
    jest.clearAllMocks();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  function mockSummaryData() {
    groupBy
      .mockResolvedValueOnce([
        {
          status: ShipmentStatus.DRAFT,
          _count: {
            _all: 2,
          },
        },
        {
          status: ShipmentStatus.ON_HOLD,
          _count: {
            _all: 1,
          },
        },
        {
          status: ShipmentStatus.DELIVERED,
          _count: {
            _all: 1,
          },
        },
        {
          status: ShipmentStatus.CANCELLED,
          _count: {
            _all: 1,
          },
        },
      ])
      .mockResolvedValueOnce([
        {
          mode: ShipmentMode.SEA,
          _count: {
            _all: 3,
          },
        },
        {
          mode: ShipmentMode.AIR,
          _count: {
            _all: 2,
          },
        },
      ])
      .mockResolvedValueOnce([
        {
          direction:
            ShipmentDirection.IMPORT,
          _count: {
            _all: 4,
          },
        },
        {
          direction:
            ShipmentDirection.EXPORT,
          _count: {
            _all: 1,
          },
        },
      ]);

    count
      .mockResolvedValueOnce(2)
      .mockResolvedValueOnce(1);

    findMany
      .mockResolvedValueOnce([
        overdueShipment,
      ])
      .mockResolvedValueOnce([
        staleShipment,
      ]);
  }

  it('returns totals, breakdowns and alerts', async () => {
    mockSummaryData();

    const result = await service.summary({
      staleAfterDays: 7,
      alertLimit: 10,
    });

    expect(result.generatedAt).toBe(
      '2026-08-06T15:00:00.000Z',
    );

    expect(result.totals).toEqual({
      total: 5,
      active: 3,
      delivered: 1,
      cancelled: 1,
      onHold: 1,
      overdueEta: 2,
      stale: 1,
    });

    expect(
      result.breakdown.byStatus,
    ).toContainEqual({
      status: ShipmentStatus.BOOKED,
      count: 0,
    });

    expect(
      result.breakdown.byMode,
    ).toContainEqual({
      mode: ShipmentMode.SEA,
      count: 3,
    });

    expect(
      result.alerts.overdueEta,
    ).toEqual([
      overdueShipment,
    ]);

    expect(
      result.alerts.stale,
    ).toEqual([
      staleShipment,
    ]);
  });

  it('excludes terminal shipments from operational alerts', async () => {
    mockSummaryData();

    await service.summary({
      staleAfterDays: 7,
      alertLimit: 10,
    });

    expect(count).toHaveBeenNthCalledWith(
      1,
      {
        where: {
          status: {
            notIn: [
              ShipmentStatus.DELIVERED,
              ShipmentStatus.CANCELLED,
            ],
          },
          eta: {
            lt: now,
          },
          ata: null,
        },
      },
    );

    expect(count).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        where: expect.objectContaining({
          status: {
            notIn: [
              ShipmentStatus.DELIVERED,
              ShipmentStatus.CANCELLED,
            ],
          },
        }),
      }),
    );
  });

  it('uses custom thresholds and alert limits', async () => {
    mockSummaryData();

    const result = await service.summary({
      staleAfterDays: 14,
      alertLimit: 5,
    });

    expect(
      result.thresholds,
    ).toEqual({
      staleAfterDays: 14,
      staleBefore:
        '2026-07-23T15:00:00.000Z',
      alertLimit: 5,
    });

    expect(findMany).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        take: 5,
      }),
    );

    expect(findMany).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        take: 5,
      }),
    );
  });

  it('returns zero-filled results when there are no shipments', async () => {
    groupBy
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);

    count
      .mockResolvedValueOnce(0)
      .mockResolvedValueOnce(0);

    findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);

    const result = await service.summary({
      staleAfterDays: 7,
      alertLimit: 10,
    });

    expect(result.totals).toEqual({
      total: 0,
      active: 0,
      delivered: 0,
      cancelled: 0,
      onHold: 0,
      overdueEta: 0,
      stale: 0,
    });

    expect(
      result.breakdown.byStatus,
    ).toContainEqual({
      status: ShipmentStatus.DRAFT,
      count: 0,
    });

    expect(result.alerts).toEqual({
      overdueEta: [],
      stale: [],
    });
  });
});
