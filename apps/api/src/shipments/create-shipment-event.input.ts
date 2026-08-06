import {
  ShipmentEventType,
  ShipmentStatus,
} from '@logintec/database';
import * as Joi from 'joi';

export interface CreateShipmentEventInput {
  type: ShipmentEventType;
  status?: ShipmentStatus;
  title: string;
  description?: string;
  source?: string;
  externalEventId?: string;
  eventAt?: Date;
  metadata?: Record<string, unknown>;
}

const manualEventTypes =
  Object.values(ShipmentEventType).filter(
    (type) =>
      type !== ShipmentEventType.CREATED,
  );

export const createShipmentEventSchema =
  Joi.object<CreateShipmentEventInput>({
    type: Joi.string()
      .valid(...manualEventTypes)
      .required(),

    status: Joi.when('type', {
      is: ShipmentEventType.STATUS_CHANGED,
      then: Joi.string()
        .valid(
          ...Object.values(ShipmentStatus),
        )
        .required(),
      otherwise: Joi.forbidden(),
    }),

    title: Joi.string()
      .trim()
      .min(2)
      .max(160)
      .required(),

    description: Joi.string()
      .trim()
      .max(2_000)
      .optional(),

    source: Joi.string()
      .trim()
      .max(100)
      .default('api.shipments'),

    externalEventId: Joi.string()
      .trim()
      .max(160)
      .optional(),

    eventAt: Joi.date()
      .iso()
      .optional(),

    metadata: Joi.object()
      .unknown(true)
      .optional(),
  }).unknown(false);
