import type { TAddUser, TUser, TUserSettings } from './user.type';

export type TSignInPayload = {
  phone: string;
};

export type TSignUpPayload = {
  user: TAddUser;
};

export type TVerifyCodePayload = {
  phone: string;
  otp: string;
};

export type TSignUpResponse = {
  message: string;
  userId?: string;
  error?: string;
};

export type TSignInResponse = {
  message: string;
  phone?: string;
  error?: string;
};

export type TVerifyCodeResponse = {
  message: string;
  user: TUser;
  token: string;
  remainingAttempts?: number;
  error?: string;
};

export type TVerifySessionResponse = {
  valid: boolean;
  user: TUser | null;
  token: string | null;
};

export type TSentSmsResponse = {
  success: boolean;
  messageId: string;
};

export type TUpdateUserSettingsResponse = {
  message: string;
  settings: TUserSettings;
};

export type TJWTVerified = {
  userId: string;
  phone: string;
  version: number;
};

export type TSignItPayload = TSignInPayload;
export type TSingInResponse = TSignInResponse;
export type TSingUpResponse = TSignUpResponse;
export type SignUpResponse = TSignUpResponse;
export type SignInResponse = TSignInResponse;
export type VerifyCodeResponse = TVerifyCodeResponse;
export type SentSmsResponse = TSentSmsResponse;
export type JWTVerified = TJWTVerified;
