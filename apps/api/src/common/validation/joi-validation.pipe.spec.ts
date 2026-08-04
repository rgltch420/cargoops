import {
  ArgumentMetadata,
  BadRequestException,
} from '@nestjs/common';
import * as Joi from 'joi';
import { JoiValidationPipe } from './joi-validation.pipe';

interface TestInput {
  name: string;
  quantity: number;
}

describe('JoiValidationPipe', () => {
  const schema = Joi.object<TestInput>({
    name: Joi.string()
      .trim()
      .required(),
    quantity: Joi.number()
      .integer()
      .positive()
      .required(),
  }).unknown(false);

  const pipe =
    new JoiValidationPipe<TestInput>(
      schema,
    );

  const metadata =
    {} as ArgumentMetadata;

  it('converts and normalizes valid input', () => {
    const result = pipe.transform(
      {
        name: '  Cargo Logintec  ',
        quantity: '2',
      },
      metadata,
    );

    expect(result).toEqual({
      name: 'Cargo Logintec',
      quantity: 2,
    });
  });

  it('rejects unknown properties', () => {
    expect(() =>
      pipe.transform(
        {
          name: 'Cargo Logintec',
          quantity: 2,
          unexpectedField: 'must fail',
        },
        metadata,
      ),
    ).toThrow(BadRequestException);
  });
});
