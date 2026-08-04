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
  ShipmentEventType,
  ShipmentStatus,
} from '@logintec/database';
import { AuditService } from '../audit/audit.service';
import { RequestContextService } from '../common/request-context/request-context.service';
import { PrismaService } from '../infrastructure/database/prisma.service';
import type { CreateShipmentInput } from './create-shipment.input';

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
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === 'P2002'
      ) {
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
