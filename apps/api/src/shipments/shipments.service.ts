import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ActorType,
  AuditAction,
  Prisma,
  ShipmentDirection,
  ShipmentEventType,
  ShipmentMode,
  ShipmentStatus,
} from '@logintec/database';
import { AuditService } from '../audit/audit.service';
import { RequestContextService } from '../common/request-context/request-context.service';
import { PrismaService } from '../infrastructure/database/prisma.service';
import type { CreateShipmentEventInput } from './create-shipment-event.input';
import type { CreateShipmentInput } from './create-shipment.input';
import type { ListShipmentsQuery } from './list-shipments.query';
import type { ShipmentSummaryQuery } from './shipment-summary.query';
import type { UpdateShipmentInput } from './update-shipment.input';

type ShipmentWithEvents =
  Prisma.ShipmentGetPayload<{
    include: {
      events: {
        orderBy: {
          eventAt: 'desc';
        };
      };
    };
  }>;

type ShipmentListItem =
  Prisma.ShipmentGetPayload<{
    include: {
      _count: {
        select: {
          events: true;
        };
      };
    };
  }>;

type MutableShipmentField =
  keyof UpdateShipmentInput;

const MUTABLE_SHIPMENT_FIELDS = [
  'customerReference',
  'bitrixDealId',
  'direction',
  'mode',
  'origin',
  'destination',
  'cargoDescription',
  'packageCount',
  'grossWeightKg',
  'volumeCbm',
  'bookingReference',
  'masterReference',
  'houseReference',
  'carrier',
  'etd',
  'atd',
  'eta',
  'ata',
] as const satisfies readonly MutableShipmentField[];

const TERMINAL_SHIPMENT_STATUSES = [
  ShipmentStatus.DELIVERED,
  ShipmentStatus.CANCELLED,
] as const;

const SUMMARY_ALERT_SELECT = {
  id: true,
  reference: true,
  status: true,
  mode: true,
  direction: true,
  origin: true,
  destination: true,
  carrier: true,
  eta: true,
  ata: true,
  latestEventAt: true,
  createdAt: true,
} as const;

const MILLISECONDS_PER_DAY =
  24 * 60 * 60 * 1_000;

const ALLOWED_STATUS_TRANSITIONS: Record<
  ShipmentStatus,
  readonly ShipmentStatus[]
> = {
  [ShipmentStatus.DRAFT]: [
    ShipmentStatus.PENDING_BOOKING,
    ShipmentStatus.BOOKED,
    ShipmentStatus.ORIGIN_HANDLING,
    ShipmentStatus.IN_TRANSIT,
    ShipmentStatus.ARRIVED,
    ShipmentStatus.CUSTOMS_CLEARANCE,
    ShipmentStatus.RELEASED,
    ShipmentStatus.ON_HOLD,
    ShipmentStatus.CANCELLED,
  ],

  [ShipmentStatus.PENDING_BOOKING]: [
    ShipmentStatus.BOOKED,
    ShipmentStatus.ON_HOLD,
    ShipmentStatus.CANCELLED,
  ],

  [ShipmentStatus.BOOKED]: [
    ShipmentStatus.ORIGIN_HANDLING,
    ShipmentStatus.IN_TRANSIT,
    ShipmentStatus.ON_HOLD,
    ShipmentStatus.CANCELLED,
  ],

  [ShipmentStatus.ORIGIN_HANDLING]: [
    ShipmentStatus.IN_TRANSIT,
    ShipmentStatus.ON_HOLD,
    ShipmentStatus.CANCELLED,
  ],

  [ShipmentStatus.IN_TRANSIT]: [
    ShipmentStatus.ARRIVED,
    ShipmentStatus.ON_HOLD,
  ],

  [ShipmentStatus.ARRIVED]: [
    ShipmentStatus.CUSTOMS_CLEARANCE,
    ShipmentStatus.RELEASED,
    ShipmentStatus.ON_HOLD,
  ],

  [ShipmentStatus.CUSTOMS_CLEARANCE]: [
    ShipmentStatus.RELEASED,
    ShipmentStatus.ON_HOLD,
  ],

  [ShipmentStatus.RELEASED]: [
    ShipmentStatus.DELIVERED,
    ShipmentStatus.ON_HOLD,
  ],

  [ShipmentStatus.ON_HOLD]: [
    ShipmentStatus.PENDING_BOOKING,
    ShipmentStatus.BOOKED,
    ShipmentStatus.ORIGIN_HANDLING,
    ShipmentStatus.IN_TRANSIT,
    ShipmentStatus.ARRIVED,
    ShipmentStatus.CUSTOMS_CLEARANCE,
    ShipmentStatus.RELEASED,
    ShipmentStatus.CANCELLED,
  ],

  [ShipmentStatus.DELIVERED]: [],

  [ShipmentStatus.CANCELLED]: [],
};

@Injectable()
export class ShipmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly requestContext: RequestContextService,
  ) {}

  async create(
    input: CreateShipmentInput,
  ) {
    const reference =
      this.normalizeReference(input.reference);

    const now = new Date();
    const correlationId =
      this.requestContext.getCorrelationId();

    let shipment: ShipmentWithEvents;

    try {
      shipment = await this.prisma.shipment.create({
        data: {
          reference,
          customerReference:
            input.customerReference,
          bitrixDealId: input.bitrixDealId,
          direction: input.direction,
          mode: input.mode,
          status: ShipmentStatus.DRAFT,
          origin: input.origin,
          destination: input.destination,
          cargoDescription:
            input.cargoDescription,
          packageCount: input.packageCount,
          grossWeightKg:
            input.grossWeightKg,
          volumeCbm: input.volumeCbm,
          bookingReference:
            input.bookingReference,
          masterReference:
            input.masterReference,
          houseReference:
            input.houseReference,
          carrier: input.carrier,
          etd: input.etd,
          atd: input.atd,
          eta: input.eta,
          ata: input.ata,
          latestEventAt: now,
          events: {
            create: {
              type: ShipmentEventType.CREATED,
              status: ShipmentStatus.DRAFT,
              title: 'Shipment created',
              description:
                `Shipment ${reference} was created`,
              source: 'api.shipments',
              eventAt: now,
              correlationId,
              metadata: {
                direction: input.direction,
                mode: input.mode,
                origin: input.origin,
                destination:
                  input.destination,
              },
            },
          },
        },
        include: {
          events: {
            orderBy: {
              eventAt: 'desc',
            },
          },
        },
      });
    } catch (error: unknown) {
      if (this.isUniqueConstraintError(error)) {
        throw new ConflictException(
          `Shipment reference ${reference} already exists`,
        );
      }

      throw error;
    }

    await this.audit.recordSafely({
      actorType: ActorType.SYSTEM,
      action: AuditAction.CREATE,
      entityType: 'Shipment',
      entityId: shipment.id,
      source: 'api.shipments',
      afterData: {
        id: shipment.id,
        reference: shipment.reference,
        direction: shipment.direction,
        mode: shipment.mode,
        status: shipment.status,
        origin: shipment.origin,
        destination:
          shipment.destination,
      },
      metadata: {
        event: 'shipment-created',
      },
    });

    return this.toResponse(shipment);
  }

  async addEvent(
    reference: string,
    input: CreateShipmentEventInput,
  ) {
    const normalizedReference =
      this.normalizeReference(reference);

    if (
      input.type ===
      ShipmentEventType.CREATED
    ) {
      throw new BadRequestException(
        'CREATED events can only be generated when a shipment is created',
      );
    }

    const correlationId =
      this.requestContext.getCorrelationId();

    const eventAt =
      input.eventAt ?? new Date();

    const source =
      input.source ?? 'api.shipments';

    const nextStatus =
      input.type ===
      ShipmentEventType.STATUS_CHANGED
        ? input.status
        : undefined;

    let result: {
      previousStatus: ShipmentStatus;
      shipment: ShipmentWithEvents;
      eventId: bigint;
    };

    try {
      result = await this.prisma.$transaction(
        async (transaction) => {
          const existing =
            await transaction.shipment.findUnique({
              where: {
                reference:
                  normalizedReference,
              },
            });

          if (!existing) {
            throw new NotFoundException(
              `Shipment ${normalizedReference} was not found`,
            );
          }

          if (
            input.type ===
            ShipmentEventType.STATUS_CHANGED
          ) {
            if (!nextStatus) {
              throw new BadRequestException(
                'status is required for STATUS_CHANGED events',
              );
            }

            this.assertStatusTransition(
              existing.status,
              nextStatus,
            );
          }

          const event =
            await transaction.shipmentEvent.create({
              data: {
                shipmentId: existing.id,
                type: input.type,
                status: nextStatus,
                title: input.title,
                description:
                  input.description,
                source,
                externalEventId:
                  input.externalEventId,
                eventAt,
                correlationId,
                metadata:
                  input.metadata as
                    | Prisma.InputJsonValue
                    | undefined,
              },
            });

          const latestEventAt =
            !existing.latestEventAt ||
            eventAt > existing.latestEventAt
              ? eventAt
              : existing.latestEventAt;

          const shipment =
            await transaction.shipment.update({
              where: {
                id: existing.id,
              },
              data: {
                latestEventAt,
                ...(nextStatus
                  ? {
                      status: nextStatus,
                    }
                  : {}),
              },
              include: {
                events: {
                  orderBy: {
                    eventAt: 'desc',
                  },
                },
              },
            });

          return {
            previousStatus:
              existing.status,
            shipment,
            eventId: event.id,
          };
        },
      );
    } catch (error: unknown) {
      if (this.isUniqueConstraintError(error)) {
        throw new ConflictException(
          `Event ${source}/${input.externalEventId ?? 'unknown'} already exists`,
        );
      }

      throw error;
    }

    if (nextStatus) {
      await this.audit.recordSafely({
        actorType: ActorType.SYSTEM,
        action: AuditAction.UPDATE,
        entityType: 'Shipment',
        entityId: result.shipment.id,
        source: 'api.shipments',
        beforeData: {
          status: result.previousStatus,
        },
        afterData: {
          status: result.shipment.status,
        },
        metadata: {
          event:
            'shipment-status-changed',
          shipmentEventId:
            result.eventId.toString(),
        },
      });
    } else {
      await this.audit.recordSafely({
        actorType: ActorType.SYSTEM,
        action: AuditAction.CREATE,
        entityType: 'ShipmentEvent',
        entityId:
          result.eventId.toString(),
        source: 'api.shipments',
        afterData: {
          shipmentId:
            result.shipment.id,
          reference:
            result.shipment.reference,
          type: input.type,
          title: input.title,
          eventAt:
            eventAt.toISOString(),
        },
        metadata: {
          event:
            'shipment-event-created',
        },
      });
    }

    return this.toResponse(
      result.shipment,
    );
  }

  async update(
    reference: string,
    input: UpdateShipmentInput,
  ) {
    const normalizedReference =
      this.normalizeReference(reference);

    const result =
      await this.prisma.$transaction(
        async (transaction) => {
          const existing =
            await transaction.shipment.findUnique({
              where: {
                reference:
                  normalizedReference,
              },
              include: {
                events: {
                  orderBy: {
                    eventAt: 'desc',
                  },
                },
              },
            });

          if (!existing) {
            throw new NotFoundException(
              `Shipment ${normalizedReference} was not found`,
            );
          }

          const changedFields =
            this.getChangedShipmentFields(
              existing,
              input,
            );

          if (changedFields.length === 0) {
            return {
              before: existing,
              shipment: existing,
              changedFields,
            };
          }

          const shipment =
            await transaction.shipment.update({
              where: {
                id: existing.id,
              },
              data:
                this.buildShipmentUpdateData(
                  input,
                  changedFields,
                ),
              include: {
                events: {
                  orderBy: {
                    eventAt: 'desc',
                  },
                },
              },
            });

          return {
            before: existing,
            shipment,
            changedFields,
          };
        },
      );

    if (result.changedFields.length === 0) {
      return this.toResponse(
        result.shipment,
      );
    }

    await this.audit.recordSafely({
      actorType: ActorType.SYSTEM,
      action: AuditAction.UPDATE,
      entityType: 'Shipment',
      entityId: result.shipment.id,
      source: 'api.shipments',
      beforeData:
        this.toShipmentAuditSnapshot(
          result.before,
          result.changedFields,
        ),
      afterData:
        this.toShipmentAuditSnapshot(
          result.shipment,
          result.changedFields,
        ),
      metadata: {
        event: 'shipment-updated',
        fieldsChanged:
          result.changedFields,
      },
    });

    return this.toResponse(
      result.shipment,
    );
  }

  async list(
    query: ListShipmentsQuery,
  ) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const search = query.search?.trim();

    const where: Prisma.ShipmentWhereInput = {
      ...(query.status
        ? {
            status: query.status,
          }
        : {}),

      ...(query.mode
        ? {
            mode: query.mode,
          }
        : {}),

      ...(query.direction
        ? {
            direction: query.direction,
          }
        : {}),

      ...(search
        ? {
            OR: [
              {
                reference: {
                  contains: search,
                  mode: 'insensitive',
                },
              },
              {
                customerReference: {
                  contains: search,
                  mode: 'insensitive',
                },
              },
              {
                bookingReference: {
                  contains: search,
                  mode: 'insensitive',
                },
              },
              {
                masterReference: {
                  contains: search,
                  mode: 'insensitive',
                },
              },
              {
                houseReference: {
                  contains: search,
                  mode: 'insensitive',
                },
              },
              {
                carrier: {
                  contains: search,
                  mode: 'insensitive',
                },
              },
              {
                origin: {
                  contains: search,
                  mode: 'insensitive',
                },
              },
              {
                destination: {
                  contains: search,
                  mode: 'insensitive',
                },
              },
            ],
          }
        : {}),
    };

    const [total, shipments] =
      await this.prisma.$transaction([
        this.prisma.shipment.count({
          where,
        }),

        this.prisma.shipment.findMany({
          where,
          skip: (page - 1) * pageSize,
          take: pageSize,
          orderBy: [
            {
              latestEventAt: 'desc',
            },
            {
              createdAt: 'desc',
            },
          ],
          include: {
            _count: {
              select: {
                events: true,
              },
            },
          },
        }),
      ]);

    const totalPages =
      total === 0
        ? 0
        : Math.ceil(total / pageSize);

    return {
      data: shipments.map(
        (shipment) =>
          this.toListItem(shipment),
      ),
      pagination: {
        page,
        pageSize,
        total,
        totalPages,
        hasNextPage:
          page < totalPages,
        hasPreviousPage:
          page > 1,
      },
    };
  }

  async summary(
    query: ShipmentSummaryQuery,
  ) {
    const staleAfterDays =
      query.staleAfterDays ?? 7;

    const alertLimit =
      query.alertLimit ?? 10;

    const now = new Date();

    const staleBefore = new Date(
      now.getTime() -
        staleAfterDays *
          MILLISECONDS_PER_DAY,
    );

    const activeStatusFilter = {
      notIn: [
        ...TERMINAL_SHIPMENT_STATUSES,
      ],
    };

    const [
      statusRows,
      modeRows,
      directionRows,
      overdueEtaCount,
      staleCount,
      overdueEtaShipments,
      staleShipments,
    ] = await this.prisma.$transaction([
      this.prisma.shipment.groupBy({
        by: ['status'],
        orderBy: {
          status: 'asc',
        },
        _count: {
          _all: true,
        },
      }),

      this.prisma.shipment.groupBy({
        by: ['mode'],
        orderBy: {
          mode: 'asc',
        },
        _count: {
          _all: true,
        },
      }),

      this.prisma.shipment.groupBy({
        by: ['direction'],
        orderBy: {
          direction: 'asc',
        },
        _count: {
          _all: true,
        },
      }),

      this.prisma.shipment.count({
        where: {
          status: activeStatusFilter,
          eta: {
            lt: now,
          },
          ata: null,
        },
      }),

      this.prisma.shipment.count({
        where: {
          status: activeStatusFilter,
          OR: [
            {
              latestEventAt: {
                lt: staleBefore,
              },
            },
            {
              latestEventAt: null,
              createdAt: {
                lt: staleBefore,
              },
            },
          ],
        },
      }),

      this.prisma.shipment.findMany({
        where: {
          status: activeStatusFilter,
          eta: {
            lt: now,
          },
          ata: null,
        },
        orderBy: [
          {
            eta: 'asc',
          },
          {
            reference: 'asc',
          },
        ],
        take: alertLimit,
        select: SUMMARY_ALERT_SELECT,
      }),

      this.prisma.shipment.findMany({
        where: {
          status: activeStatusFilter,
          OR: [
            {
              latestEventAt: {
                lt: staleBefore,
              },
            },
            {
              latestEventAt: null,
              createdAt: {
                lt: staleBefore,
              },
            },
          ],
        },
        orderBy: [
          {
            latestEventAt: 'asc',
          },
          {
            createdAt: 'asc',
          },
          {
            reference: 'asc',
          },
        ],
        take: alertLimit,
        select: SUMMARY_ALERT_SELECT,
      }),
    ]);

    const statusCounts = new Map(
      statusRows.map(
        (row) => [
          row.status,
          this.getGroupByCount(row),
        ],
      ),
    );

    const modeCounts = new Map(
      modeRows.map(
        (row) => [
          row.mode,
          this.getGroupByCount(row),
        ],
      ),
    );

    const directionCounts = new Map(
      directionRows.map(
        (row) => [
          row.direction,
          this.getGroupByCount(row),
        ],
      ),
    );

    const total = statusRows.reduce(
      (sum, row) =>
        sum +
          this.getGroupByCount(row),
      0,
    );

    const delivered =
      statusCounts.get(
        ShipmentStatus.DELIVERED,
      ) ?? 0;

    const cancelled =
      statusCounts.get(
        ShipmentStatus.CANCELLED,
      ) ?? 0;

    const onHold =
      statusCounts.get(
        ShipmentStatus.ON_HOLD,
      ) ?? 0;

    return {
      generatedAt: now.toISOString(),

      thresholds: {
        staleAfterDays,
        staleBefore:
          staleBefore.toISOString(),
        alertLimit,
      },

      totals: {
        total,
        active:
          total -
          delivered -
          cancelled,
        delivered,
        cancelled,
        onHold,
        overdueEta:
          overdueEtaCount,
        stale:
          staleCount,
      },

      breakdown: {
        byStatus:
          Object.values(
            ShipmentStatus,
          ).map((status) => ({
            status,
            count:
              statusCounts.get(
                status,
              ) ?? 0,
          })),

        byMode:
          Object.values(
            ShipmentMode,
          ).map((mode) => ({
            mode,
            count:
              modeCounts.get(
                mode,
              ) ?? 0,
          })),

        byDirection:
          Object.values(
            ShipmentDirection,
          ).map((direction) => ({
            direction,
            count:
              directionCounts.get(
                direction,
              ) ?? 0,
          })),
      },

      alerts: {
        overdueEta:
          overdueEtaShipments,
        stale:
          staleShipments,
      },
    };
  }

  async findByReference(reference: string) {
    const normalizedReference =
      this.normalizeReference(reference);

    const shipment =
      await this.prisma.shipment.findUnique({
        where: {
          reference: normalizedReference,
        },
        include: {
          events: {
            orderBy: {
              eventAt: 'desc',
            },
          },
        },
      });

    if (!shipment) {
      throw new NotFoundException(
        `Shipment ${normalizedReference} was not found`,
      );
    }

    return this.toResponse(shipment);
  }

  private getGroupByCount(
    row: {
      _count?:
        | true
        | {
            _all?: number;
          };
    },
  ): number {
    if (
      typeof row._count !== 'object' ||
      row._count === null
    ) {
      return 0;
    }

    return row._count._all ?? 0;
  }

  private getChangedShipmentFields(
    shipment: ShipmentWithEvents,
    input: UpdateShipmentInput,
  ): MutableShipmentField[] {
    const current =
      shipment as unknown as
        Record<string, unknown>;

    const requested =
      input as Record<string, unknown>;

    return MUTABLE_SHIPMENT_FIELDS.filter(
      (field) => {
        const nextValue =
          requested[field];

        if (nextValue === undefined) {
          return false;
        }

        return !this.areShipmentValuesEqual(
          current[field],
          nextValue,
        );
      },
    );
  }

  private buildShipmentUpdateData(
    input: UpdateShipmentInput,
    fields: readonly MutableShipmentField[],
  ): Prisma.ShipmentUncheckedUpdateInput {
    const data:
      Prisma.ShipmentUncheckedUpdateInput = {};

    for (const field of fields) {
      Object.assign(data, {
        [field]: input[field],
      });
    }

    return data;
  }

  private areShipmentValuesEqual(
    currentValue: unknown,
    nextValue: unknown,
  ): boolean {
    if (
      currentValue instanceof Date &&
      nextValue instanceof Date
    ) {
      return (
        currentValue.getTime() ===
        nextValue.getTime()
      );
    }

    return currentValue === nextValue;
  }

  private toShipmentAuditSnapshot(
    shipment: ShipmentWithEvents,
    fields: readonly MutableShipmentField[],
  ): Prisma.InputJsonObject {
    const values =
      shipment as unknown as
        Record<string, unknown>;

    const snapshot: Record<
      string,
      string | number | boolean | null
    > = {};

    for (const field of fields) {
      const value = values[field];

      if (value instanceof Date) {
        snapshot[field] =
          value.toISOString();
        continue;
      }

      if (
        value === null ||
        typeof value === 'string' ||
        typeof value === 'number' ||
        typeof value === 'boolean'
      ) {
        snapshot[field] = value;
      }
    }

    return snapshot;
  }

  private assertStatusTransition(
    currentStatus: ShipmentStatus,
    nextStatus: ShipmentStatus,
  ): void {
    if (currentStatus === nextStatus) {
      throw new ConflictException(
        `Shipment is already in status ${nextStatus}`,
      );
    }

    const allowed =
      ALLOWED_STATUS_TRANSITIONS[
        currentStatus
      ];

    if (!allowed.includes(nextStatus)) {
      throw new ConflictException(
        `Shipment cannot change from ${currentStatus} to ${nextStatus}`,
      );
    }
  }

  private isUniqueConstraintError(
    error: unknown,
  ): boolean {
    return (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 'P2002'
    );
  }

  private normalizeReference(
    reference: string,
  ): string {
    const normalized =
      reference.trim().toUpperCase();

    if (
      !/^[A-Z0-9][A-Z0-9._/-]{0,49}$/.test(
        normalized,
      )
    ) {
      throw new BadRequestException(
        'Invalid shipment reference',
      );
    }

    return normalized;
  }

  private toListItem(
    shipment: ShipmentListItem,
  ) {
    const {
      _count,
      ...data
    } = shipment;

    return {
      ...data,
      eventCount: _count.events,
    };
  }

  private toResponse(
    shipment: ShipmentWithEvents,
  ) {
    return {
      ...shipment,
      events: shipment.events.map(
        ({ id, ...event }) => ({
          id: id.toString(),
          ...event,
        }),
      ),
    };
  }
}
