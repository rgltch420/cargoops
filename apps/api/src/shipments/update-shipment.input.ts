import {
  ShipmentDirection,
  ShipmentMode,
} from '@logintec/database';
import * as Joi from 'joi';

export interface UpdateShipmentInput {
  customerReference?: string | null;
  bitrixDealId?: number | null;
  direction?: ShipmentDirection;
  mode?: ShipmentMode;
  origin?: string;
  destination?: string;
  cargoDescription?: string | null;
  packageCount?: number | null;
  grossWeightKg?: number | null;
  volumeCbm?: number | null;
  bookingReference?: string | null;
  masterReference?: string | null;
  houseReference?: string | null;
  carrier?: string | null;
  etd?: Date | null;
  atd?: Date | null;
  eta?: Date | null;
  ata?: Date | null;
}

const nullableReference = Joi.string()
  .trim()
  .max(100)
  .allow(null);

export const updateShipmentSchema =
  Joi.object<UpdateShipmentInput>({
    customerReference:
      nullableReference.optional(),

    bitrixDealId: Joi.number()
      .integer()
      .positive()
      .allow(null)
      .optional(),

    direction: Joi.string()
      .valid(...Object.values(ShipmentDirection))
      .optional(),

    mode: Joi.string()
      .valid(...Object.values(ShipmentMode))
      .optional(),

    origin: Joi.string()
      .trim()
      .min(2)
      .max(160)
      .optional(),

    destination: Joi.string()
      .trim()
      .min(2)
      .max(160)
      .optional(),

    cargoDescription: Joi.string()
      .trim()
      .max(2_000)
      .allow(null)
      .optional(),

    packageCount: Joi.number()
      .integer()
      .positive()
      .allow(null)
      .optional(),

    grossWeightKg: Joi.number()
      .positive()
      .precision(6)
      .allow(null)
      .optional(),

    volumeCbm: Joi.number()
      .positive()
      .precision(6)
      .allow(null)
      .optional(),

    bookingReference:
      nullableReference.optional(),

    masterReference:
      nullableReference.optional(),

    houseReference:
      nullableReference.optional(),

    carrier: Joi.string()
      .trim()
      .max(120)
      .allow(null)
      .optional(),

    etd: Joi.date()
      .iso()
      .allow(null)
      .optional(),

    atd: Joi.date()
      .iso()
      .allow(null)
      .optional(),

    eta: Joi.date()
      .iso()
      .allow(null)
      .optional(),

    ata: Joi.date()
      .iso()
      .allow(null)
      .optional(),
  })
    .min(1)
    .unknown(false)
    .messages({
      'object.min':
        'At least one shipment field is required',
    });
