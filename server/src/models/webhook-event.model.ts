import { HydratedDocument, Schema, model } from 'mongoose';

export type WebhookEventStatus = 'processed' | 'ignored' | 'failed';

export interface WebhookEvent {
  deliveryId: string;
  repository: string;
  event: string;
  action?: string;
  status: WebhookEventStatus;
  createdAt: Date;
}

export type WebhookEventDocument = HydratedDocument<WebhookEvent>;

const webhookEventSchema = new Schema<WebhookEvent>({
  deliveryId: { type: String, required: true, unique: true },
  repository: { type: String, required: true },
  event: { type: String, required: true },
  action: { type: String },
  status: { type: String, required: true, enum: ['processed', 'ignored', 'failed'] },
  createdAt: { type: Date, required: true, default: Date.now },
});

export const WebhookEventModel = model<WebhookEvent>('WebhookEvent', webhookEventSchema);
