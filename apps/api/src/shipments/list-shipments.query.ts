import {
  ShipmentDirection,
  ShipmentMode,
  ShipmentStatus,
} from '@logintec/database';
import * as Joi from 'joi';

export interface ListShipmentsQuery {
  status?: ShipmentStatus;
  mode?: ShipmentMode;
  direction?: ShipmentDirection;
  search?: string;
  page: number;
  pageSize: number;
}

export const listShipmentsQuerySchema =
  Joi.object<ListShipmentsQuery>({
    status: Joi.string()
      .valid(...Object.values(ShipmentStatus))
      .optional(),

    mode: Joi.string()
      .valid(...Object.values(ShipmentMode))
      .optional(),

    direction: Joi.string()
      .valid(
        ...Object.values(ShipmentDirection),
      )
      .optional(),

    search: Joi.string()
      .trim()
      .min(1)
      .max(100)
      .optional(),

    page: Joi.number()
      .integer()
      .min(1)
      .default(1),

    pageSize: Joi.number()
      .integer()
      .min(1)
      .max(100)
      .default(20),
  }).unknown(false);
