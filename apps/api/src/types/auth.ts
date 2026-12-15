import { IUser } from 'models/user.model';

export interface SignUpResponse {
  message: string;
  userId?: string;
  error?: string;
}

export interface SignInResponse {
  message: string;
  phone?: string;
  error?: string;
}

export interface VerifyCodeResponse {
  message: string;
  user?: IUser;
  token?: string;
  remainingAttempts?: number;
  error?: string;
}

export interface SentSmsResponse {
  success: boolean;
  messageId: string;
}

export interface OTP {
  id: string;
  phone: string;
  otp: string;
  expiresAt: string;
  isUsed: boolean;
  attempts: number;
}

export interface JWTVerified {
  userId: string;
  phone: string;
}
