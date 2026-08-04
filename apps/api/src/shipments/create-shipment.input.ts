import {
  ShipmentDirection,
  ShipmentMode,
} from '@logintec/database';
import * as Joi from 'joi';

export interface CreateShipmentInput {
  reference: string;
  customerReference?: string;
  bitrixDealId?: number;
  direction: ShipmentDirection;
  mode: ShipmentMode;
  origin: string;
  destination: string;
  cargoDescription?: string;
  packageCount?: number;
  grossWeightKg?: number;
  volumeCbm?: number;
  bookingReference?: string;
  masterReference?: string;
  houseReference?: string;
  carrier?: string;
  etd?: Date;
  atd?: Date;
  eta?: Date;
  ata?: Date;
}

const optionalReference = Joi.string()
  .trim()
  .max(100);

export const createShipmentSchema =
  Joi.object<CreateShipmentInput>({
    reference: Joi.string()
      .trim()
      .uppercase()
      .pattern(
        /^[A-Z0-9][A-Z0-9._/-]{0,49}$/,
      )
      .required()
      .messages({
        'string.pattern.base':
          'reference must contain only letters, numbers, dots, underscores, slashes or hyphens',
      }),

    customerReference:
      optionalReference.optional(),

    bitrixDealId: Joi.number()
      .integer()
      .positive()
      .optional(),

    direction: Joi.string()
      .valid(...Object.values(ShipmentDirection))
      .required(),

    mode: Joi.string()
      .valid(...Object.values(ShipmentMode))
      .required(),

    origin: Joi.string()
      .trim()
      .min(2)
      .max(160)
      .required(),

    destination: Joi.string()
      .trim()
      .min(2)
      .max(160)
      .required(),

    cargoDescription: Joi.string()
      .trim()
      .max(2_000)
      .optional(),

    packageCount: Joi.number()
      .integer()
      .positive()
      .optional(),

    grossWeightKg: Joi.number()
      .positive()
      .precision(6)
      .optional(),

    volumeCbm: Joi.number()
      .positive()
      .precision(6)
      .optional(),

    bookingReference:
      optionalReference.optional(),

    masterReference:
      optionalReference.optional(),

    houseReference:
      optionalReference.optional(),

    carrier: Joi.string()
      .trim()
      .max(120)
      .optional(),

    etd: Joi.date().iso().optional(),
    atd: Joi.date().iso().optional(),
    eta: Joi.date().iso().optional(),
    ata: Joi.date().iso().optional(),
  }).unknown(false);
