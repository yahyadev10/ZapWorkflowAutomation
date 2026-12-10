import { HydratedDocument, Schema, model } from 'mongoose';

export interface User {
  githubId: string;
  username: string;
  avatarUrl?: string;
  accessTokenEncrypted: string;
  createdAt: Date;
  updatedAt: Date;
}

export type UserDocument = HydratedDocument<User>;

export interface UserResponse {
  id: string;
  githubId: string;
  username: string;
  avatarUrl?: string;
}

const userSchema = new Schema<User>(
  {
    githubId: { type: String, required: true, unique: true },
    username: { type: String, required: true },
    avatarUrl: { type: String },
    accessTokenEncrypted: { type: String, required: true, select: false },
  },
  { timestamps: true },
);

export const UserModel = model<User>('User', userSchema);

export function toUserResponse(user: UserDocument): UserResponse {
  return {
    id: String(user._id),
    githubId: user.githubId,
    username: user.username,
    avatarUrl: user.avatarUrl,
  };
}
