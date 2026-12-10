import { Types } from 'mongoose';

import { AppError } from '../../middleware/error-handler.js';
import { ZapModel, ZapResponse, toZapResponse } from '../../models/zap.model.js';
import { ZapCreateInput, ZapPatchInput } from './zap.validation.js';

function validateZapId(zapId: string): void {
  if (!Types.ObjectId.isValid(zapId)) {
    throw new AppError(400, 'Invalid Zap identifier');
  }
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
  const zap = await ZapModel.findOneAndUpdate(
    { _id: zapId, userId },
    { $set: input },
    { new: true, runValidators: true },
  ).exec();

  if (!zap) {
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
