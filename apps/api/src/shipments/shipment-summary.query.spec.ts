import {
  shipmentSummaryQuerySchema,
} from './shipment-summary.query';

describe('shipmentSummaryQuerySchema', () => {
  it('applies default thresholds', async () => {
    const result =
      await shipmentSummaryQuerySchema
        .validateAsync({});

    expect(result).toEqual({
      staleAfterDays: 7,
      alertLimit: 10,
    });
  });

  it('converts valid query strings', async () => {
    const result =
      await shipmentSummaryQuerySchema
        .validateAsync({
          staleAfterDays: '14',
          alertLimit: '5',
        });

    expect(result).toEqual({
      staleAfterDays: 14,
      alertLimit: 5,
    });
  });

  it('rejects invalid and unknown parameters', async () => {
    await expect(
      shipmentSummaryQuerySchema
        .validateAsync({
          staleAfterDays: 0,
        }),
    ).rejects.toThrow();

    await expect(
      shipmentSummaryQuerySchema
        .validateAsync({
          alertLimit: 51,
        }),
    ).rejects.toThrow();

    await expect(
      shipmentSummaryQuerySchema
        .validateAsync({
          unknown: 'value',
        }),
    ).rejects.toThrow(
      '"unknown" is not allowed',
    );
  });
});
