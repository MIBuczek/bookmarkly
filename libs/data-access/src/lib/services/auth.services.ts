import { API_URLS, axiosInstance } from './utils';
import type {
  TSignItPayload,
  TSignUpPayload,
  TSingInResponse,
  TSingUpResponse,
  TVerifyCodePayload,
  TVerifyCodeResponse,
  TVerifySessionResponse,
} from '@bookmarkly/shared/types';

const singIn = async (payload: TSignItPayload): Promise<TSingInResponse> => {
  try {
    const response = await axiosInstance.post(API_URLS.AUTH_SING_IN_URL, payload);
    return response.data;
  } catch (e) {
    throw new Error('[singIn] ' + JSON.stringify(e));
  }
};

const singUp = async (payload: TSignUpPayload): Promise<TSingUpResponse> => {
  try {
    const response = await axiosInstance.post(API_URLS.AUTH_SING_UP_URL, payload);
    return response.data;
  } catch (e) {
    throw new Error('[singUp] ' + JSON.stringify(e));
  }
};

const verifyCode = async (payload: TVerifyCodePayload): Promise<TVerifyCodeResponse> => {
  try {
    const response = await axiosInstance.post<TVerifyCodeResponse>(API_URLS.AUTH_VERIFY_CODE_URL, payload);
    return response.data;
  } catch (e) {
    throw new Error('[verifyCode] ' + JSON.stringify(e));
  }
};

const verifySession = async (): Promise<TVerifySessionResponse> => {
  try {
    const response = await axiosInstance.get<TVerifySessionResponse>(API_URLS.AUTH_VERIFY_SESSION);
    return response.data;
  } catch (e) {
    throw new Error('[verifySession] ' + JSON.stringify(e));
  }
};

const authServices = {
  singIn,
  singUp,
  verifyCode,
  verifySession,
};

export default authServices;
