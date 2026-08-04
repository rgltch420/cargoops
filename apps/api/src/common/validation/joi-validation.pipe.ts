import {
  ArgumentMetadata,
  BadRequestException,
  Injectable,
  PipeTransform,
} from '@nestjs/common';
import type { ObjectSchema } from 'joi';

@Injectable()
export class JoiValidationPipe<T>
  implements PipeTransform<unknown, T>
{
  constructor(
    private readonly schema: ObjectSchema<T>,
  ) {}

  transform(
    value: unknown,
    _metadata: ArgumentMetadata,
  ): T {
    const result = this.schema.validate(value, {
      abortEarly: false,
      convert: true,
      stripUnknown: false,
    });

    if (result.error) {
      throw new BadRequestException({
        message: 'Validation failed',
        errors: result.error.details.map(
          (detail) => detail.message,
        ),
      });
    }

    return result.value;
  }
}
