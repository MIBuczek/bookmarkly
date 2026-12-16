export type TOTP = {
  id: string;
  phone: string;
  otp: string;
  expiresAt: string;
  isUsed: boolean;
  attempts: number;
};

export type IOTP = TOTP;
