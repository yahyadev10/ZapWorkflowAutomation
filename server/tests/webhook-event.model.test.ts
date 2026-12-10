import { describe, expect, it } from 'vitest';

import { WebhookEventModel } from '../src/models/webhook-event.model.js';

describe('WebhookEventModel', () => {
  it('defines a unique index on the GitHub delivery identifier', () => {
    const hasUniqueDeliveryIndex = WebhookEventModel.schema.indexes().some(
      ([fields, options]) => fields.deliveryId === 1 && options.unique === true,
    );

    expect(hasUniqueDeliveryIndex).toBe(true);
  });
});
