export type TNotificationPermission = 'granted' | 'denied' | 'undetermined';

export type TUserSettings = {
  avatar: string;
  fontSize: number;
  notification: TNotificationPermission;
  appearance: 'light' | 'dark' | 'system';
  language: string;
};

export type TUser = {
  id: string;
  phone: string;
  tokenVersion: number;
  email: string;
  name: string;
  settings: TUserSettings;
  createdAt: string;
  updatedAt: string;
};

export type TAddUser = Omit<TUser, 'id' | 'updatedAt' | 'createdAt' | 'tokenVersion'>;

export type IUserSettings = TUserSettings;
export type IUser = TUser;
export type ISingUpUser = TAddUser;
