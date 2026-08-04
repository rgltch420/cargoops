import {
  Body,
  Controller,
  Get,
  Param,
  Post,
} from '@nestjs/common';
import { JoiValidationPipe } from '../common/validation/joi-validation.pipe';
import { createShipmentSchema } from './create-shipment.input';
import type { CreateShipmentInput } from './create-shipment.input';
import { ShipmentsService } from './shipments.service';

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

  @Get(':reference')
  findByReference(
    @Param('reference') reference: string,
  ) {
    return this.shipments.findByReference(
      reference,
    );
  }
}
