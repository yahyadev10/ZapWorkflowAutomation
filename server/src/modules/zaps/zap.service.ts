import { Types } from 'mongoose';

import { AppError } from '../../middleware/error-handler.js';
import { ZapModel, ZapResponse, ZapStatus, toZapResponse } from '../../models/zap.model.js';
import {
  ACTIVE_CONFIGURATION_ERROR,
  PLACEHOLDER_REPOSITORY,
  ZapCreateInput,
  ZapPatchInput,
} from './zap.validation.js';

function validateZapId(zapId: string): void {
  if (!Types.ObjectId.isValid(zapId)) {
    throw new AppError(400, 'Invalid Zap identifier');
  }
}

interface ConfigurationPrecondition {
  status: ZapStatus;
  'trigger.config.repository': string;
}

async function validateUpdatedConfiguration(
  userId: string,
  zapId: string,
  input: ZapPatchInput,
): Promise<ConfigurationPrecondition | null> {
  if (input.status === undefined && input.trigger === undefined) {
    return null;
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
    status: currentZap.status,
    'trigger.config.repository': currentZap.trigger.config.repository,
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
  const zap = await ZapModel.create({ ...input, userId });

  return toZapResponse(zap);
}

export async function updateUserZap(
  userId: string,
  zapId: string,
  input: ZapPatchInput,
): Promise<ZapResponse> {
  validateZapId(zapId);
  const configurationPrecondition = await validateUpdatedConfiguration(userId, zapId, input);
  const zap = await ZapModel.findOneAndUpdate(
    { _id: zapId, userId, ...(configurationPrecondition ?? {}) },
    { $set: input },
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
