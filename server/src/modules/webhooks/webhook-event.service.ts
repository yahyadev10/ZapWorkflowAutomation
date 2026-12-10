import { WebhookEventModel, WebhookEventStatus } from '../../models/webhook-event.model.js';

interface ReserveWebhookEventInput {
  deliveryId: string;
  repository: string;
  event: string;
  action?: string;
}

export type WebhookReservation = 'reserved' | 'duplicate';

function isDuplicateKeyError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 11000;
}

export async function reserveWebhookEvent(
  input: ReserveWebhookEventInput,
): Promise<WebhookReservation> {
  try {
    await WebhookEventModel.create({ ...input, status: 'failed' });
    return 'reserved';
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      return 'duplicate';
    }

    throw error;
  }
}

export async function markWebhookEventStatus(
  deliveryId: string,
  status: WebhookEventStatus,
): Promise<void> {
  await WebhookEventModel.updateOne({ deliveryId }, { $set: { status } }).exec();
}
