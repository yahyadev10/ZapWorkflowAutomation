import { Types } from 'mongoose';

import { env } from '../../config/env.js';
import { AppError } from '../../middleware/error-handler.js';
import {
  ZapAction,
  ZapDocument,
  ZapModel,
  ZapResponse,
  ZapStatus,
  toZapResponse,
} from '../../models/zap.model.js';
import { TokenEncryptionService } from '../auth/token-encryption.service.js';
import {
  ACTIVE_CONFIGURATION_ERROR,
  PLACEHOLDER_REPOSITORY,
  ZapCreateInput,
  ZapPatchInput,
} from './zap.validation.js';

export const DISCORD_WEBHOOK_URL_REQUIRED =
  'Discord webhook URL is required when configuring a Discord action';

const tokenEncryptionService = new TokenEncryptionService(env.tokenEncryptionKey);

function validateZapId(zapId: string): void {
  if (!Types.ObjectId.isValid(zapId)) {
    throw new AppError(400, 'Invalid Zap identifier');
  }
}

interface ConfigurationPrecondition {
  status: ZapStatus;
  'trigger.config.repository': string;
}

interface UpdateContext {
  configurationPrecondition: ConfigurationPrecondition | null;
  currentZap: ZapDocument | null;
}

async function getUpdateContext(
  userId: string,
  zapId: string,
  input: ZapPatchInput,
): Promise<UpdateContext> {
  const needsConfigurationValidation = input.status !== undefined || input.trigger !== undefined;

  if (!needsConfigurationValidation && input.action?.app !== 'discord') {
    return { configurationPrecondition: null, currentZap: null };
  }

  const currentZap = await ZapModel.findOne({ _id: zapId, userId }).exec();

  if (!currentZap) {
    throw new AppError(404, 'Zap not found');
  }

  const nextStatus = input.status ?? currentZap.status;
  const nextRepository =
    input.trigger?.config.repository ?? currentZap.trigger.config.repository;

  if (nextStatus === 'active' && nextRepository === PLACEHOLDER_REPOSITORY) {
    throw new AppError(400, ACTIVE_CONFIGURATION_ERROR);
  }

  return {
    configurationPrecondition: needsConfigurationValidation
      ? {
          status: currentZap.status,
          'trigger.config.repository': currentZap.trigger.config.repository,
        }
      : null,
    currentZap,
  };
}

export async function listUserZaps(userId: string): Promise<ZapResponse[]> {
  const zaps = await ZapModel.find({ userId }).sort({ createdAt: -1 }).exec();

  return zaps.map(toZapResponse);
}

export async function getUserZap(userId: string, zapId: string): Promise<ZapResponse> {
  validateZapId(zapId);
  const zap = await ZapModel.findOne({ _id: zapId, userId }).exec();

  if (!zap) {
    throw new AppError(404, 'Zap not found');
  }

  return toZapResponse(zap);
}

export async function createUserZap(
  userId: string,
  input: ZapCreateInput,
): Promise<ZapResponse> {
  let action: ZapAction;

  if (input.action.app === 'discord') {
    if (!input.action.config.webhookUrl) {
      throw new AppError(400, DISCORD_WEBHOOK_URL_REQUIRED);
    }

    action = {
      ...input.action,
      config: {
        commentTemplate: input.action.config.commentTemplate,
        webhookUrlEncrypted: tokenEncryptionService.encrypt(input.action.config.webhookUrl),
      },
    };
  } else {
    action = input.action;
  }

  const zap = await ZapModel.create({ ...input, action, userId });

  return toZapResponse(zap);
}

export async function updateUserZap(
  userId: string,
  zapId: string,
  input: ZapPatchInput,
): Promise<ZapResponse> {
  validateZapId(zapId);
  const { configurationPrecondition, currentZap } = await getUpdateContext(userId, zapId, input);
  let action: ZapAction | undefined;

  if (input.action?.app === 'discord') {
    const webhookUrlEncrypted = input.action.config.webhookUrl
      ? tokenEncryptionService.encrypt(input.action.config.webhookUrl)
      : currentZap?.action.app === 'discord'
        ? currentZap.action.config.webhookUrlEncrypted
        : undefined;

    if (!webhookUrlEncrypted) {
      throw new AppError(400, DISCORD_WEBHOOK_URL_REQUIRED);
    }

    action = {
      app: 'discord',
      event: 'discord.post_message',
      config: {
        commentTemplate: input.action.config.commentTemplate,
        webhookUrlEncrypted,
      },
    };
  } else {
    action = input.action;
  }

  const updateInput = action ? { ...input, action } : input;
  const zap = await ZapModel.findOneAndUpdate(
    { _id: zapId, userId, ...(configurationPrecondition ?? {}) },
    { $set: updateInput },
    { new: true, runValidators: true },
  ).exec();

  if (!zap) {
    if (configurationPrecondition) {
      const currentZap = await ZapModel.findOne({ _id: zapId, userId }).exec();

      if (currentZap) {
        throw new AppError(
          409,
          'Zap configuration changed during the update. Reload and try again.',
        );
      }
    }

    throw new AppError(404, 'Zap not found');
  }

  return toZapResponse(zap);
}

export async function deleteUserZap(userId: string, zapId: string): Promise<void> {
  validateZapId(zapId);
  const zap = await ZapModel.findOneAndDelete({ _id: zapId, userId }).exec();

  if (!zap) {
    throw new AppError(404, 'Zap not found');
  }
}
