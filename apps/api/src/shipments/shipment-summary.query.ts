import * as Joi from 'joi';

export interface ShipmentSummaryQuery {
  staleAfterDays: number;
  alertLimit: number;
}

export const shipmentSummaryQuerySchema =
  Joi.object<ShipmentSummaryQuery>({
    staleAfterDays: Joi.number()
      .integer()
      .min(1)
      .max(90)
      .default(7),

    alertLimit: Joi.number()
      .integer()
      .min(1)
      .max(50)
      .default(10),
  }).unknown(false);
