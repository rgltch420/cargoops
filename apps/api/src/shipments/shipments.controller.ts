import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { JoiValidationPipe } from '../common/validation/joi-validation.pipe';
import { createShipmentEventSchema } from './create-shipment-event.input';
import type { CreateShipmentEventInput } from './create-shipment-event.input';
import { createShipmentSchema } from './create-shipment.input';
import type { CreateShipmentInput } from './create-shipment.input';
import { listShipmentsQuerySchema } from './list-shipments.query';
import type { ListShipmentsQuery } from './list-shipments.query';
import { shipmentSummaryQuerySchema } from './shipment-summary.query';
import type { ShipmentSummaryQuery } from './shipment-summary.query';
import { ShipmentsService } from './shipments.service';
import { updateShipmentSchema } from './update-shipment.input';
import type { UpdateShipmentInput } from './update-shipment.input';

@Controller('shipments')
export class ShipmentsController {
  constructor(
    private readonly shipments:
      ShipmentsService,
  ) {}

  @Post()
  create(
    @Body(
      new JoiValidationPipe<CreateShipmentInput>(
        createShipmentSchema,
      ),
    )
    input: CreateShipmentInput,
  ) {
    return this.shipments.create(input);
  }

  @Patch(':reference')
  update(
    @Param('reference') reference: string,
    @Body(
      new JoiValidationPipe<UpdateShipmentInput>(
        updateShipmentSchema,
      ),
    )
    input: UpdateShipmentInput,
  ) {
    return this.shipments.update(
      reference,
      input,
    );
  }

  @Post(':reference/events')
  addEvent(
    @Param('reference') reference: string,
    @Body(
      new JoiValidationPipe<CreateShipmentEventInput>(
        createShipmentEventSchema,
      ),
    )
    input: CreateShipmentEventInput,
  ) {
    return this.shipments.addEvent(
      reference,
      input,
    );
  }

  @Get()
  list(
    @Query(
      new JoiValidationPipe<ListShipmentsQuery>(
        listShipmentsQuerySchema,
      ),
    )
    query: ListShipmentsQuery,
  ) {
    return this.shipments.list(query);
  }

  @Get('summary')
  summary(
    @Query(
      new JoiValidationPipe<ShipmentSummaryQuery>(
        shipmentSummaryQuerySchema,
      ),
    )
    query: ShipmentSummaryQuery,
  ) {
    return this.shipments.summary(query);
  }

  @Get(':reference')
  findByReference(
    @Param('reference') reference: string,
  ) {
    return this.shipments.findByReference(
      reference,
    );
  }
}
