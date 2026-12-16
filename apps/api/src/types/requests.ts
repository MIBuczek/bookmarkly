import { Request } from 'express';
import type {
  JWTVerified,
  TAddLinkPayload,
  TMetadata,
  TSignInPayload,
  TSignUpPayload,
  TUpdateLinkPayload,
  TUpdateUserSettingsPayload,
  TVerifyCodePayload,
} from '@bookmarkly/shared/types';

export type ExtendAuthRequestData = {
  jwt_encoded?: JWTVerified;
  jwt?: string;
};

type AuthHeaders = {
  authorization?: string;
};

export type JWTVerifyMiddleRequestPart = Request<unknown, unknown, unknown, unknown, AuthHeaders> &
  ExtendAuthRequestData;

export type MetadataRequest = Request<unknown, unknown, TMetadata> & ExtendAuthRequestData;

export type BaseRequest = Request & ExtendAuthRequestData;

export type VerifyCodeRequest = Request<unknown, unknown, TVerifyCodePayload>;

export type CreateLinkRequest = Request<unknown, unknown, TAddLinkPayload> & ExtendAuthRequestData;

export type UpdateLinkRequest = Request<{ id: string }, unknown, TUpdateLinkPayload> &
  ExtendAuthRequestData;

export type DeleteLinkRequest = Request<{ id: string }> & ExtendAuthRequestData;

export type UpdateUserSettingsRequest = Request<unknown, unknown, TUpdateUserSettingsPayload> &
  ExtendAuthRequestData;

export type SingUpRequest = Request<unknown, unknown, TSignUpPayload>;

export type SingInRequest = Request<unknown, unknown, TSignInPayload>;
