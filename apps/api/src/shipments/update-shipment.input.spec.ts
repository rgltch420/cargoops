import {
  updateShipmentSchema,
} from './update-shipment.input';

describe('updateShipmentSchema', () => {
  it('normalizes mutable shipment fields', async () => {
    const result =
      await updateShipmentSchema.validateAsync({
        carrier: '  Maersk  ',
        houseReference: null,
        eta:
          '2026-08-20T15:00:00.000Z',
      });

    expect(result.carrier).toBe('Maersk');
    expect(result.houseReference).toBeNull();
    expect(result.eta).toEqual(
      new Date(
        '2026-08-20T15:00:00.000Z',
      ),
    );
  });

  it('rejects empty update bodies', async () => {
    await expect(
      updateShipmentSchema.validateAsync({}),
    ).rejects.toThrow(
      'At least one shipment field is required',
    );
  });

  it('rejects protected and unknown fields', async () => {
    await expect(
      updateShipmentSchema.validateAsync({
        status: 'BOOKED',
      }),
    ).rejects.toThrow(
      '"status" is not allowed',
    );

    await expect(
      updateShipmentSchema.validateAsync({
        reference: 'NEW-REFERENCE',
      }),
    ).rejects.toThrow(
      '"reference" is not allowed',
    );
  });
});
