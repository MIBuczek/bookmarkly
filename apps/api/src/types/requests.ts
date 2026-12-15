import { Request } from 'express';
import { JWTVerified } from './auth';
import { ILink } from 'models/link.model';
import { ISingUpUser, IUserSettings } from 'models/user.model';

export type ExtendAuthRequestData = {
  jwt_encoded?: JWTVerified;
  jwt?: string;
};

type AuthHeaders = {
  authorization?: string;
};

export type JWTVerifyMiddleRequestPart = Request<unknown, unknown, unknown, unknown, AuthHeaders> &
  ExtendAuthRequestData;

export type MetadataRequest = Request<unknown, unknown, { url: string | null }> &
  ExtendAuthRequestData;

export type BaseRequest = Request & ExtendAuthRequestData;

export type VerifyCodeRequest = Request<unknown, unknown, { phone: string; otp: string }>;

export type CreateLinkRequest = Request<
  unknown,
  unknown,
  { link: Omit<ILink, 'id' | 'createdAt' | 'userPhone'> }
> &
  ExtendAuthRequestData;

export type UpdateLinkRequest = Request<{ id: string }, unknown, { link: Partial<ILink> }> &
  ExtendAuthRequestData;

export type DeleteLinkRequest = Request<{ id: string }> & ExtendAuthRequestData;

export type UpdateUserSettingsRequest = Request<
  unknown,
  unknown,
  { settings: Partial<IUserSettings> }
> &
  ExtendAuthRequestData;

export type SingUpRequest = Request<unknown, unknown, { user: ISingUpUser }>;

export type SingInRequest = Request<unknown, unknown, { phone: string }>;
