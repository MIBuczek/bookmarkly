export type TOTP = {
  id: string;
  phone: string;
  otpHash: string;
  expiresAt: string;
  isUsed: boolean;
  attempts: number;
};

export type IOTP = TOTP;
